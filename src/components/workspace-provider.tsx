'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/client';
import { friendlyError } from '@/lib/task-meta';
import { PROJECT_COLUMNS, TASK_COLUMNS, type Category, type Member, type Project, type Task } from '@/lib/types';

export type NewTask = Pick<Task, 'title' | 'assignee_id' | 'status' | 'priority' | 'due_date'> &
  Partial<Pick<Task, 'description' | 'project_id' | 'category_id'>>;

type Connection = 'connecting' | 'live' | 'offline';

type Ctx = {
  me: { id: string; name: string };
  isAdmin: boolean;
  workspaceId: string;
  members: Member[];
  membersById: Map<string, Member>;
  projects: Project[];
  projectsById: Map<string, Project>;
  categories: Category[];
  tasks: Task[];
  tasksLoaded: boolean;
  collaborators: Map<string, string[]>;
  connection: Connection;
  /** id of a task that just changed through realtime, for a short highlight */
  recentlyChanged: Set<string>;
  canChangeStatus: (t: Task) => boolean;
  claimTask: (id: string) => Promise<boolean>;
  releaseTask: (id: string) => Promise<boolean>;
  updateTask: (id: string, patch: Partial<Task>) => Promise<boolean>;
  createTask: (input: NewTask) => Promise<Task | null>;
  deleteTask: (id: string) => Promise<boolean>;
  setCollaborators: (taskId: string, userIds: string[]) => Promise<boolean>;
  openTask: (id: string | null) => void;
  openCreate: (defaults?: Partial<NewTask>) => void;
  createDefaults: Partial<NewTask> | null;
  closeCreate: () => void;
  refresh: () => Promise<void>;
};

const WorkspaceContext = createContext<Ctx | null>(null);
export const useWorkspace = () => {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error('useWorkspace must be used inside WorkspaceProvider');
  return ctx;
};

type Initial = {
  me: { id: string; name: string };
  isAdmin: boolean;
  workspaceId: string;
  members: Member[];
  projects: Project[];
  categories: Category[];
};

