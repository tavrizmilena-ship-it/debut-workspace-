'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import { Archive, Calendar, CheckSquare, Loader2, MessageSquare, Plus, Send, Trash2, X } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { useWorkspace } from '@/components/workspace-provider';
import { Avatar, PriorityMark, StatusSelect } from '@/components/ui/bits';
import { PRIORITIES, formatDue, friendlyError, isOverdue, timeAgo } from '@/lib/task-meta';
import { describeActivity } from '@/lib/activity-text';
import type { Activity, ChecklistItem, Comment, Task } from '@/lib/types';
import { cn } from '@/lib/utils';

/** Task details panel, opened anywhere with ?task=<id>. */
export function TaskDrawer() {
  const params = useSearchParams();
  const id = params.get('task');
  const { tasks, openTask, tasksLoaded } = useWorkspace();
  const task = useMemo(() => tasks.find((t) => t.id === id) ?? null, [tasks, id]);

  useEffect(() => {
    if (!id) return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !(e.target as HTMLElement).closest('input,textarea,select')) openTask(null); };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [id, openTask]);

  if (!id) return null;
  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <div className="absolute inset-0 bg-ink/20 animate-[fade_.15s_ease-out]" onClick={() => openTask(null)} />
      <aside role="dialog" aria-modal="true" aria-label="Task details"
        className="relative flex h-full w-full max-w-xl flex-col bg-white shadow-2xl animate-[slidein_.18s_ease-out]">
        {task ? <TaskDetails key={task.id} task={task} /> : (
          <div className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center text-sm text-ink-muted">
            {tasksLoaded ? <>This task was archived or deleted.<button className="btn-secondary" onClick={() => openTask(null)}>Close</button></>
              : <Loader2 className="h-5 w-5 animate-spin" />}
          </div>
        )}
      </aside>
    </div>
  );
}

