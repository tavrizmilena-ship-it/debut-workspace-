'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { AlertCircle, ArrowRight, CalendarClock, CheckCircle2, CircleDot, ListTodo, Plus } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { Topbar } from '@/components/topbar';
import { useWorkspace } from '@/components/workspace-provider';
import { Avatar, EmptyState, Skeleton, StatusPill } from '@/components/ui/bits';
import { describeActivity } from '@/lib/activity-text';
import { formatDue, isOverdue, isUpcoming, timeAgo, todayISO } from '@/lib/task-meta';
import type { Activity } from '@/lib/types';
import { cn } from '@/lib/utils';

function greeting(h: number) {
  if (h < 5) return 'Good night';
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

export function OverviewScreen() {
  const { me, tasks, tasksLoaded, members, membersById, projectsById, isAdmin, openCreate, openTask } = useWorkspace();
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => setNow(new Date()), []); // client clock → correct local greeting

  const stats = useMemo(() => {
    const today = todayISO();
    return {
      total: tasks.length,
      progress: tasks.filter((t) => t.status === 'in_progress').length,
      done: tasks.filter((t) => t.status === 'done').length,
      overdue: tasks.filter((t) => isOverdue(t, today)).length,
      upcoming: tasks.filter((t) => isUpcoming(t, today)).length,
    };
  }, [tasks]);

  const workload = useMemo(() => {
    const today = todayISO();
    return members.map((m) => {
      const own = tasks.filter((t) => t.assignee_id === m.id);
      return { m, active: own.filter((t) => t.status !== 'done').length, done: own.filter((t) => t.status === 'done').length,
        overdue: own.filter((t) => isOverdue(t, today)).length };
    });
  }, [members, tasks]);

  const deadlines = useMemo(() =>
    tasks.filter((t) => t.status !== 'done').sort((a, b) => a.due_date.localeCompare(b.due_date)).slice(0, 8), [tasks]);

  const cards = [
    { label: 'Total tasks', value: stats.total, href: '/tasks', icon: ListTodo, tone: 'text-navy' },
    { label: 'In progress', value: stats.progress, href: '/tasks?status=in_progress', icon: CircleDot, tone: 'text-teal' },
    { label: 'Completed', value: stats.done, href: '/tasks?due=done', icon: CheckCircle2, tone: 'text-navy' },
    { label: 'Overdue', value: stats.overdue, href: '/tasks?due=overdue', icon: AlertCircle, tone: stats.overdue ? 'text-burgundy' : 'text-ink-faint' },
    { label: 'Next 7 days', value: stats.upcoming, href: '/tasks?due=week', icon: CalendarClock, tone: 'text-[#9a7413]' },
  ];

  return (
    <>
      <Topbar title="Overview" />
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-8">
        <div className="mb-6 flex flex-wrap items-end gap-4">
          <div>
            <h2 className="text-2xl font-bold tracking-tight">{now ? greeting(now.getHours()) : 'Hello'}, {me.name.split(' ')[0]}!</h2>
            <p className="mt-1 text-sm text-ink-muted">{now?.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
          </div>
          <div className="ml-auto flex gap-2">
            {isAdmin ? (
              <button onClick={() => openCreate()} className="btn-primary"><Plus className="h-4 w-4" />New task</button>
            ) : (
              <Link href="/my-tasks" className="btn-primary">My tasks<ArrowRight className="h-4 w-4" /></Link>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {cards.map((c) => (
            <Link key={c.label} href={c.href} className="card group p-4 transition hover:border-ink-faint/50">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-ink-muted">{c.label}</span>
                <c.icon className={cn('h-4 w-4', c.tone)} />
              </div>
              <p className="mt-2 text-2xl font-bold tabular-nums">{tasksLoaded ? c.value : <Skeleton className="h-7 w-10" />}</p>
            </Link>
          ))}
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
          <section className="card">
            <header className="flex items-center justify-between border-b border-line px-4 py-3">
              <h3 className="text-sm font-bold">Upcoming deadlines</h3>
              <Link href="/tasks?sort=due" className="text-xs font-semibold text-ink-muted hover:text-navy">All tasks →</Link>
            </header>
            {!tasksLoaded ? <div className="space-y-2 p-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-9" />)}</div>
              : deadlines.length === 0 ? <div className="p-4"><EmptyState title="No open tasks." hint={isAdmin ? 'Create a task to get started.' : undefined} /></div>
              : (
                <ul className="divide-y divide-line">
                  {deadlines.map((t) => {
                    const overdue = isOverdue(t);
                    const p = t.project_id ? projectsById.get(t.project_id) : null;
                    return (
                      <li key={t.id}>
                        <button onClick={() => openTask(t.id)} className={cn('flex w-full flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 text-left hover:bg-paper', overdue && 'bg-burgundy-50/40')}>
                          <span className="min-w-0 flex-1 basis-40">
                            <span className="block truncate text-sm font-medium">{t.title}</span>
                            <span className="text-xs text-ink-muted">{p?.name ?? 'No project'}</span>
                          </span>
                          <Avatar size="sm" id={t.assignee_id} name={membersById.get(t.assignee_id)?.name ?? '?'} />
                          <span className={cn('w-24 text-xs', overdue ? 'font-semibold text-burgundy' : 'text-ink-muted')}>{formatDue(t.due_date)}{overdue && ' · late'}</span>
                          <StatusPill status={t.status} />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
          </section>

          <section className="card">
            <header className="border-b border-line px-4 py-3"><h3 className="text-sm font-bold">Team</h3></header>
            <ul className="divide-y divide-line">
              {workload.map(({ m, active, done, overdue }) => (
                <li key={m.id}>
                  <Link href={`/tasks?assignee=${m.id}&status=open`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-paper">
                    <Avatar id={m.id} name={m.name} />
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">{m.name}</span>
                    <span className="flex gap-3 text-xs tabular-nums text-ink-muted">
                      <span title="Active">{active} active</span>
                      <span title="Completed" className="hidden sm:inline">{done} done</span>
                      <span title="Overdue" className={cn(overdue ? 'font-semibold text-burgundy' : 'text-ink-faint')}>{overdue} late</span>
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
      <header className="border-b border-line px-4 py-3"><h3 className="text-sm font-bold">Recent activity</h3></header>
      {rows === null ? <div className="space-y-2 p-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-6" />)}</div>
        : rows.length === 0 ? <p className="px-4 py-8 text-center text-sm text-ink-faint">Nothing has happened yet. Activity shows up here as the team works.</p>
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
