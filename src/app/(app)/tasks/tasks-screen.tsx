'use client';

import { useMemo } from 'react';
import { Columns3, List, Plus, Rows3, Search, X } from 'lucide-react';
import { Topbar } from '@/components/topbar';
import { useWorkspace } from '@/components/workspace-provider';
import { EmptyState, Skeleton } from '@/components/ui/bits';
import { KanbanView, ListView, TableView } from '@/components/tasks/task-views';
import { applyFilters, useSorted, useTaskFilters, type SortKey } from '@/components/tasks/use-task-filters';
import { PRIORITIES, STATUSES } from '@/lib/task-meta';
import { cn } from '@/lib/utils';

export function TasksScreen() {
  const { tasks, tasksLoaded, members, projects, categories, membersById, collaborators, isAdmin, openCreate } = useWorkspace();
  const { filters, active, set, reset, view, sort, dir, group } = useTaskFilters();
  const filtered = useMemo(() => applyFilters(tasks, filters, collaborators), [tasks, filters, collaborators]);
  const sorted = useSorted(filtered, sort, dir, membersById);

  const onSort = (k: SortKey) => set(sort === k ? { dir: dir === 'asc' ? 'desc' : 'asc' } : { sort: k, dir: 'asc' });
  const sel = 'input h-9 w-auto min-w-0 pr-8 text-sm';

  return (
    <>
      <Topbar title="Все задачи" />
      <div className="mx-auto max-w-7xl px-4 py-5 sm:px-8">
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <div className="relative min-w-[12rem] flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
            <input className="input h-9 pl-9" placeholder="Поиск по задачам" value={filters.q} onChange={(e) => set({ q: e.target.value })} aria-label="Поиск" />
          </div>
          <select className={sel} value={filters.assignee} onChange={(e) => set({ assignee: e.target.value })} aria-label="Исполнитель">
            <option value="">Все люди</option><option value="free">Свободные (общие)</option>{members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
          <select className={sel} value={filters.status} onChange={(e) => set({ status: e.target.value })} aria-label="Статус">
            <option value="">Любой статус</option><option value="open">Не готово</option>
            {STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
          <select className={sel} value={filters.priority} onChange={(e) => set({ priority: e.target.value })} aria-label="Приоритет">
            <option value="">Любой приоритет</option>{PRIORITIES.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
          </select>
          <select className={sel} value={filters.project} onChange={(e) => set({ project: e.target.value })} aria-label="Проект">
            <option value="">Все проекты</option><option value="none">Без проекта</option>
            {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <select className={sel} value={filters.due} onChange={(e) => set({ due: e.target.value as typeof filters.due })} aria-label="Срок">
            <option value="">Любой срок</option><option value="overdue">Просрочено</option><option value="today">Сегодня</option>
            <option value="week">Ближайшие 7 дней</option><option value="done">Готовые</option>
          </select>
          {categories.length > 0 && (
            <select className={sel} value={filters.category} onChange={(e) => set({ category: e.target.value })} aria-label="Категория">
              <option value="">Любая категория</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          )}
          {active && <button onClick={reset} className="btn-ghost h-9 px-2.5 text-xs"><X className="h-3.5 w-3.5" />Сбросить фильтры</button>}

          <div className="ml-auto flex items-center gap-2">
            {view === 'list' && (
              <select className={sel} value={group} onChange={(e) => set({ group: e.target.value })} aria-label="Группировать">
                <option value="status">По статусу</option><option value="project">По проекту</option><option value="assignee">По людям</option>
              </select>
            )}
            <div className="flex rounded-lg border border-line bg-white p-0.5" role="tablist" aria-label="Вид">
              {([['table', Rows3, 'Таблица'], ['kanban', Columns3, 'Доска'], ['list', List, 'Список']] as const).map(([v, Icon, label]) => (
                <button key={v} role="tab" aria-selected={view === v} onClick={() => set({ view: v === 'table' ? '' : v })} title={label}
                  className={cn('flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold transition', view === v ? 'bg-navy text-white' : 'text-ink-muted hover:text-ink')}>
                  <Icon className="h-3.5 w-3.5" /><span className="hidden sm:inline">{label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {!tasksLoaded ? (
          <div className="space-y-2">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-11" />)}</div>
        ) : tasks.length === 0 ? (
          <EmptyState title="Задач пока нет." hint={isAdmin ? 'Создайте первую задачу.' : 'Скоро здесь появятся задачи.'}
            action={isAdmin && <button className="btn-primary" onClick={() => openCreate()}><Plus className="h-4 w-4" />Новая задача</button>} />
        ) : sorted.length === 0 ? (
          <EmptyState title="Ничего не найдено." action={<button className="btn-secondary" onClick={reset}>Сбросить фильтры</button>} />
        ) : view === 'kanban' ? <KanbanView tasks={sorted} />
          : view === 'list' ? <ListView tasks={sorted} group={group} />
          : <TableView tasks={sorted} sort={sort} dir={dir} onSort={onSort} />}

        {tasksLoaded && sorted.length > 0 && (
          <p className="mt-3 text-xs text-ink-faint">Показано {sorted.length} из {tasks.length}{active && ' (с фильтрами)'}</p>
        )}
      </div>
    </>
  );
}
