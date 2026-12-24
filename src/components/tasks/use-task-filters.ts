'use client';

import { useMemo } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { addDaysISO, isOverdue, priorityMeta, todayISO } from '@/lib/task-meta';
import type { Member, Task } from '@/lib/types';

export type DueFilter = '' | 'overdue' | 'today' | 'week' | 'upcoming' | 'done';
export type Filters = {
  q: string; assignee: string; status: string; priority: string; project: string; category: string; due: DueFilter;
};
export type SortKey = 'due' | 'status' | 'priority' | 'assignee' | 'created';
const KEYS: (keyof Filters)[] = ['q', 'assignee', 'status', 'priority', 'project', 'category', 'due'];
const STATUS_ORDER = ['todo', 'in_progress', 'review', 'on_hold', 'done'];

/** Filters live in the URL so dashboard cards can link to a filtered view and links can be shared. */
export function useTaskFilters() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const filters = Object.fromEntries(KEYS.map((k) => [k, params.get(k) ?? ''])) as Filters;
  const active = KEYS.some((k) => filters[k]);

  function set(patch: Partial<Filters & { view: string; sort: string; dir: string; group: string }>) {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(patch)) { if (v) next.set(k, v); else next.delete(k); }
    router.replace(`${pathname}?${next.toString()}`, { scroll: false });
  }
  function reset() {
    const next = new URLSearchParams(params.toString());
    KEYS.forEach((k) => next.delete(k));
    router.replace(`${pathname}?${next.toString()}`, { scroll: false });
  }
  return {
    filters, active, set, reset,
    view: (params.get('view') ?? 'table') as 'table' | 'kanban' | 'list',
    sort: (params.get('sort') ?? 'due') as SortKey,
    dir: (params.get('dir') ?? 'asc') as 'asc' | 'desc',
    group: (params.get('group') ?? 'status') as 'status' | 'project' | 'assignee',
  };
}

export function applyFilters(tasks: Task[], f: Filters, collaborators?: Map<string, string[]>) {
  const today = todayISO(), week = addDaysISO(7);
  const q = f.q.trim().toLowerCase();
  return tasks.filter((t) => {
    if (q && !t.title.toLowerCase().includes(q)) return false;
    if (f.assignee === 'free' ? t.assignee_id : f.assignee && t.assignee_id !== f.assignee && !(collaborators?.get(t.id) ?? []).includes(f.assignee)) return false;
    if (f.status === 'open' ? t.status === 'done' : f.status && t.status !== f.status) return false;
    if (f.priority && t.priority !== f.priority) return false;
    if (f.project && (f.project === 'none' ? t.project_id : t.project_id !== f.project)) return false;
    if (f.category && t.category_id !== f.category) return false;
    switch (f.due) {
      case 'overdue': return isOverdue(t, today);
      case 'today': return t.due_date === today && t.status !== 'done';
      case 'week': return t.status !== 'done' && t.due_date >= today && t.due_date <= week;
      case 'upcoming': return t.status !== 'done' && t.due_date >= today && t.due_date <= week;
      case 'done': return t.status === 'done';
      default: return true;
    }
  });
}

export function useSorted(tasks: Task[], sort: SortKey, dir: 'asc' | 'desc', membersById: Map<string, Member>) {
  return useMemo(() => {
    const k = (t: Task): string | number => {
      switch (sort) {
        case 'status': return STATUS_ORDER.indexOf(t.status);
        case 'priority': return priorityMeta(t.priority).rank;
        case 'assignee': return t.assignee_id ? membersById.get(t.assignee_id)?.name.toLowerCase() ?? '' : '\uffff';
        case 'created': return t.created_at;
        default: return t.due_date;
      }
    };
    const s = [...tasks].sort((a, b) => {
      const x = k(a), y = k(b);
      const c = x < y ? -1 : x > y ? 1 : a.due_date.localeCompare(b.due_date) || priorityMeta(a.priority).rank - priorityMeta(b.priority).rank;
      return dir === 'asc' ? c : -c;
    });
    return s;
  }, [tasks, sort, dir, membersById]);
}