function TaskDetails({ task }: { task: Task }) {
  const ws = useWorkspace();
  const { isAdmin, membersById, projectsById, members, projects, categories, updateTask, deleteTask, openTask,
    canChangeStatus, collaborators, setCollaborators, recentlyChanged } = ws;
  const supabase = createClient();
  const [title, setTitle] = useState(task.title);
  const [description, setDescription] = useState(task.description ?? '');
  useEffect(() => setTitle(task.title), [task.title]);
  useEffect(() => setDescription(task.description ?? ''), [task.description]);

  const save = (patch: Partial<Task>) => updateTask(task.id, patch);
  const overdue = isOverdue(task);
  const collabs = collaborators.get(task.id) ?? [];
  const project = task.project_id ? projectsById.get(task.project_id) : null;

  async function archive() {
    if (await save({ archived_at: new Date().toISOString() })) { toast.success('Task archived'); openTask(null); }
  }
  async function remove() {
    if (!confirm(`Delete “${task.title}” permanently? Its checklist and comments are deleted too. Archiving keeps history instead.`)) return;
    if (await deleteTask(task.id)) { toast.success('Task deleted'); openTask(null); }
  }

  return (
    <>
      <header className={cn('flex items-start gap-2 border-b border-line px-5 py-4', recentlyChanged.has(task.id) && 'just-changed')}>
        <div className="min-w-0 flex-1">
          {isAdmin ? (
            <textarea value={title} rows={1} maxLength={200} aria-label="Title"
              onChange={(e) => setTitle(e.target.value)}
              onBlur={() => { const v = title.trim(); if (v && v !== task.title) void save({ title: v }); else setTitle(task.title); }}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); (e.target as HTMLTextAreaElement).blur(); } }}
              className="w-full resize-none rounded-md border border-transparent bg-transparent px-1 -mx-1 text-lg font-bold leading-snug outline-none hover:border-line focus:border-teal [field-sizing:content]" />
          ) : <h2 className="text-lg font-bold leading-snug">{task.title}</h2>}
          <p className="mt-1 text-xs text-ink-faint">
            Created by {membersById.get(task.created_by)?.name ?? '—'} · {timeAgo(task.created_at)}
            {task.updated_at !== task.created_at && <> · updated {timeAgo(task.updated_at)}{task.updated_by && ` by ${membersById.get(task.updated_by)?.name.split(' ')[0] ?? '—'}`}</>}
          </p>
        </div>
        {isAdmin && (
          <>
            <button onClick={archive} className="btn-ghost h-8 w-8 px-0" title="Archive"><Archive className="h-4 w-4" /></button>
            <button onClick={remove} className="btn-ghost h-8 w-8 px-0 hover:text-burgundy" title="Delete"><Trash2 className="h-4 w-4" /></button>
          </>
        )}
        <button onClick={() => openTask(null)} className="btn-ghost h-8 w-8 px-0" aria-label="Close"><X className="h-4 w-4" /></button>
      </header>

      <div className="flex-1 overflow-y-auto">
        <dl className="grid grid-cols-[7.5rem_1fr] items-center gap-x-3 gap-y-3 px-5 py-4 text-sm">
          <dt className="text-ink-muted">Status</dt>
          <dd><StatusSelect value={task.status} disabled={!canChangeStatus(task)} onChange={(s) => void save({ status: s })} /></dd>

          <dt className="text-ink-muted">Assignee</dt>
          <dd>{isAdmin ? (
            <select className="input h-8 w-auto" value={task.assignee_id} onChange={(e) => void save({ assignee_id: e.target.value })}>
              {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          ) : <span className="flex items-center gap-2"><Avatar size="sm" id={task.assignee_id} name={membersById.get(task.assignee_id)?.name ?? '?'} />{membersById.get(task.assignee_id)?.name}</span>}</dd>

          <dt className="text-ink-muted">Due date</dt>
          <dd className="flex items-center gap-2">
            {isAdmin ? (
              <input type="date" className={cn('input h-8 w-auto', overdue && 'border-burgundy/40 text-burgundy')} value={task.due_date}
                onChange={(e) => e.target.value && void save({ due_date: e.target.value })} />
            ) : <span className={cn('flex items-center gap-1.5', overdue && 'font-semibold text-burgundy')}><Calendar className="h-3.5 w-3.5" />{formatDue(task.due_date)}</span>}
            {overdue && <span className="rounded-full bg-burgundy-50 px-2 py-0.5 text-xs font-semibold text-burgundy">Overdue</span>}
          </dd>

          <dt className="text-ink-muted">Priority</dt>
          <dd>{isAdmin ? (
            <select className="input h-8 w-auto" value={task.priority} onChange={(e) => void save({ priority: e.target.value as Task['priority'] })}>
              {PRIORITIES.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
            </select>
          ) : <PriorityMark priority={task.priority} withLabel />}</dd>

          <dt className="text-ink-muted">Project</dt>
          <dd>{isAdmin ? (
            <select className="input h-8 w-auto max-w-full" value={task.project_id ?? ''} onChange={(e) => void save({ project_id: e.target.value || null })}>
              <option value="">No project</option>
              {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          ) : project ? <span className="flex items-center gap-2"><span className="h-2 w-2 rounded-full" style={{ background: project.color }} />{project.name}</span> : <span className="text-ink-faint">—</span>}</dd>

          {(isAdmin || task.category_id) && <>
            <dt className="text-ink-muted">Category</dt>
            <dd>{isAdmin ? (
              <select className="input h-8 w-auto" value={task.category_id ?? ''} onChange={(e) => void save({ category_id: e.target.value || null })}>
                <option value="">None</option>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            ) : categories.find((c) => c.id === task.category_id)?.name}</dd>
          </>}

          <dt className="self-start pt-1 text-ink-muted">Collaborators</dt>
          <dd className="flex flex-wrap gap-1.5">
            {isAdmin ? members.filter((m) => m.id !== task.assignee_id).map((m) => {
              const on = collabs.includes(m.id);
              return (
                <button key={m.id} type="button" onClick={() => void setCollaborators(task.id, on ? collabs.filter((u) => u !== m.id) : [...collabs, m.id])}
                  className={cn('rounded-full border px-2.5 py-1 text-xs font-medium transition', on ? 'border-teal bg-teal-50 text-teal-700' : 'border-line text-ink-muted hover:border-ink-faint')}>
                  {m.name.split(' ')[0]}
                </button>
              );
            }) : collabs.length ? collabs.map((u) => <Avatar key={u} size="sm" id={u} name={membersById.get(u)?.name ?? '?'} />)
              : <span className="text-ink-faint">—</span>}
          </dd>
        </dl>

        <section className="border-t border-line px-5 py-4">
          <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-ink-faint">Description</h3>
          {isAdmin ? (
            <textarea rows={3} value={description} placeholder="Add details, links, context…"
              onChange={(e) => setDescription(e.target.value)}
              onBlur={() => { const v = description.trim() || null; if (v !== (task.description ?? null)) void save({ description: v }); }}
              className="input h-auto min-h-[4.5rem] py-2 [field-sizing:content]" />
          ) : <p className="whitespace-pre-wrap text-sm">{task.description || <span className="text-ink-faint">No description.</span>}</p>}
        </section>

        <Checklist task={task} canTick={canChangeStatus(task)} canEdit={isAdmin} />
        <Comments task={task} />
        <History taskId={task.id} supabase={supabase} />
      </div>
    </>
  );
}

function Checklist({ task, canTick, canEdit }: { task: Task; canTick: boolean; canEdit: boolean }) {
  const supabase = createClient();
  const [items, setItems] = useState<ChecklistItem[] | null>(null);
  const [draft, setDraft] = useState('');

  const load = useCallback(async () => {
    const { data } = await supabase.from('task_checklist_items').select('id, task_id, title, is_done, position')
      .eq('task_id', task.id).order('position');
    setItems((data as ChecklistItem[]) ?? []);
  }, [supabase, task.id]);

  useEffect(() => {
    void load();
    const ch = supabase.channel(`checklist:${task.id}:${Date.now()}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'task_checklist_items', filter: `task_id=eq.${task.id}` }, () => void load())
      .subscribe();
    return () => { void supabase.removeChannel(ch); };
  }, [supabase, task.id, load]);

  async function toggle(it: ChecklistItem) {
    setItems((xs) => xs?.map((x) => x.id === it.id ? { ...x, is_done: !x.is_done } : x) ?? null);
    const { error } = await supabase.from('task_checklist_items').update({ is_done: !it.is_done }).eq('id', it.id);
    if (error) { toast.error(friendlyError(error)); void load(); }
  }
  async function add(e: React.FormEvent) {
    e.preventDefault();
    const title = draft.trim();
    if (!title) return;
    setDraft('');
    const { error } = await supabase.from('task_checklist_items').insert({ task_id: task.id, title });
    if (error) { toast.error(friendlyError(error)); setDraft(title); } else void load();
  }
  async function del(it: ChecklistItem) {
    setItems((xs) => xs?.filter((x) => x.id !== it.id) ?? null);
    const { error } = await supabase.from('task_checklist_items').delete().eq('id', it.id);
    if (error) { toast.error(friendlyError(error)); void load(); }
  }

  if (items === null) return null;
  if (!items.length && !canEdit) return null;
  const done = items.filter((i) => i.is_done).length;
  const pct = items.length ? Math.round((done / items.length) * 100) : 0;

  return (
    <section className="border-t border-line px-5 py-4">
      <div className="mb-2 flex items-center gap-2">
        <CheckSquare className="h-3.5 w-3.5 text-ink-faint" />
        <h3 className="text-xs font-bold uppercase tracking-wider text-ink-faint">Checklist</h3>
        {items.length > 0 && <span className="text-xs text-ink-muted">{done}/{items.length}</span>}
      </div>
      {items.length > 0 && (
        <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-line">
          <div className="h-full rounded-full bg-teal transition-all" style={{ width: `${pct}%` }} />
        </div>
      )}
      <ul className="space-y-0.5">
        {items.map((it) => (
          <li key={it.id} className="group flex items-center gap-2.5 rounded-md px-1 py-1 hover:bg-paper">
            <input type="checkbox" checked={it.is_done} disabled={!canTick} onChange={() => void toggle(it)}
              className="h-4 w-4 shrink-0 accent-teal" aria-label={it.title} />
            <span className={cn('flex-1 text-sm', it.is_done && 'text-ink-faint line-through')}>{it.title}</span>
            {canEdit && <button onClick={() => void del(it)} className="opacity-0 group-hover:opacity-100 text-ink-faint hover:text-burgundy" aria-label="Remove item"><X className="h-3.5 w-3.5" /></button>}
          </li>
        ))}
      </ul>
      {canEdit && (
        <form onSubmit={add} className="mt-2 flex gap-2">
          <input value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={300} placeholder="Add a step…" className="input h-8" />
          <button className="btn-secondary h-8 px-2.5" disabled={!draft.trim()} aria-label="Add step"><Plus className="h-4 w-4" /></button>
        </form>
      )}
    </section>
  );
}

function Comments({ task }: { task: Task }) {
  const supabase = createClient();
  const { me, membersById, members, isAdmin } = useWorkspace();
  const [comments, setComments] = useState<Comment[] | null>(null);
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ id: string; body: string } | null>(null);
  const boxRef = useRef<HTMLTextAreaElement>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    const { data } = await supabase.from('task_comments').select('id, task_id, author_id, body, mentions, edited_at, created_at')
      .eq('task_id', task.id).order('created_at');
    setComments((data as Comment[]) ?? []);
  }, [supabase, task.id]);

  useEffect(() => {
    void load();
    const ch = supabase.channel(`comments:${task.id}:${Date.now()}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'task_comments', filter: `task_id=eq.${task.id}` }, () => void load())
      .subscribe();
    return () => { void supabase.removeChannel(ch); };
  }, [supabase, task.id, load]);

  const candidates = mentionQuery === null ? [] :
    members.filter((m) => m.id !== me.id && m.name.toLowerCase().startsWith(mentionQuery.toLowerCase())).slice(0, 5);

  function onType(v: string) {
    setBody(v);
    const caret = boxRef.current?.selectionStart ?? v.length;
    const m = /(^|\s)@([\p{L}]*)$/u.exec(v.slice(0, caret));
    setMentionQuery(m ? m[2] : null);
  }
  function pickMention(name: string) {
    const first = name.split(' ')[0];
    const caret = boxRef.current?.selectionStart ?? body.length;
    const before = body.slice(0, caret).replace(/@([\p{L}]*)$/u, `@${first} `);
    setBody(before + body.slice(caret));
    setMentionQuery(null);
    boxRef.current?.focus();
  }

  async function send(e?: React.FormEvent) {
    e?.preventDefault();
    const text = body.trim();
    if (!text) return;
    const mentions = members.filter((m) => m.id !== me.id && new RegExp(`@${m.name.split(' ')[0]}\\b`, 'iu').test(text)).map((m) => m.id);
    setBusy(true);
    const { error } = await supabase.from('task_comments').insert({ task_id: task.id, body: text, mentions, author_id: me.id });
    setBusy(false);
    if (error) return toast.error(friendlyError(error));
    setBody('');
    await load();
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }
  async function saveEdit() {
    if (!editing) return;
    const text = editing.body.trim();
    if (!text) return;
    const { error } = await supabase.from('task_comments').update({ body: text }).eq('id', editing.id);
    if (error) return toast.error(friendlyError(error));
    setEditing(null); void load();
  }
  async function del(c: Comment) {
    if (!confirm('Delete this comment?')) return;
    const { error } = await supabase.from('task_comments').delete().eq('id', c.id);
    if (error) return toast.error(friendlyError(error));
    void load();
  }

  return (
    <section className="border-t border-line px-5 py-4">
      <div className="mb-3 flex items-center gap-2">
        <MessageSquare className="h-3.5 w-3.5 text-ink-faint" />
        <h3 className="text-xs font-bold uppercase tracking-wider text-ink-faint">Comments</h3>
        {comments && comments.length > 0 && <span className="text-xs text-ink-muted">{comments.length}</span>}
      </div>
      <ul className="space-y-3">
        {comments?.map((c) => {
          const author = membersById.get(c.author_id);
          const mine = c.author_id === me.id;
          return (
            <li key={c.id} className="group flex gap-2.5">
              <Avatar size="sm" id={c.author_id} name={author?.name ?? '?'} />
              <div className="min-w-0 flex-1">
                <p className="text-xs"><span className="font-semibold">{author?.name ?? 'Former member'}</span>
                  <span className="text-ink-faint"> · {timeAgo(c.created_at)}{c.edited_at && ' · edited'}</span>
                  {(mine || isAdmin) && editing?.id !== c.id && (
                    <span className="ml-2 hidden gap-2 text-ink-faint group-hover:inline-flex">
                      {mine && <button className="hover:text-ink" onClick={() => setEditing({ id: c.id, body: c.body })}>Edit</button>}
                      <button className="hover:text-burgundy" onClick={() => void del(c)}>Delete</button>
                    </span>
                  )}
                </p>
                {editing?.id === c.id ? (
                  <div className="mt-1 space-y-1.5">
                    <textarea className="input h-auto py-2" rows={2} value={editing.body} onChange={(e) => setEditing({ ...editing, body: e.target.value })} />
                    <div className="flex gap-2"><button className="btn-primary h-7 px-2.5 text-xs" onClick={() => void saveEdit()}>Save</button>
                      <button className="btn-ghost h-7 px-2.5 text-xs" onClick={() => setEditing(null)}>Cancel</button></div>
                  </div>
                ) : (
                  <p className="mt-0.5 whitespace-pre-wrap break-words text-sm">{renderMentions(c.body)}</p>
                )}
              </div>
            </li>
          );
        })}
        {comments?.length === 0 && <li className="text-sm text-ink-faint">No comments yet.</li>}
      </ul>
      <div ref={endRef} />
      <form onSubmit={send} className="relative mt-3">
        {candidates.length > 0 && (
          <ul className="absolute bottom-full left-0 mb-1 w-56 rounded-lg border border-line bg-white p-1 shadow-lg">
            {candidates.map((m) => (
              <li key={m.id}><button type="button" onMouseDown={(e) => { e.preventDefault(); pickMention(m.name); }}
                className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-paper">
                <Avatar size="sm" id={m.id} name={m.name} />{m.name}</button></li>
            ))}
          </ul>
        )}
        <div className="flex items-end gap-2">
          <textarea ref={boxRef} rows={2} value={body} maxLength={5000} placeholder="Write a comment… use @ to mention someone"
            onChange={(e) => onType(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && candidates.length > 0) { e.preventDefault(); pickMention(candidates[0].name); return; }
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); void send(); }
            }}
            className="input h-auto py-2" />
          <button className="btn-primary h-10 w-10 shrink-0 px-0" disabled={busy || !body.trim()} aria-label="Send comment">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          </button>
        </div>
        <p className="mt-1 text-[11px] text-ink-faint">Ctrl/⌘ + Enter to send</p>
      </form>
    </section>
  );
}

