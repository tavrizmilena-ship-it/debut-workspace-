'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { STATUSES, priorityMeta, statusMeta } from '@/lib/task-meta';
import type { TaskPriority, TaskStatus } from '@/lib/types';

const AVATAR_TONES = ['bg-cream text-navy', 'bg-teal-50 text-teal-700', 'bg-navy-50 text-navy', 'bg-sun-50 text-[#7a5c0a]', 'bg-burgundy-50 text-burgundy'];
export function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join('') || '?';
}
export function Avatar({ name, id, size = 'md', className }: { name: string; id?: string; size?: 'sm' | 'md'; className?: string }) {
  const tone = AVATAR_TONES[[...(id ?? name)].reduce((a, c) => a + c.charCodeAt(0), 0) % AVATAR_TONES.length];
  return (
    <span title={name} className={cn('inline-grid shrink-0 place-items-center rounded-full font-bold', tone,
      size === 'sm' ? 'h-6 w-6 text-[10px]' : 'h-8 w-8 text-[11px]', className)}>
      {initials(name)}
    </span>
  );
}

export function StatusPill({ status, className }: { status: TaskStatus; className?: string }) {
  const m = statusMeta(status);
  return <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold', m.pill, className)}>{m.label}</span>;
}

export function PriorityMark({ priority, withLabel }: { priority: TaskPriority; withLabel?: boolean }) {
  const m = priorityMeta(priority);
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-ink-muted" title={`Приоритет: ${m.label.toLowerCase()}`}>
      <span className="flex items-end gap-[2px]" aria-hidden>
        {[1, 2, 3].map((i) => (
          <span key={i} className={cn('w-[3px] rounded-sm', i === 1 ? 'h-1.5' : i === 2 ? 'h-2.5' : 'h-3.5',
            i <= m.bars ? (priority === 'high' ? 'bg-burgundy' : 'bg-navy') : 'bg-line')} />
        ))}
      </span>
      {withLabel && m.label}
    </span>
  );
}

/** Lightweight dropdown used for inline status changes. */
export function StatusSelect({ value, onChange, disabled, size = 'md' }: {
  value: TaskStatus; onChange: (s: TaskStatus) => void; disabled?: boolean; size?: 'sm' | 'md';
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', close); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc); };
  }, [open]);
  const m = statusMeta(value);
  if (disabled) return <StatusPill status={value} />;
  return (
    <div ref={ref} className="relative" onClick={(e) => e.stopPropagation()}>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-haspopup="listbox" aria-expanded={open}
        className={cn('inline-flex items-center gap-1 whitespace-nowrap rounded-full font-semibold transition hover:ring-2 hover:ring-line',
          m.pill, size === 'sm' ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-1 text-xs')}>
        {m.label}<ChevronDown className="h-3 w-3 opacity-60" />
      </button>
      {open && (
        <ul role="listbox" className="absolute left-0 top-full z-30 mt-1 w-40 rounded-lg border border-line bg-white p-1 shadow-lg">
          {STATUSES.map((s) => (
            <li key={s.id}>
              <button type="button" role="option" aria-selected={s.id === value}
                onClick={() => { setOpen(false); if (s.id !== value) onChange(s.id); }}
                className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-paper">
                <span className={cn('h-2 w-2 rounded-full', s.dot)} />{s.label}
                {s.id === value && <Check className="ml-auto h-3.5 w-3.5 text-teal" />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function Modal({ open, onClose, title, children, wide }: {
  open: boolean; onClose: () => void; title: string; children: React.ReactNode; wide?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
      <div className="absolute inset-0 bg-ink/30 animate-[fade_.15s_ease-out]" onClick={onClose} />
      <div role="dialog" aria-modal="true" aria-label={title}
        className={cn('relative max-h-[92dvh] w-full overflow-y-auto rounded-t-2xl bg-white shadow-xl sm:rounded-2xl animate-[rise_.18s_ease-out]',
          wide ? 'sm:max-w-2xl' : 'sm:max-w-lg')}>
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-line bg-white px-5 py-3.5">
          <h2 className="text-base font-bold">{title}</h2>
          <button onClick={onClose} className="btn-ghost h-8 w-8 px-0" aria-label="Закрыть"><X className="h-4 w-4" /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function EmptyState({ title, hint, action }: { title: string; hint?: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-line bg-white/60 px-6 py-12 text-center">
      <p className="text-sm font-semibold">{title}</p>
      {hint && <p className="mt-1 text-sm text-ink-muted">{hint}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-md bg-line/60', className)} />;
}

/** Marks a task that sits in the shared pool (no one has taken it yet). */
export function FreeBadge({ className }: { className?: string }) {
  return <span className={cn('inline-flex items-center whitespace-nowrap rounded-full border border-dashed border-[#d9a514] bg-sun-50 px-2 py-0.5 text-[11px] font-bold text-[#8a6a10]', className)}>Свободна</span>;
}

/** Assignee avatar, or the "free" badge for pool tasks. */
export function AssigneeMark({ id, name, size = 'sm', className }: { id: string | null; name?: string; size?: 'sm' | 'md'; className?: string }) {
  return id ? <Avatar size={size} id={id} name={name ?? '?'} className={className} /> : <FreeBadge className={className} />;
}
