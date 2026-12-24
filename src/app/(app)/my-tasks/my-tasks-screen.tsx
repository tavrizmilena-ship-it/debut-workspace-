'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ChevronDown } from 'lucide-react';
import { Topbar } from '@/components/topbar';
import { useWorkspace } from '@/components/workspace-provider';
import { EmptyState, PriorityMark, Skeleton, StatusSelect } from '@/components/ui/bits';
import { formatDue, isOverdue, priorityMeta, todayISO } from '@/lib/task-meta';
import { ProjectIcon } from '@/lib/project-icons';
import type { Task } from '@/lib/types';
import { cn } from '@/lib/utils';

type Sort = 'due' | 'priority';

export function MyTasksScreen() {
  const { tasks, tasksLoaded, me, collaborators } = useWorkspace();
  const [sort, setSort] = useState<Sort>('due');
  const [showDone, setShowDone] = useState(false);

  const groups = useMemo(() => {
    const today = todayISO();
    const mine = tasks.filter((t) => t.assignee_id === me.id || (collaborators.get(t.id) ?? []).includes(me.id));
    const cmp = (a: Task, b: Task) => sort === 'priority'
      ? priorityMeta(a.priority).rank - priorityMeta(b.priority).rank || a.due_date.localeCompare(b.due_date)
      : a.due_date.localeCompare(b.due_date) || priorityMeta(a.priority).rank - priorityMeta(b.priority).rank;
    const open = mine.filter((t) => t.status !== 'done');
    return {
      active: open.length,
      overdue: open.filter((t) => isOverdue(t, today)).sort(cmp),
      today: open.filter((t) => t.due_date === today).sort(cmp),
      upcoming: open.filter((t) => t.due_date > today).sort(cmp),
      done: mine.filter((t) => t.status === 'done').sort((a, b) => (b.completed_at ?? '').localeCompare(a.completed_at ?? '')),
    };
  }, [tasks, me.id, collaborators, sort]);

  return (
    <>
      <Topbar title="Мои задачи" />
      <div className="mx-auto max-w-4xl px-4 py-5 sm:px-8">
        <div className="mb-5 flex flex-wrap items-center gap-3">
          <p className="text-sm text-ink-muted">
            {tasksLoaded ? <>В работе: <span className="font-semibold text-ink">{groups.active}</span> · <span className={cn(groups.overdue.length && 'font-semibold text-burgundy')}>просрочено: {groups.overdue.length}</span> · на сегодня: {groups.today.length}</> : 'Загрузка…'}
          </p>
          <div className="ml-auto flex rounded-lg border border-line bg-white p-0.5 text-xs font-semibold">
            {(['due', 'priority'] as const).map((s) => (
              <button key={s} onClick={() => setSort(s)} className={cn('h-7 rounded-md px-2.5', sort === s ? 'bg-navy text-white' : 'text-ink-muted hover:text-ink')}>
                {s === 'due' ? 'По сроку' : 'По приоритету'}
              </button>
            ))}
          </div>
        </div>

        {!tasksLoaded ? (
          <div className="space-y-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-14" />)}</div>
        ) : groups.active === 0 && groups.done.length === 0 ? (
          <EmptyState title="У вас пока нет задач." hint="Новые задачи появятся здесь сами, обновлять страницу не нужно. А пока можно заглянуть в «Общие задачи»."
            action={<Link href="/pool" className="btn h-9 bg-sun px-3 text-navy">Общие задачи</Link>} />
        ) : (
          <div className="space-y-6">
            <Group title="Просрочено" tone="danger" tasks={groups.overdue} />
            <Group title="Сегодня" tasks={groups.today} />
            <Group title="Впереди" tasks={groups.upcoming} />
            {groups.active === 0 && <EmptyState title="Всё сделано, отличная работа!" hint="Открытых задач нет." />}
            {groups.done.length > 0 && (
              <section>
                <button onClick={() => setShowDone((v) => !v)} className="mb-2 flex items-center gap-1.5 px-1 text-xs font-bold uppercase tracking-wider text-ink-muted hover:text-ink">
                  <ChevronDown className={cn('h-3.5 w-3.5 transition', !showDone && '-rotate-90')} />Готово <span className="font-normal text-ink-faint">{groups.done.length}</span>
                </button>
                {showDone && <Rows tasks={groups.done.slice(0, 50)} />}
              </section>
            )}
          </div>
        )}
        <p className="mt-8 text-center text-xs text-ink-faint">Чем занята остальная команда — во <Link href="/tasks" className="font-semibold hover:text-navy">всех задачах</Link>.</p>
      </div>
    </>
  );
}

function Group({ title, tasks, tone }: { title: string; tasks: Task[]; tone?: 'danger' }) {
  if (!tasks.length) return null;
  return (
    <section>
      <h2 className={cn('mb-2 px-1 text-xs font-bold uppercase tracking-wider', tone === 'danger' ? 'text-burgundy' : 'text-ink-muted')}>
        {title} <span className="font-normal text-ink-faint">{tasks.length}</span>
      </h2>
      <Rows tasks={tasks} />
    </section>
  );
}

function Rows({ tasks }: { tasks: Task[] }) {
  const { openTask, updateTask, canChangeStatus, projectsById, recentlyChanged } = useWorkspace();
  return (
    <ul className="card divide-y divide-line">
      {tasks.map((t) => {
        const p = t.project_id ? projectsById.get(t.project_id) : null;
        const overdue = isOverdue(t);
        return (
          <li key={t.id} onClick={() => openTask(t.id)}
            className={cn('flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-3 hover:bg-paper', recentlyChanged.has(t.id) && 'just-changed')}>
            <div className="min-w-0 flex-1 basis-56">
              <p className={cn('truncate text-sm font-medium', t.status === 'done' && 'text-ink-muted line-through decoration-ink-faint')}>{t.title}</p>
              {p && <p className="mt-1 flex items-center gap-1.5 text-xs text-ink-muted"><ProjectIcon project={p} size="sm" />{p.name}</p>}
            </div>
            <PriorityMark priority={t.priority} />
            <span className={cn('w-20 text-xs', overdue ? 'font-semibold text-burgundy' : 'text-ink-muted')}>{formatDue(t.due_date)}</span>
            <StatusSelect size="sm" value={t.status} disabled={!canChangeStatus(t)} onChange={(s) => void updateTask(t.id, { status: s })} />
          </li>
        );
      })}
    </ul>
  );
}
