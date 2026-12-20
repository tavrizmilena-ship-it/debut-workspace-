import type { Activity, Member } from './types';
import { statusMeta, formatDue } from './task-meta';
import type { TaskStatus } from './types';

/** Human sentence for an activity row, e.g. "Kristina moved “Podcast script” from To Do to In Progress". */
export function describeActivity(a: Activity, membersById: Map<string, Member>): { who: string; text: string } {
  const who = (a.actor_id && membersById.get(a.actor_id)?.name.split(' ')[0]) || 'Someone';
  const t = a.entity_title ? `“${a.entity_title}”` : '';
  const c = a.changes as Record<string, string>;
  const name = (id?: string) => (id && membersById.get(id)?.name.split(' ')[0]) || 'someone';
  switch (a.action) {
    case 'task.created': return { who, text: `created a task ${t}` };
    case 'task.completed': return { who, text: `completed ${t}` };
    case 'task.status_changed':
      return { who, text: `moved ${t} from ${statusMeta(c.from as TaskStatus).label} to ${statusMeta(c.to as TaskStatus).label}` };
    case 'task.reassigned': return { who, text: `reassigned ${t} to ${name(c.to)}` };
    case 'task.deadline_changed': return { who, text: `moved the deadline of ${t} to ${formatDue(c.to)}` };
    case 'task.priority_changed': return { who, text: `set ${t} to ${c.to} priority` };
    case 'task.edited': return { who, text: `edited ${t}` };
    case 'task.archived': return { who, text: `archived ${t}` };
    case 'task.restored': return { who, text: `restored ${t}` };
    case 'comment.created': return { who, text: `commented on ${t}` };
    case 'checklist.completed': return { who, text: `completed the checklist on ${t}` };
    case 'project.created': return { who, text: `added a project ${t}` };
    case 'project.updated': case 'project.status_changed': return { who, text: `updated the project ${t}` };
    case 'event.created': return { who, text: `added an event ${t}` };
    case 'club_member.created': return { who, text: `added a club member` };
    case 'payment.registered': return { who, text: `registered a payment for a club member` };
    case 'lead.created': return { who, text: `added a lead` };
    case 'lead.status_changed': return { who, text: `moved a lead to ${String(c.to).replace('_', ' ')}` };
    case 'member.signed_in': return { who, text: `signed in on a new device` };
    default: return { who, text: a.action.replace(/[._]/g, ' ') };
  }
}
