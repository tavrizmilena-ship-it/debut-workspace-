'use client';

import { useMemo, useState } from 'react';
import { DndContext, PointerSensor, TouchSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { ArrowDown, ArrowUp, Calendar, Lock } from 'lucide-react';
import { useWorkspace } from '@/components/workspace-provider';
import { AssigneeMark, PriorityMark, StatusSelect } from '@/components/ui/bits';
import { ProjectIcon, tint } from '@/lib/project-icons';
import { STATUSES, formatDue, isOverdue, statusMeta } from '@/lib/task-meta';
import type { Task, TaskStatus } from '@/lib/types';
import { cn } from '@/lib/utils';
import type { SortKey } from './use-task-filters';

// A click fires right after a drop; ignore it so dropping a card doesn't also open it.
let lastDragEnd = 0;

function DueLabel({ t }: { t: Task }) {
  const overdue = isOverdue(t);
  return (
    <span className={cn('inline-flex items-center gap-1 whitespace-nowrap text-xs', overdue ? 'font-semibold text-burgundy' : t.status === 'done' ? 'text-ink-faint' : 'text-ink-muted')}>
      <Calendar className="h-3 w-3" />{formatDue(t.due_date)}{overdue && ' · просрочено'}
    </span>
  );
}

function ProjectTag({ id }: { id: string | null }) {
  const { projectsById } = useWorkspace();
  const p = id ? projectsById.get(id) : null;
  if (!p) return <span className="text-xs text-ink-faint">—</span>;
  return (
    <span className="inline-flex max-w-[12rem] items-center gap-1.5 rounded-full py-0.5 pl-0.5 pr-2 text-xs font-medium text-ink" style={{ background: tint(p.color, 0.12) }}>
      <ProjectIcon project={p} size="sm" /><span className="truncate">{p.name}</span>
    </span>
  );
}

// ───────────────────────────── Table ─────────────────────────────
export function TableView({ tasks, sort, dir, onSort }: {
  tasks: Task[]; sort: SortKey; dir: 'asc' | 'desc'; onSort: (k: SortKey) => void;
}) {
  const { membersById, openTask, updateTask, canChangeStatus, recentlyChanged } = useWorkspace();
  const H = ({ k, children, className }: { k?: SortKey; children: React.ReactNode; className?: string }) => (
    <th className={cn('px-3 py-2.5 text-left text-xs font-semibold text-ink-muted', className)}>
      {k ? (
        <button onClick={() => onSort(k)} className={cn('inline-flex items-center gap-1 hover:text-ink', sort === k && 'text-ink')}>
          {children}{sort === k && (dir === 'asc' ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}
        </button>
      ) : children}
    </th>
  );
  return (
    <>
      {/* Desktop / tablet: table */}
      <div className="card hidden overflow-x-auto md:block">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="border-b border-line bg-paper/60">
            <tr><H>Задача</H><H>Проект</H><H k="assignee">Исполнитель</H><H k="status">Статус</H><H k="priority">Приоритет</H><H k="due">Срок</H><H k="created" className="hidden lg:table-cell">Автор</H></tr>
          </thead>
          <tbody className="divide-y divide-line">
            {tasks.map((t) => (
              <tr key={t.id} onClick={() => openTask(t.id)} className={cn('cursor-pointer transition hover:bg-paper', recentlyChanged.has(t.id) && 'just-changed')}>
                <td className="max-w-[22rem] px-3 py-2.5"><span className={cn('line-clamp-1 font-medium', t.status === 'done' && 'text-ink-muted line-through decoration-ink-faint')}>{t.title}</span></td>
                <td className="px-3 py-2.5"><ProjectTag id={t.project_id} /></td>
                <td className="px-3 py-2.5"><span className="flex items-center gap-2 whitespace-nowrap"><AssigneeMark id={t.assignee_id} name={t.assignee_id ? membersById.get(t.assignee_id)?.name : undefined} />{t.assignee_id && <span className="text-xs">{membersById.get(t.assignee_id)?.name.split(' ')[0]}</span>}</span></td>
                <td className="px-3 py-2.5"><StatusSelect size="sm" value={t.status} disabled={!canChangeStatus(t)} onChange={(s) => void updateTask(t.id, { status: s })} /></td>
                <td className="px-3 py-2.5"><PriorityMark priority={t.priority} withLabel /></td>
                <td className="px-3 py-2.5"><DueLabel t={t} /></td>
                <td className="hidden px-3 py-2.5 text-xs text-ink-muted lg:table-cell">{membersById.get(t.created_by)?.name.split(' ')[0]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {/* Phone: cards */}
      <ul className="space-y-2 md:hidden">{tasks.map((t) => <li key={t.id}><TaskCard t={t} /></li>)}</ul>
    </>
  );
}

export function TaskCard({ t, dragHandle }: { t: Task; dragHandle?: React.ReactNode }) {
  const { membersById, openTask, updateTask, canChangeStatus, recentlyChanged } = useWorkspace();
  return (
    <div onClick={() => { if (Date.now() - lastDragEnd > 300) openTask(t.id); }} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && openTask(t.id)}
      className={cn('card cursor-pointer p-3 transition hover:border-ink-faint/50', recentlyChanged.has(t.id) && 'just-changed')}>
      <div className="flex items-start gap-2">
        <p className={cn('flex-1 text-sm font-medium leading-snug', t.status === 'done' && 'text-ink-muted line-through decoration-ink-faint')}>{t.title}</p>
        {dragHandle}
      </div>
      <div className="mt-2"><ProjectTag id={t.project_id} /></div>
      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        <StatusSelect size="sm" value={t.status} disabled={!canChangeStatus(t)} onChange={(s) => void updateTask(t.id, { status: s })} />
        <PriorityMark priority={t.priority} />
        <DueLabel t={t} />
        <AssigneeMark className="ml-auto" id={t.assignee_id} name={t.assignee_id ? membersById.get(t.assignee_id)?.name : undefined} />
      </div>
    </div>
  );
}

// ───────────────────────────── Kanban ─────────────────────────────
export function KanbanView({ tasks }: { tasks: Task[] }) {
  const { updateTask, canChangeStatus } = useWorkspace();
  const [dragging, setDragging] = useState<string | null>(null);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 6 } }),
  );
  const byStatus = useMemo(() => {
    const m = new Map<TaskStatus, Task[]>(STATUSES.map((s) => [s.id, []]));
    for (const t of tasks) m.get(t.status)!.push(t);
    return m;
  }, [tasks]);

  function onDragEnd(e: DragEndEvent) {
    setDragging(null);
    lastDragEnd = Date.now();
    const to = e.over?.id as TaskStatus | undefined;
    const t = tasks.find((x) => x.id === e.active.id);
    if (!t || !to || to === t.status || !canChangeStatus(t)) return;
    void updateTask(t.id, { status: to }); // optimistic, rolled back if the save fails
  }

  return (
    <DndContext sensors={sensors} onDragStart={(e) => setDragging(String(e.active.id))} onDragCancel={() => setDragging(null)} onDragEnd={onDragEnd}>
      <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-4 sm:-mx-8 sm:px-8">
        {STATUSES.map((s) => (
          <Column key={s.id} status={s.id} tasks={byStatus.get(s.id)!} dragging={dragging} />
        ))}
      </div>
    </DndContext>
  );
}

function Column({ status, tasks, dragging }: { status: TaskStatus; tasks: Task[]; dragging: string | null }) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  const m = statusMeta(status);
  return (
    <section ref={setNodeRef} aria-label={m.label}
      className={cn('flex w-[17rem] shrink-0 snap-start flex-col rounded-xl border border-transparent p-2 transition', m.column,
        isOver && dragging && 'border-teal ring-2 ring-teal/30')}>
      <header className="flex items-center gap-2 px-1.5 py-1.5">
        <span className={cn('h-2 w-2 rounded-full', m.dot)} />
        <h3 className="text-xs font-bold uppercase tracking-wider text-ink-muted">{m.label}</h3>
        <span className="text-xs text-ink-faint">{tasks.length}</span>
      </header>
      <ul className="flex min-h-[6rem] flex-1 flex-col gap-2">
        {tasks.map((t) => <DraggableCard key={t.id} t={t} />)}
        {tasks.length === 0 && <li className="rounded-lg border border-dashed border-ink-faint/30 py-6 text-center text-xs text-ink-faint">Перетащите сюда</li>}
      </ul>
    </section>
  );
}

