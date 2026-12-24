'use client';

import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Eye, Radio, RotateCcw } from 'lucide-react';
import { navigate, usePathname } from '@/demo/navigation';
import { asTeammate, createClient, demoDb, setDemoActor } from '@/lib/supabase/client';
import { CATEGORIES, PEOPLE } from '@/demo/seed';
import { WorkspaceProvider } from '@/components/workspace-provider';
import { Sidebar } from '@/components/sidebar';
import { TaskDrawer } from '@/components/tasks/task-drawer';
import { TaskCreateDialog } from '@/components/tasks/task-create-dialog';
import { Topbar } from '@/components/topbar';
import { OverviewScreen } from '@/screens/overview-screen';
import { TasksScreen } from '@/screens/tasks-screen';
import { MyTasksScreen } from '@/screens/my-tasks-screen';
import { PoolScreen } from '@/screens/pool-screen';
import { ProjectScreen } from '@/screens/project-screen';
import { TeamManager, type TeamRow } from '@/screens/team-manager';
import JoinScreen from '@/screens/join-screen';
import type { Member, Project } from '@/lib/types';
import { addDaysISO } from '@/lib/task-meta';

const VIEWERS = [
  { id: 'u-milena', label: 'Милена · админ' },
  { id: 'u-dana', label: 'Дана · команда' },
];

// The browser frame blocks confirm(); in the preview every confirmation is a yes.
if (typeof window !== 'undefined') window.confirm = () => true;

/** Server routes the real app calls, answered from the in-memory data. */
function installFetchShim(onJoin: () => void) {
  const real = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } });
    const code = () => Array.from({ length: 4 }, () => Array.from({ length: 4 }, () => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 31)]).join('')).join('-');
    if (url === '/api/auth/redeem') { setTimeout(onJoin, 400); return json({ ok: true }); }
    if (url === '/api/team') {
      const { fullName } = JSON.parse(String(init?.body ?? '{}'));
      const id = 'u-' + Math.random().toString(36).slice(2, 8);
      demoDb.profiles.push({ id, full_name: fullName, auth_kind: 'code' });
      demoDb.workspace_members.push({ workspace_id: 'ws', user_id: id, role: 'member', is_active: true, joined_at: new Date().toISOString() });
      const c = code();
      return json({ userId: id, fullName, code: c, link: `https://<адрес-приложения>/join#${c}` });
    }
    const m = url.match(/^\/api\/team\/([^/]+)\/(code|revoke)$/);
    if (m) {
      const mem = demoDb.workspace_members.find((x) => x.user_id === m[1]);
      const prof = demoDb.profiles.find((x) => x.id === m[1]);
      if (!mem || !prof) return json({ error: 'Человек не найден.' }, 404);
      if (m[2] === 'revoke') { mem.is_active = false; return json({ ok: true }); }
      mem.is_active = true; const c = code();
      return json({ userId: m[1], fullName: prof.full_name, code: c, link: `https://<адрес-приложения>/join#${c}` });
    }
    return real(input, init);
  };
}

