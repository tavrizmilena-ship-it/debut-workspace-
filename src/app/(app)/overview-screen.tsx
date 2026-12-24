'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { AlertCircle, ArrowRight, CalendarClock, CheckCircle2, CircleDot, Hand, ListTodo, Plus } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { Topbar } from '@/components/topbar';
import { useWorkspace } from '@/components/workspace-provider';
import { AssigneeMark, Avatar, PriorityMark, Skeleton, StatusPill } from '@/components/ui/bits';
import { describeActivity } from '@/lib/activity-text';
import { ProjectIcon, tint } from '@/lib/project-icons';
import { formatDue, isOverdue, isUpcoming, plural, timeAgo, todayISO } from '@/lib/task-meta';
import type { Activity } from '@/lib/types';
import { cn } from '@/lib/utils';

function greeting(h: number) {
  if (h < 5) return 'Доброй ночи';
  if (h < 12) return 'Доброе утро';
  if (h < 18) return 'Добрый день';
  return 'Добрый вечер';
}

export function OverviewScreen() {
  const { me, tasks, tasksLoaded, members, membersById, projects, projectsById, isAdmin, openCreate, openTask, claimTask } = useWorkspace();
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => setNow(new Date()), []);

  const stats = useMemo(() => {
    const today = todayISO();
    return {
      total: tasks.length,
      progress: tasks.filter((t) => t.status === 'in_progress').length,
      done: tasks.filter((t) => t.status === 'done').length,
      overdue: tasks.filter((t) => isOverdue(t, today)).length,
      upcoming: tasks.filter((t) => isUpcoming(t, today)).length,
      free: tasks.filter((t) => !t.assignee_id && t.status !== 'done').length,
    };
  }, [tasks]);

  const pool = useMemo(() => tasks.filter((t) => !t.assignee_id && t.status !== 'done')
    .sort((a, b) => a.due_date.localeCompare(b.due_date)).slice(0, 4), [tasks]);

  const projectStats = useMemo(() => projects.map((p) => {
    const own = tasks.filter((t) => t.project_id === p.id);
    const done = own.filter((t) => t.status === 'done').length;
    return { p, total: own.length, open: own.length - done, pct: own.length ? Math.round((done / own.length) * 100) : 0 };
  }), [projects, tasks]);

  const workload = useMemo(() => {
    const today = todayISO();
    return members.map((m) => {
      const own = tasks.filter((t) => t.assignee_id === m.id);
      return { m, active: own.filter((t) => t.status !== 'done').length, done: own.filter((t) => t.status === 'done').length,
        overdue: own.filter((t) => isOverdue(t, today)).length };
    });
  }, [members, tasks]);

  const deadlines = useMemo(() =>
    tasks.filter((t) => t.status !== 'done').sort((a, b) => a.due_date.localeCompare(b.due_date)).slice(0, 7), [tasks]);

  const cards = [
    { label: 'Все задачи', value: stats.total, href: '/tasks', icon: ListTodo, box: 'bg-white', ic: 'bg-navy text-white' },
    { label: 'В работе', value: stats.progress, href: '/tasks?status=in_progress', icon: CircleDot, box: 'bg-teal-50', ic: 'bg-teal text-white' },
    { label: 'Свободные', value: stats.free, href: '/pool', icon: Hand, box: 'bg-sun-50', ic: 'bg-sun text-navy' },
    { label: 'Ближайшие 7 дней', value: stats.upcoming, href: '/tasks?due=week', icon: CalendarClock, box: 'bg-cream-50', ic: 'bg-cream text-navy' },
    { label: 'Просрочено', value: stats.overdue, href: '/tasks?due=overdue', icon: AlertCircle, box: stats.overdue ? 'bg-burgundy-50' : 'bg-white', ic: stats.overdue ? 'bg-burgundy text-white' : 'bg-navy-50 text-ink-faint' },
    { label: 'Готово', value: stats.done, href: '/tasks?due=done', icon: CheckCircle2, box: 'bg-white', ic: 'bg-navy-50 text-navy' },
  ];

  return (
    <>
      <Topbar title="Главная" />
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-8">
        <div className="mb-6 flex flex-wrap items-end gap-4">
          <div>
            <h2 className="text-2xl font-bold tracking-tight">{now ? greeting(now.getHours()) : 'Привет'}, {me.name.split(' ')[0]}!</h2>
            <p className="mt-1 text-sm text-ink-muted">Вот что происходит в DÉBUT сейчас.</p>
          </div>
          {!isAdmin && (
            <Link href="/my-tasks" className="btn-primary ml-auto">Мои задачи<ArrowRight className="h-4 w-4" /></Link>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
          {cards.map((c) => (
            <Link key={c.label} href={c.href} className={cn('group rounded-xl border border-line p-4 shadow-card transition hover:-translate-y-0.5 hover:shadow-md', c.box)}>
              <span className={cn('grid h-8 w-8 place-items-center rounded-lg', c.ic)}><c.icon className="h-4 w-4" /></span>
              <p className="mt-3 text-2xl font-bold tabular-nums">{tasksLoaded ? c.value : <Skeleton className="h-7 w-10" />}</p>
              <p className="text-xs font-semibold text-ink-muted">{c.label}</p>
            </Link>
          ))}
        </div>

        {/* Shared pool */}
        <section className="mt-6 overflow-hidden rounded-2xl border border-[#efd98a] bg-sun-50">
          <header className="flex flex-wrap items-center gap-3 px-5 pt-4">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-sun text-navy"><Hand className="h-5 w-5" /></span>
            <div className="flex-1">
              <h3 className="font-bold">Общие задачи — можно взять</h3>
              <p className="text-xs text-ink-muted">Задачи без исполнителя. Нажмите «Взять себе», и задача окажется в ваших.</p>
            </div>
            {isAdmin && <button onClick={() => openCreate({ assignee_id: null })} className="btn h-9 bg-white px-3 text-navy ring-1 ring-[#efd98a] hover:bg-white/70"><Plus className="h-4 w-4" />Добавить в общие</button>}
            <Link href="/pool" className="text-sm font-semibold text-navy hover:underline">Все →</Link>
          </header>
          <div className="grid gap-3 p-5 sm:grid-cols-2 xl:grid-cols-4">
            {!tasksLoaded ? [0, 1].map((i) => <Skeleton key={i} className="h-28" />)
              : pool.length === 0 ? <p className="col-span-full py-3 text-sm text-ink-muted">Свободных задач сейчас нет.</p>
              : pool.map((t) => {
                const p = t.project_id ? projectsById.get(t.project_id) : null;
                return (
                  <article key={t.id} className="flex flex-col rounded-xl bg-white p-3.5 shadow-card ring-1 ring-black/[.04]">
                    <button onClick={() => openTask(t.id)} className="text-left text-sm font-semibold leading-snug hover:text-teal">{t.title}</button>
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                      {p && <span className="inline-flex items-center gap-1.5"><ProjectIcon project={p} size="sm" />{p.name}</span>}
                      <span>до {formatDue(t.due_date).toLowerCase()}</span>
                      <PriorityMark priority={t.priority} />
                    </div>
                    <button onClick={() => void claimTask(t.id)} className="btn mt-3 h-8 self-start bg-sun px-3 text-xs text-navy hover:brightness-95">Взять себе</button>
                  </article>
                );
              })}
          </div>
        </section>

        {/* Projects */}
        <section className="mt-6">
          <h3 className="mb-3 text-sm font-bold">Проекты</h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {projectStats.map(({ p, open, total, pct }) => (
              <Link key={p.id} href={`/projects/${p.id}`} className="group rounded-xl border border-line p-4 transition hover:-translate-y-0.5 hover:shadow-md"
                style={{ background: `linear-gradient(180deg, ${tint(p.color, 0.1)}, #fff 70%)` }}>
                <div className="flex items-center gap-3">
                  <ProjectIcon project={p} />
                  <span className="flex-1 truncate font-semibold">{p.name}</span>
                </div>
                <p className="mt-3 text-xs text-ink-muted">{open ? `${open} ${plural(open, 'задача', 'задачи', 'задач')} в работе` : total ? 'Всё сделано' : 'Задач пока нет'}</p>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-black/[.06]">
                  <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: p.color }} />
                </div>
              </Link>
            ))}
          </div>
        </section>

        <div className="mt-6 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
          <section className="card">
            <header className="flex items-center justify-between border-b border-line px-4 py-3">
              <h3 className="text-sm font-bold">Ближайшие сроки</h3>
              <Link href="/tasks?sort=due" className="text-xs font-semibold text-ink-muted hover:text-navy">Все задачи →</Link>
            </header>
            {!tasksLoaded ? <div className="space-y-2 p-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-9" />)}</div>
              : deadlines.length === 0 ? <p className="p-6 text-center text-sm text-ink-faint">Открытых задач нет.</p>
              : (
                <ul className="divide-y divide-line">
                  {deadlines.map((t) => {
                    const overdue = isOverdue(t);
                    const p = t.project_id ? projectsById.get(t.project_id) : null;
                    return (
                      <li key={t.id}>
                        <button onClick={() => openTask(t.id)} className={cn('flex w-full flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 text-left hover:bg-paper', overdue && 'bg-burgundy-50/50')}>
                          {p ? <ProjectIcon project={p} size="sm" /> : <span className="h-5 w-5 rounded-md bg-navy-50" />}
                          <span className="min-w-0 flex-1 basis-40 truncate text-sm font-medium">{t.title}</span>
                          <AssigneeMark id={t.assignee_id} name={t.assignee_id ? membersById.get(t.assignee_id)?.name : undefined} />
                          <span className={cn('w-24 text-xs', overdue ? 'font-semibold text-burgundy' : 'text-ink-muted')}>{formatDue(t.due_date)}{overdue && ' · просрочено'}</span>
                          <StatusPill status={t.status} />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
          </section>

          <section className="card">
            <header className="border-b border-line px-4 py-3"><h3 className="text-sm font-bold">Команда</h3></header>
            <ul className="divide-y divide-line">
              {workload.map(({ m, active, done, overdue }) => (
                <li key={m.id}>
                  <Link href={`/tasks?assignee=${m.id}&status=open`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-paper">
                    <Avatar id={m.id} name={m.name} />
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">{m.name}</span>
                    <span className="flex gap-1.5 text-xs tabular-nums">
                      <span className="rounded-full bg-teal-50 px-2 py-0.5 text-teal-700" title="В работе">{active}</span>
                      <span className="rounded-full bg-navy-50 px-2 py-0.5 text-ink-muted" title="Готово">✓ {done}</span>
                      {overdue > 0 && <span className="rounded-full bg-burgundy-50 px-2 py-0.5 font-semibold text-burgundy" title="Просрочено">! {overdue}</span>}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <RecentActivity />
      </div>
    </>
  );
}

function RecentActivity() {
  const supabase = createClient();
  const { workspaceId, membersById, openTask } = useWorkspace();
  const [rows, setRows] = useState<Activity[] | null>(null);
  const load = useCallback(async () => {
    const { data } = await supabase.from('activity_logs')
      .select('id, actor_id, action, entity_type, entity_id, entity_title, project_id, changes, created_at')
      .eq('workspace_id', workspaceId).neq('action', 'member.signed_in').order('created_at', { ascending: false }).limit(12);
    setRows((data as Activity[]) ?? []);
  }, [supabase, workspaceId]);
  useEffect(() => {
    void load();
    const ch = supabase.channel(`activity:${workspaceId}:${Date.now()}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'activity_logs', filter: `workspace_id=eq.${workspaceId}` }, () => void load())
      .subscribe();
    return () => { void supabase.removeChannel(ch); };
  }, [supabase, workspaceId, load]);

  return (
    <section className="card mt-6">
      <header className="border-b border-line px-4 py-3"><h3 className="text-sm font-bold">Что происходит</h3></header>
      {rows === null ? <div className="space-y-2 p-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-6" />)}</div>
        : rows.length === 0 ? <p className="px-4 py-8 text-center text-sm text-ink-faint">Пока тихо. Здесь появятся действия команды.</p>
        : (
          <ul className="divide-y divide-line">
            {rows.map((a) => {
              const d = describeActivity(a, membersById);
              const clickable = a.entity_type === 'task';
              return (
                <li key={a.id}>
                  <button disabled={!clickable} onClick={() => clickable && openTask(a.entity_id)}
                    className="flex w-full items-start gap-3 px-4 py-2.5 text-left enabled:hover:bg-paper">
                    <Avatar size="sm" id={a.actor_id ?? undefined} name={a.actor_id ? membersById.get(a.actor_id)?.name ?? '?' : '·'} />
                    <span className="flex-1 text-sm"><span className="font-semibold">{d.who}</span> {d.text}</span>
                    <span className="shrink-0 text-xs text-ink-faint">{timeAgo(a.created_at)}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
    </section>
  );
}