function renderMentions(text: string) {
  return text.split(/(@[\p{L}]+)/u).map((part, i) =>
    part.startsWith('@') ? <span key={i} className="font-semibold text-teal-700">{part}</span> : part);
}

function History({ taskId, supabase }: { taskId: string; supabase: ReturnType<typeof createClient> }) {
  const { membersById } = useWorkspace();
  const [rows, setRows] = useState<Activity[]>([]);
  const load = useCallback(async () => {
    const { data } = await supabase.from('activity_logs').select('id, actor_id, action, entity_type, entity_id, entity_title, project_id, changes, created_at')
      .eq('entity_type', 'task').eq('entity_id', taskId).order('created_at', { ascending: false }).limit(30);
    setRows((data as Activity[]) ?? []);
  }, [supabase, taskId]);
  useEffect(() => {
    void load();
    const ch = supabase.channel(`history:${taskId}:${Date.now()}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'activity_logs', filter: `entity_id=eq.${taskId}` }, () => void load())
      .subscribe();
    return () => { void supabase.removeChannel(ch); };
  }, [supabase, taskId, load]);
  if (!rows.length) return null;
  return (
    <section className="border-t border-line px-5 py-4 pb-8">
      <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-ink-faint">History</h3>
      <ol className="space-y-1.5">
        {rows.map((a) => {
          const d = describeActivity({ ...a, entity_title: null }, membersById);
          return <li key={a.id} className="text-xs text-ink-muted"><span className="font-semibold text-ink">{d.who}</span> {d.text.replace(/\s+/g, ' ').trim()} <span className="text-ink-faint">· {timeAgo(a.created_at)}</span></li>;
        })}
      </ol>
    </section>
  );
}
