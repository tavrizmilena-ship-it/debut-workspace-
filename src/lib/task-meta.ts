import type { TaskPriority, TaskStatus, Task } from './types';

export const STATUSES: { id: TaskStatus; label: string; dot: string; pill: string }[] = [
  { id: 'todo',        label: 'To Do',       dot: 'bg-ink-faint', pill: 'bg-navy-50 text-ink-muted' },
  { id: 'in_progress', label: 'In Progress', dot: 'bg-teal',      pill: 'bg-teal-50 text-teal-700' },
  { id: 'review',      label: 'Review',      dot: 'bg-sun',       pill: 'bg-sun-50 text-[#8a6a10]' },
  { id: 'done',        label: 'Done',        dot: 'bg-navy',      pill: 'bg-navy text-white' },
  { id: 'on_hold',     label: 'On Hold',     dot: 'bg-burgundy/60', pill: 'bg-burgundy-50 text-burgundy' },
];
export const statusMeta = (s: TaskStatus) => STATUSES.find((x) => x.id === s)!;

export const PRIORITIES: { id: TaskPriority; label: string; rank: number; bars: number }[] = [
  { id: 'high',   label: 'High',   rank: 0, bars: 3 },
  { id: 'medium', label: 'Medium', rank: 1, bars: 2 },
  { id: 'low',    label: 'Low',    rank: 2, bars: 1 },
];
export const priorityMeta = (p: TaskPriority) => PRIORITIES.find((x) => x.id === p)!;

/** Local calendar date as YYYY-MM-DD (deadlines are dates, not instants). */
export function todayISO(d = new Date()) {
  const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, '0'), day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
export function addDaysISO(days: number, from = new Date()) {
  const d = new Date(from); d.setDate(d.getDate() + days); return todayISO(d);
}

export const isOverdue = (t: Pick<Task, 'status' | 'due_date' | 'archived_at'>, today = todayISO()) =>
  t.status !== 'done' && !t.archived_at && t.due_date < today;
export const isUpcoming = (t: Task, today = todayISO()) =>
  t.status !== 'done' && t.due_date >= today && t.due_date <= addDaysISO(7);

export function formatDue(iso: string, today = todayISO()) {
  if (iso === today) return 'Today';
  if (iso === addDaysISO(1)) return 'Tomorrow';
  if (iso === addDaysISO(-1)) return 'Yesterday';
  const d = new Date(iso + 'T00:00:00');
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }) });
}

export function timeAgo(iso: string) {
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)} d ago`;
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

export function friendlyError(e: unknown): string {
  const msg = (e as { message?: string })?.message ?? String(e);
  if (/Failed to fetch|NetworkError|network/i.test(msg)) return 'No connection. Your change was not saved — try again.';
  if (/row-level security|permission denied/i.test(msg)) return 'You don’t have permission to do that.';
  if (/Only admins/i.test(msg)) return msg.replace(/^.*?(Only admins)/, '$1');
  return msg || 'Something went wrong.';
}
