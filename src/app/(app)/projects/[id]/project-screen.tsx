'use client';

import { useMemo, useState } from 'react';
import { Columns3, Hand, Plus, Rows3 } from 'lucide-react';
import { Topbar } from '@/components/topbar';
import { useWorkspace } from '@/components/workspace-provider';
import { EmptyState, Skeleton } from '@/components/ui/bits';
import { KanbanView, TableView } from '@/components/tasks/task-views';
import { useSorted, type SortKey } from '@/components/tasks/use-task-filters';
import { ProjectIcon, tint } from '@/lib/project-icons';
import { formatDue, isOverdue, plural } from '@/lib/task-meta';
import { cn } from '@/lib/utils';

export function ProjectScreen({ id }: { id: string }) {
  const { projectsById, tasks, tasksLoaded, membersById, isAdmin, openCreate } = useWorkspace();
  const project = projectsById.get(id);
  const [view, setView] = useState<'kanban' | 'table'>('kanban');
  const [onlyFree, setOnlyFree] = useState(false);
  const [sort, setSort] = useState<SortKey>('due');
  const [dir, setDir] = useState<'asc' | 'desc'>('asc');

  const own = useMemo(() => tasks.filter((t) => t.project_id === id), [tasks, id]);
  const shown = useMemo(() => own.filter((t) => !onlyFree || !t.assignee_id), [own, onlyFree]);
  const sorted = useSorted(shown, sort, dir, membersById);
  const s = useMemo(() => {
    const done = own.filter((t) => t.status === 'done').length;
    const open = own.filter((t) => t.status !== 'done');
    return {
      done, open: open.length, free: open.filter((t) => !t.assignee_id).length,
      overdue: open.filter((t) => isOverdue(t)).length,
      next: open.sort((a, b) => a.due_date.localeCompare(b.due_date))[0],
      pct: own.length ? Math.round((done / own.length) * 100) : 0,
    };
  }, [own]);

  if (!project) return <><Topbar title="Проект" /><div className="p-8"><EmptyState title="Такого проекта нет" hint="Возможно, он в архиве." /></div></>;

  return (
    <>
      <Topbar title={project.name} />
      <div style={{ background: `linear-gradient(180deg, ${tint(project.color, 0.16)}, ${tint(project.color, 0.04)})` }} className="border-b border-line">
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-8">
          <div className="flex flex-wrap items-center gap-4">
            <ProjectIcon project={project} size="lg" />
            <div className="min-w-0 flex-1">
              <h2 className="text-2xl font-bold tracking-tight">{project.name}</h2>
              {project.description && <p className="text-sm text-ink-muted">{project.description}</p>}
            </div>
            {isAdmin && (
              <div className="flex flex-wrap gap-2">
                <button onClick={() => openCreate({ project_id: id, assignee_id: null })} className="btn h-9 bg-sun px-3 text-navy hover:brightness-95"><Hand className="h-4 w-4" />В общие</button>
                <button onClick={() => openCreate({ project_id: id })} className="btn h-9 px-3 text-white hover:brightness-110" style={{ background: project.color }}><Plus className="h-4 w-4" />Задача</button>
              </div>
            )}
          </div>
          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              [s.open, plural(s.open, 'задача в работе', 'задачи в работе', 'задач в работе')],
              [s.done, 'готово'],
              [s.free, plural(s.free, 'свободная', 'свободные', 'свободных')],
              [s.next ? formatDue(s.next.due_date) : '—', 'ближайший срок'],
            ].map(([v, l], i) => (
              <div key={i} className="rounded-xl bg-white/80 px-4 py-3 ring-1 ring-black/[.04]">
                <p className="text-xl font-bold tabular-nums">{tasksLoaded ? v : '…'}</p>
                <p className="text-xs text-ink-muted">{l}</p>
              </div>
            ))}
          </div>
          <div className="mt-4 flex items-center gap-3">
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/70">
              <div className="h-full rounded-full transition-all" style={{ width: `${s.pct}%`, background: project.color }} />
            </div>
            <span className="text-sm font-semibold tabular-nums">{s.pct}%</span>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-4 py-5 sm:px-8">
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 text-sm text-ink-muted">
            <input type="checkbox" className="accent-[#d9a514]" checked={onlyFree} onChange={(e) => setOnlyFree(e.target.checked)} />Только свободные
          </label>
          {s.overdue > 0 && <span className="rounded-full bg-burgundy-50 px-2.5 py-1 text-xs font-semibold text-burgundy">Просрочено: {s.overdue}</span>}
          <div className="ml-auto flex rounded-lg border border-line bg-white p-0.5" role="tablist" aria-label="Вид">
            {([['kanban', Columns3, 'Доска'], ['table', Rows3, 'Таблица']] as const).map(([v, Icon, label]) => (
              <button key={v} role="tab" aria-selected={view === v} onClick={() => setView(v)}
                className={cn('flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold', view === v ? 'bg-navy text-white' : 'text-ink-muted hover:text-ink')}>
                <Icon className="h-3.5 w-3.5" />{label}
              </button>
            ))}
          </div>
        </div>
        {!tasksLoaded ? <div className="space-y-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-11" />)}</div>
          : own.length === 0 ? (
            <EmptyState title="В проекте пока нет задач" hint={isAdmin ? 'Добавьте первую: человеку или в общие.' : 'Задачи появятся здесь, как только их добавят.'}
              action={isAdmin && <button className="btn-primary" onClick={() => openCreate({ project_id: id })}><Plus className="h-4 w-4" />Задача</button>} />
          ) : view === 'kanban' ? <KanbanView tasks={sorted} />
          : <TableView tasks={sorted} sort={sort} dir={dir} onSort={(k) => { if (k === sort) setDir(dir === 'asc' ? 'desc' : 'asc'); else { setSort(k); setDir('asc'); } }} />}
      </div>
    </>
  );
}
