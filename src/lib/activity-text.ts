import type { Activity, Member, TaskStatus } from './types';
import { statusMeta, formatDue } from './task-meta';

/** One line for the activity feed. Phrased so it reads naturally whoever did it (no grammatical gender). */
export function describeActivity(a: Activity, membersById: Map<string, Member>): { who: string; text: string } {
  const who = (a.actor_id && membersById.get(a.actor_id)?.name.split(' ')[0]) || 'Кто-то';
  const t = a.entity_title ? `«${a.entity_title}»` : 'задача';
  const c = a.changes as Record<string, string>;
  const name = (id?: string) => (id && membersById.get(id)?.name.split(' ')[0]) || 'другому человеку';
  const prio: Record<string, string> = { high: 'высокий', medium: 'средний', low: 'низкий' };
  switch (a.action) {
    case 'task.created': return { who, text: `· новая задача ${t}` };
    case 'task.completed': return { who, text: `· готово: ${t}` };
    case 'task.status_changed':
      return { who, text: `· ${t}: ${statusMeta(c.from as TaskStatus).label} → ${statusMeta(c.to as TaskStatus).label}` };
    case 'task.claimed': return { who, text: `· берёт общую задачу ${t}` };
    case 'task.released': return { who, text: `· возвращает в общие ${t}` };
    case 'task.reassigned': return { who, text: `· ${t} теперь у ${name(c.to)}` };
    case 'task.deadline_changed': return { who, text: `· новый срок ${t}: ${formatDue(c.to)}` };
    case 'task.priority_changed': return { who, text: `· приоритет ${t}: ${prio[c.to] ?? c.to}` };
    case 'task.edited': return { who, text: `· правки в ${t}` };
    case 'task.archived': return { who, text: `· в архив: ${t}` };
    case 'task.restored': return { who, text: `· из архива: ${t}` };
    case 'comment.created': return { who, text: `· комментарий к ${t}` };
    case 'checklist.completed': return { who, text: `· чек-лист закрыт в ${t}` };
    case 'project.created': return { who, text: `· новый проект ${t}` };
    case 'project.updated': case 'project.status_changed': return { who, text: `· обновлён проект ${t}` };
    case 'event.created': return { who, text: `· новое событие ${t}` };
    case 'club_member.created': return { who, text: '· новый участник клуба' };
    case 'payment.registered': return { who, text: '· отмечена оплата участника клуба' };
    case 'lead.created': return { who, text: '· новый лид' };
    case 'lead.status_changed': return { who, text: '· лид перешёл на новый этап' };
    case 'member.signed_in': return { who, text: '· вход с нового устройства' };
    default: return { who, text: `· ${a.action}` };
  }
}
