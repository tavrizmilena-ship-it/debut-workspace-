import type { TaskPriority, TaskStatus, Task } from './types';

export const STATUSES: { id: TaskStatus; label: string; dot: string; pill: string; column: string }[] = [
  { id: 'todo',        label: 'К выполнению', dot: 'bg-ink-faint',    pill: 'bg-navy-50 text-ink-muted',     column: 'bg-navy-50/70' },
  { id: 'in_progress', label: 'В работе',     dot: 'bg-teal',         pill: 'bg-teal-50 text-teal-700',      column: 'bg-teal-50/80' },
  { id: 'review',      label: 'На проверке',  dot: 'bg-sun',          pill: 'bg-sun-50 text-[#8a6a10]',      column: 'bg-sun-50' },
  { id: 'done',        label: 'Готово',       dot: 'bg-navy',         pill: 'bg-navy text-white',            column: 'bg-[#E9EEF3]' },
  { id: 'on_hold',     label: 'На паузе',     dot: 'bg-burgundy/60',  pill: 'bg-burgundy-50 text-burgundy',  column: 'bg-burgundy-50/70' },
];
export const statusMeta = (s: TaskStatus) => STATUSES.find((x) => x.id === s)!;

export const PRIORITIES: { id: TaskPriority; label: string; rank: number; bars: number }[] = [
  { id: 'high',   label: 'Высокий', rank: 0, bars: 3 },
  { id: 'medium', label: 'Средний', rank: 1, bars: 2 },
  { id: 'low',    label: 'Низкий',  rank: 2, bars: 1 },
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
  if (iso === today) return 'Сегодня';
  if (iso === addDaysISO(1)) return 'Завтра';
  if (iso === addDaysISO(-1)) return 'Вчера';
  const d = new Date(iso + 'T00:00:00');
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }) }).replace('.', '');
}

export function plural(n: number, one: string, few: string, many: string) {
  const a = Math.abs(n) % 100, b = a % 10;
  if (a > 10 && a < 20) return many;
  if (b === 1) return one;
  if (b >= 2 && b <= 4) return few;
  return many;
}

export function timeAgo(iso: string) {
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'только что';
  if (s < 3600) { const m = Math.floor(s / 60); return `${m} мин назад`; }
  if (s < 86400) { const h = Math.floor(s / 3600); return `${h} ч назад`; }
  if (s < 86400 * 7) { const d = Math.floor(s / 86400); return `${d} ${plural(d, 'день', 'дня', 'дней')} назад`; }
  return new Date(iso).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' }).replace('.', '');
}

export function todayLong(d = new Date()) {
  const s = d.toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' });
  return s.charAt(0).toUpperCase() + s.slice(1); // «Четверг, 24 декабря»
}

/** Turns database / network errors into short Russian sentences. */
export function friendlyError(e: unknown): string {
  const msg = (e as { message?: string })?.message ?? String(e);
  if (/Failed to fetch|NetworkError|network/i.test(msg)) return 'Нет связи. Изменение не сохранилось — попробуйте ещё раз.';
  if (/Take the task first/i.test(msg)) return 'Сначала возьмите задачу себе, потом меняйте статус.';
  if (/assign tasks to other people/i.test(msg)) return 'Назначать задачи другим людям могут только админы.';
  if (/Only admins can change task details/i.test(msg)) return 'Детали задачи меняют админы. Вы можете поменять статус.';
  if (/Only admins can edit checklist/i.test(msg)) return 'Пункты чек-листа редактируют админы. Отмечать их можно.';
  if (/row-level security|permission denied/i.test(msg)) return 'У вас нет прав на это действие.';
  return msg || 'Что-то пошло не так.';
}
