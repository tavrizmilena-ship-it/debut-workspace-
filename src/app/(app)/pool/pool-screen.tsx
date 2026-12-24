'use client';

import { useMemo, useState } from 'react';
import { Hand, Plus } from 'lucide-react';
import { Topbar } from '@/components/topbar';
import { useWorkspace } from '@/components/workspace-provider';
import { EmptyState, PriorityMark, Skeleton } from '@/components/ui/bits';
import { ProjectIcon, tint } from '@/lib/project-icons';
import { formatDue, isOverdue, priorityMeta } from '@/lib/task-meta';
import { cn } from '@/lib/utils';

/** "Общие задачи": tasks nobody holds yet. Anyone can take one. */
export function PoolScreen() {
  const { tasks, tasksLoaded, projects, projectsById, isAdmin, openCreate, openTask, claimTask, recentlyChanged } = useWorkspace();
  const [project, setProject] = useState<string>('');
  const pool = useMemo(() => tasks
    .filter((t) => !t.assignee_id && t.status !== 'done' && (!project || t.project_id === project))
    .sort((a, b) => a.due_date.localeCompare(b.due_date) || priorityMeta(a.priority).rank - priorityMeta(b.priority).rank),
  [tasks, project]);
  const withPool = new Set(tasks.filter((t) => !t.assignee_id && t.status !== 'done').map((t) => t.project_id));

  return (
    <>
      <Topbar title="Общие задачи" />
      <div className="border-b border-[#efd98a] bg-sun-50">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-4 px-4 py-5 sm:px-8">
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-sun text-navy"><Hand className="h-6 w-6" /></span>
          <div className="min-w-0 flex-1">
            <h2 className="text-xl font-bold">Берите, что откликается</h2>
            <p className="text-sm text-ink-muted">Здесь задачи без исполнителя. Нажмите «Взять себе», и задача перейдёт в «Мои задачи», а админы увидят, кто её взял.</p>
          </div>
          {isAdmin && <button onClick={() => openCreate({ assignee_id: null, project_id: project || null })} className="btn-primary"><Plus className="h-4 w-4" />Добавить в общие</button>}
        </div>
      </div>
      <div className="mx-auto max-w-7xl px-4 py-5 sm:px-8">
        <div className="mb-4 flex flex-wrap gap-1.5">
          <button onClick={() => setProject('')} className={cn('rounded-full border px-3 py-1 text-xs font-semibold', !project ? 'border-navy bg-navy text-white' : 'border-line bg-white text-ink-muted')}>Все проекты</button>
          {projects.filter((p) => withPool.has(p.id)).map((p) => (
            <button key={p.id} onClick={() => setProject(p.id)}
              className={cn('flex items-center gap-1.5 rounded-full border py-1 pl-1 pr-3 text-xs font-semibold', project === p.id ? 'text-white' : 'border-line bg-white text-ink')}
              style={project === p.id ? { background: p.color, borderColor: p.color } : undefined}>
              <ProjectIcon project={p} size="sm" />{p.name}
            </button>
          ))}
        </div>

        {!tasksLoaded ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-36" />)}</div>
        ) : pool.length === 0 ? (
          <EmptyState title="Свободных задач нет" hint={isAdmin ? 'Добавьте задачу в общие, и вся команда её увидит.' : 'Когда появятся, вам придёт уведомление.'} />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {pool.map((t) => {
              const p = t.project_id ? projectsById.get(t.project_id) : null;
              const overdue = isOverdue(t);
              return (
                <article key={t.id} className={cn('flex flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-card transition hover:shadow-md', recentlyChanged.has(t.id) && 'just-changed')}>
                  <div className="h-1.5" style={{ background: p?.color ?? '#E7E3DC' }} />
                  <div className="flex flex-1 flex-col p-4">
                    {p && (
                      <span className="mb-2 inline-flex items-center gap-1.5 self-start rounded-full py-0.5 pl-0.5 pr-2.5 text-xs font-semibold" style={{ background: tint(p.color, 0.12) }}>
                        <ProjectIcon project={p} size="sm" />{p.name}
                      </span>
                    )}
                    <button onClick={() => openTask(t.id)} className="text-left font-semibold leading-snug hover:text-teal">{t.title}</button>
                    {t.description && <p className="mt-1 line-clamp-2 text-sm text-ink-muted">{t.description}</p>}
                    <div className="mt-auto flex items-center gap-3 pt-4">
                      <span className={cn('text-xs', overdue ? 'font-semibold text-burgundy' : 'text-ink-muted')}>до {formatDue(t.due_date).toLowerCase()}</span>
                      <PriorityMark priority={t.priority} withLabel />
                      <button onClick={() => void claimTask(t.id)} className="btn ml-auto h-9 bg-sun px-3.5 text-navy hover:brightness-95">Взять себе</button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}