export function WorkspaceProvider({ initial, children }: { initial: Initial; children: React.ReactNode }) {
  const supabase = createClient();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { workspaceId } = initial;

  const [members, setMembers] = useState(initial.members);
  const [projects, setProjects] = useState(initial.projects);
  const [taskMap, setTaskMap] = useState<Map<string, Task>>(new Map());
  const [tasksLoaded, setTasksLoaded] = useState(false);
  const [collaborators, setCollabMap] = useState<Map<string, string[]>>(new Map());
  const [connection, setConnection] = useState<Connection>('connecting');
  const [recentlyChanged, setRecentlyChanged] = useState<Set<string>>(new Set());
  const [createDefaults, setCreateDefaults] = useState<Partial<NewTask> | null>(null);
  const taskRef = useRef(taskMap);
  taskRef.current = taskMap;

  // ── merge helpers: never let an older version overwrite a newer one
  const upsert = useCallback((t: Task) => {
    setTaskMap((prev) => {
      const cur = prev.get(t.id);
      if (cur && cur.version > t.version) return prev;
      const next = new Map(prev);
      if (t.archived_at) next.delete(t.id); else next.set(t.id, t);
      return next;
    });
  }, []);
  const remove = useCallback((id: string) => {
    setTaskMap((prev) => { if (!prev.has(id)) return prev; const n = new Map(prev); n.delete(id); return n; });
  }, []);
  const flash = useCallback((id: string) => {
    setRecentlyChanged((s) => new Set(s).add(id));
    setTimeout(() => setRecentlyChanged((s) => { const n = new Set(s); n.delete(id); return n; }), 1600);
  }, []);

  // ── loading
  const loadTasks = useCallback(async () => {
    const [{ data, error }, { data: collabs }] = await Promise.all([
      supabase.from('tasks').select(TASK_COLUMNS).eq('workspace_id', workspaceId).is('archived_at', null)
        .order('due_date').limit(2000),
      supabase.from('task_assignees').select('task_id, user_id').eq('workspace_id', workspaceId),
    ]);
    if (error) { toast.error(`Не удалось загрузить задачи: ${friendlyError(error)}`); return; }
    setTaskMap(new Map((data as Task[]).map((t) => [t.id, t])));
    const m = new Map<string, string[]>();
    for (const c of collabs ?? []) m.set(c.task_id, [...(m.get(c.task_id) ?? []), c.user_id]);
    setCollabMap(m);
    setTasksLoaded(true);
  }, [supabase, workspaceId]);

  const loadMembers = useCallback(async () => {
    const { data } = await supabase.from('workspace_members')
      .select('user_id, role, is_active, profiles!inner(full_name)').eq('workspace_id', workspaceId);
    if (data) setMembers(data.map((m) => ({
      id: m.user_id, role: m.role, isActive: m.is_active,
      name: (m.profiles as unknown as { full_name: string }).full_name,
    })));
  }, [supabase, workspaceId]);

  const loadProjects = useCallback(async () => {
    const { data } = await supabase.from('projects').select(PROJECT_COLUMNS)
      .eq('workspace_id', workspaceId).order('position').order('created_at');
    if (data) setProjects(data as Project[]);
  }, [supabase, workspaceId]);

  const refresh = useCallback(async () => {
    await Promise.all([loadTasks(), loadMembers(), loadProjects()]);
  }, [loadTasks, loadMembers, loadProjects]);

  // ── realtime with automatic reconnect + catch-up
  useEffect(() => {
    let channel: RealtimeChannel | null = null;
    let retry: ReturnType<typeof setTimeout> | null = null;
    let attempts = 0;
    let disposed = false;
    let hadDisconnect = false;

    const subscribe = () => {
      if (disposed) return;
      setConnection('connecting');
      const filter = `workspace_id=eq.${workspaceId}`;
      channel = supabase
        .channel(`workspace:${workspaceId}:${Date.now()}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'tasks', filter }, (p) => {
          if (p.eventType === 'DELETE') return remove((p.old as Task).id);
          const t = p.new as Task;
          const before = taskRef.current.get(t.id);
          upsert(t);
          if (!before || before.version < t.version) flash(t.id);
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'task_assignees', filter }, (p) => {
          const row = (p.eventType === 'DELETE' ? p.old : p.new) as { task_id: string; user_id: string };
          setCollabMap((prev) => {
            const n = new Map(prev);
            const list = (n.get(row.task_id) ?? []).filter((u) => u !== row.user_id);
            n.set(row.task_id, p.eventType === 'DELETE' ? list : [...list, row.user_id]);
            return n;
          });
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'projects', filter }, () => loadProjects())
        .on('postgres_changes', { event: '*', schema: 'public', table: 'workspace_members', filter }, () => loadMembers())
        .subscribe((status) => {
          if (disposed) return;
          if (status === 'SUBSCRIBED') {
            attempts = 0;
            setConnection('live');
            if (hadDisconnect) { hadDisconnect = false; void refresh(); } // catch up on anything missed
          } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
            setConnection('offline');
            hadDisconnect = true;
            if (channel) { void supabase.removeChannel(channel); channel = null; }
            if (retry) clearTimeout(retry);
            retry = setTimeout(subscribe, Math.min(30000, 1000 * 2 ** attempts++));
          }
        });
    };

    void loadTasks();
    subscribe();

    const onVisible = () => { if (document.visibilityState === 'visible') void refresh(); };
    const onOnline = () => { void refresh(); if (!channel) subscribe(); };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', () => setConnection('offline'));
    return () => {
      disposed = true;
      if (retry) clearTimeout(retry);
      if (channel) void supabase.removeChannel(channel);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onOnline);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspaceId]);

  // ── mutations
  const isAdmin = initial.isAdmin;
  const canChangeStatus = useCallback((t: Task) =>
    isAdmin || (t.assignee_id !== null && (t.assignee_id === initial.me.id || (collaborators.get(t.id) ?? []).includes(initial.me.id))),
  [isAdmin, collaborators, initial.me.id]);

  const updateTask = useCallback(async (id: string, patch: Partial<Task>) => {
    const cur = taskRef.current.get(id);
    if (!cur) return false;
    upsert({ ...cur, ...patch, version: cur.version }); // optimistic
    const { data, error } = await supabase.from('tasks').update(patch)
      .eq('id', id).eq('version', cur.version).select(TASK_COLUMNS).maybeSingle();
    if (error) {
      setTaskMap((prev) => {                       // roll back unless something newer arrived meanwhile
        const now = prev.get(id);
        if (now && now.version !== cur.version) return prev;
        const n = new Map(prev); n.set(id, cur); return n;
      });
      toast.error(friendlyError(error));
      return false;
    }
    if (!data) {
      // Someone else saved first: never overwrite their change silently.
      const { data: fresh } = await supabase.from('tasks').select(TASK_COLUMNS).eq('id', id).maybeSingle();
      if (fresh) setTaskMap((prev) => new Map(prev).set(id, fresh as Task));
      else remove(id);
      toast.warning('Эту задачу только что изменил кто-то другой. Показана свежая версия — повторите своё изменение.');
      return false;
    }
    upsert(data as Task);
    return true;
  }, [supabase, upsert, remove]);

  const createTask = useCallback(async (input: NewTask) => {
    const { data, error } = await supabase.from('tasks')
      .insert({ ...input, workspace_id: workspaceId }).select(TASK_COLUMNS).single();
    if (error) { toast.error(friendlyError(error)); return null; }
    upsert(data as Task);
    return data as Task;
  }, [supabase, upsert, workspaceId]);

  const deleteTask = useCallback(async (id: string) => {
    const { error } = await supabase.from('tasks').delete().eq('id', id);
    if (error) { toast.error(friendlyError(error)); return false; }
    remove(id);
    return true;
  }, [supabase, remove]);

  const setCollaborators = useCallback(async (taskId: string, userIds: string[]) => {
    const current = collaborators.get(taskId) ?? [];
    const add = userIds.filter((u) => !current.includes(u));
    const del = current.filter((u) => !userIds.includes(u));
    if (add.length) {
      const { error } = await supabase.from('task_assignees').insert(add.map((user_id) => ({ task_id: taskId, user_id })));
      if (error) { toast.error(friendlyError(error)); return false; }
    }
    if (del.length) {
      const { error } = await supabase.from('task_assignees').delete().eq('task_id', taskId).in('user_id', del);
      if (error) { toast.error(friendlyError(error)); return false; }
    }
    setCollabMap((prev) => new Map(prev).set(taskId, userIds));
    return true;
  }, [supabase, collaborators]);

  const openTask = useCallback((id: string | null) => {
    const params = new URLSearchParams(searchParams.toString());
    if (id) params.set('task', id); else params.delete('task');
    const qs = params.toString();
    router.push(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }, [router, pathname, searchParams]);

  const claimTask = useCallback(async (id: string) => {
    const ok = await updateTask(id, { assignee_id: initial.me.id });
    if (ok) toast.success('Задача ваша — она уже в «Моих задачах»');
    return ok;
  }, [updateTask, initial.me.id]);
  const releaseTask = useCallback(async (id: string) => {
    const ok = await updateTask(id, { assignee_id: null });
    if (ok) toast.success('Задача вернулась в общие');
    return ok;
  }, [updateTask]);

  const value = useMemo<Ctx>(() => {
    const active = members.filter((m) => m.isActive).sort((a, b) => a.name.localeCompare(b.name));
    return {
      me: initial.me, isAdmin, workspaceId,
      members: active,
      membersById: new Map(members.map((m) => [m.id, m])),
      projects: projects.filter((p) => !p.archived_at).sort((a, b) => a.position - b.position),
      projectsById: new Map(projects.map((p) => [p.id, p])),
      categories: initial.categories,
      tasks: [...taskMap.values()],
      tasksLoaded, collaborators, connection, recentlyChanged,
      canChangeStatus, claimTask, releaseTask, updateTask, createTask, deleteTask, setCollaborators, openTask,
      openCreate: (d) => setCreateDefaults(d ?? {}), createDefaults, closeCreate: () => setCreateDefaults(null),
      refresh,
    };
  }, [members, projects, taskMap, tasksLoaded, collaborators, connection, recentlyChanged, canChangeStatus, claimTask, releaseTask,
      updateTask, createTask, deleteTask, setCollaborators, openTask, createDefaults, refresh, initial, isAdmin, workspaceId]);

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}