function DraggableCard({ t }: { t: Task }) {
  const { canChangeStatus } = useWorkspace();
  const allowed = canChangeStatus(t);
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: t.id, disabled: !allowed });
  return (
    <li ref={setNodeRef} {...(allowed ? { ...attributes, ...listeners } : {})}
      style={transform ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` } : undefined}
      className={cn('touch-manipulation', isDragging && 'relative z-30 rotate-1 opacity-90 shadow-xl', allowed ? 'cursor-grab active:cursor-grabbing' : '')}>
      <TaskCard t={t} dragHandle={!allowed ? <Lock className="h-3 w-3 shrink-0 text-ink-faint" aria-label="Двигать может только исполнитель" /> : undefined} />
    </li>
  );
}

// ───────────────────────────── List (grouped) ─────────────────────────────
export function ListView({ tasks, group }: { tasks: Task[]; group: 'status' | 'project' | 'assignee' }) {
  const { membersById, projectsById, openTask, updateTask, canChangeStatus, recentlyChanged } = useWorkspace();
  const groups = useMemo(() => {
    const m = new Map<string, { label: string; color?: string; items: Task[] }>();
    const keyOf = (t: Task) => group === 'status' ? t.status : group === 'project' ? (t.project_id ?? 'none') : (t.assignee_id ?? 'free');
    const labelOf = (k: string) => group === 'status' ? statusMeta(k as TaskStatus).label
      : group === 'project' ? (projectsById.get(k)?.name ?? 'Без проекта') : k === 'free' ? 'Свободные (общие)' : (membersById.get(k)?.name ?? 'Неизвестно');
    for (const t of tasks) {
      const k = keyOf(t);
      if (!m.has(k)) m.set(k, { label: labelOf(k), color: group === 'project' ? projectsById.get(k)?.color : undefined, items: [] });
      m.get(k)!.items.push(t);
    }
    const arr = [...m.entries()];
    if (group === 'status') arr.sort((a, b) => STATUSES.findIndex((s) => s.id === a[0]) - STATUSES.findIndex((s) => s.id === b[0]));
    else arr.sort((a, b) => a[1].label.localeCompare(b[1].label));
    return arr;
  }, [tasks, group, membersById, projectsById]);

  return (
    <div className="space-y-5">
      {groups.map(([k, g]) => (
        <section key={k}>
          <h3 className="mb-1.5 flex items-center gap-2 px-1 text-xs font-bold uppercase tracking-wider text-ink-muted">
            {g.color && <span className="h-2 w-2 rounded-full" style={{ background: g.color }} />}{g.label}<span className="font-normal text-ink-faint">{g.items.length}</span>
          </h3>
          <ul className="card divide-y divide-line">
            {g.items.map((t) => (
              <li key={t.id} onClick={() => openTask(t.id)}
                className={cn('flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-2.5 hover:bg-paper', recentlyChanged.has(t.id) && 'just-changed')}>
                <span className={cn('min-w-0 flex-1 basis-48 truncate text-sm font-medium', t.status === 'done' && 'text-ink-muted line-through decoration-ink-faint')}>{t.title}</span>
                {group !== 'status' && <StatusSelect size="sm" value={t.status} disabled={!canChangeStatus(t)} onChange={(s) => void updateTask(t.id, { status: s })} />}
                <PriorityMark priority={t.priority} />
                <DueLabel t={t} />
                {group !== 'assignee' && <AssigneeMark id={t.assignee_id} name={t.assignee_id ? membersById.get(t.assignee_id)?.name : undefined} />}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