export default function Preview() {
  const path = usePathname();
  const [viewer, setViewer] = useState('u-milena');
  const [epoch, setEpoch] = useState(0); // remount after team changes
  const person = PEOPLE.find((p) => p.id === viewer)!;
  const isAdmin = person.role === 'admin';
  setDemoActor(viewer, isAdmin);

  useEffect(() => installFetchShim(() => { setViewer('u-dana'); navigate('/my-tasks'); toast.success('Вы вошли как Дана'); }), []);

  const initial = useMemo(() => {
    const members: Member[] = demoDb.workspace_members.map((m) => ({
      id: m.user_id, role: m.role, isActive: m.is_active,
      name: demoDb.profiles.find((p) => p.id === m.user_id)?.full_name ?? '',
    }));
    return {
      me: { id: viewer, name: person.name }, isAdmin, workspaceId: 'ws', members,
      projects: demoDb.projects as unknown as Project[], categories: CATEGORIES,
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewer, epoch]);

  if (path === '/join') {
    return <><DemoBar viewer={viewer} setViewer={setViewer} /><JoinScreen onJoined={() => {}} /></>;
  }

  return (
    <WorkspaceProvider key={`${viewer}:${epoch}`} initial={initial}>
      <DemoBar viewer={viewer} setViewer={(v) => { setViewer(v); navigate('/'); }} />
      <div className="min-h-dvh lg:flex">
        <Sidebar name={person.name} isAdmin={isAdmin} />
        <main className="min-w-0 flex-1">
          {path === '/my-tasks' ? <MyTasksScreen />
            : path === '/pool' ? <PoolScreen />
            : path.startsWith('/projects/') ? <ProjectScreen key={path} id={path.slice('/projects/'.length)} />
            : path === '/tasks' ? <TasksScreen />
            : path === '/settings/team' && isAdmin ? <TeamScreen onChange={() => setEpoch((e) => e + 1)} />
            : <OverviewScreen />}
        </main>
      </div>
      <TaskDrawer />
      <TaskCreateDialog />
    </WorkspaceProvider>
  );
}

function TeamScreen({ onChange }: { onChange: () => void }) {
  const rows: TeamRow[] = demoDb.workspace_members.map((m) => {
    const p = demoDb.profiles.find((x) => x.id === m.user_id)!;
    return {
      userId: m.user_id, name: p.full_name, authKind: p.auth_kind, email: p.auth_kind === 'email' ? 'почта@…' : null,
      role: m.role, isActive: m.is_active,
      code: p.auth_kind === 'code' ? { created_at: new Date().toISOString(), last_used_at: m.user_id === 'u-jasmin' ? null : new Date(Date.now() - 864e5).toISOString() } : null,
    };
  });
  // TeamManager calls router.refresh() after each action; re-render from the in-memory data.
  const [, force] = useState(0);
  useEffect(() => { const t = setInterval(() => force((n) => n + 1), 800); return () => clearInterval(t); }, []);
  return (
    <>
      <Topbar title="Команда и доступ" />
      <div className="mx-auto max-w-4xl px-4 py-6 sm:px-8">
        <p className="text-sm text-ink-muted">Добавьте человека по имени и отправьте ему личный код. Код работает, пока вы не закроете доступ или не выдадите новый.</p>
        <TeamManager key={rows.length} initialRows={rows} currentUserId="u-milena" />
        <button onClick={onChange} className="btn-ghost mt-4 text-xs">Обновить списки команды по всему приложению</button>
      </div>
    </>
  );
}

let step = 0;
async function simulateTeammate(viewer: string) {
  const sb = createClient();
  const open = demoDb.tasks.filter((t) => t.status !== 'done' && !t.archived_at);
  const nameOf = (id: string) => demoDb.profiles.find((p) => p.id === id)?.full_name ?? '';
  const s = step++ % 4;
  if (s === 0) {
    const t = open.find((x) => x.assignee_id && x.assignee_id !== viewer && x.status !== 'review') ?? open[0];
    const next = t.status === 'todo' ? 'in_progress' : 'review';
    await asTeammate(t.assignee_id, () => sb.from('tasks').update({ status: next }).eq('id', t.id).eq('version', t.version));
    toast(`${nameOf(t.assignee_id)} двигает «${t.title}»`, { description: 'Пришло само, без обновления страницы.' });
  } else if (s === 1) {
    const t = open.find((x) => !x.assignee_id);
    if (!t) { toast('Свободных задач не осталось'); return; }
    await asTeammate('u-stella', () => sb.from('tasks').update({ assignee_id: 'u-stella' }).eq('id', t.id).eq('version', t.version));
    toast(`Стелла берёт общую задачу «${t.title}»`, { description: 'Задача ушла из «Общих» к Стелле.' });
  } else if (s === 2) {
    const by = viewer === 'u-kristina' ? 'u-milena' : 'u-kristina';
    await asTeammate(by, () => sb.from('tasks').insert({ title: 'Квиз для новогоднего клуба', assignee_id: viewer, status: 'todo', priority: 'high', due_date: addDaysISO(2), project_id: 'p-club' }).select().single());
    toast(`${nameOf(by)} назначает вам задачу`, { description: 'Загляните в «Мои задачи» и на колокольчик.' });
  } else {
    const t = demoDb.tasks.find((x) => x.id === 't-1')!;
    await asTeammate('u-kris', () => sb.from('task_comments').insert({ task_id: t.id, body: `@${nameOf(viewer)} слова проверил(а), всё совпадает!`, mentions: [viewer] }));
    toast('Крис упоминает вас в комментарии', { description: 'Смотрите колокольчик.' });
  }
}

function DemoBar({ viewer, setViewer }: { viewer: string; setViewer: (v: string) => void }) {
  return (
    <div className="relative z-30 flex flex-wrap items-center gap-x-3 gap-y-2 bg-navy px-4 py-2 text-xs text-white sm:px-6">
      <span className="flex items-center gap-1.5 font-semibold"><Eye className="h-3.5 w-3.5 text-sun" />Превью<span className="hidden sm:inline">&nbsp;на примерных данных — ничего не сохраняется</span></span>
      <span className="hidden text-white/60 md:inline">Смотреть как</span>
      <div className="flex rounded-md bg-white/10 p-0.5">
        {VIEWERS.map((v) => (
          <button key={v.id} onClick={() => setViewer(v.id)}
            className={`h-7 rounded px-2.5 font-semibold transition ${viewer === v.id ? 'bg-white text-navy' : 'text-white/80 hover:text-white'}`}>{v.label}</button>
        ))}
      </div>
      <button onClick={() => void simulateTeammate(viewer)} className="flex h-7 items-center gap-1.5 rounded-md bg-sun px-2.5 font-semibold text-navy hover:brightness-95">
        <Radio className="h-3.5 w-3.5" />Действие коллеги
      </button>
      <button onClick={() => navigate('/join')} className="h-7 rounded-md px-2 font-semibold text-white/80 hover:text-white">Экран входа</button>
      <button onClick={() => window.location.reload()} className="ml-auto flex h-7 items-center gap-1 rounded-md px-2 text-white/70 hover:text-white" title="Вернуть примерные данные">
        <RotateCcw className="h-3.5 w-3.5" />Сначала
      </button>
    </div>
  );
}
