'use client';
/**
 * PREVIEW ONLY — an in-memory stand-in for the Supabase client.
 * It mimics the parts the app uses: queries, writes, the database triggers (versions, activity log,
 * notifications) and Realtime events, so the real screens run without a backend.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { seed } from '@/demo/seed';

type Row = Record<string, any>;
type Listener = { table: string; event: string; filter?: string; cb: (p: any) => void };

const db: Record<string, Row[]> = seed();
let listeners: Listener[] = [];
let actor = { id: '', isAdmin: false };

export function setDemoActor(id: string, isAdmin: boolean) { actor = { id, isAdmin }; }
export function getDemoActor() { return actor; }
export const demoDb = db;

const now = () => new Date().toISOString();
const uid = () => (crypto as any).randomUUID?.() ?? Math.random().toString(36).slice(2) + Date.now();
const nameOf = (id: string) => (db.profiles.find((p) => p.id === id)?.full_name ?? 'Кто-то').split(' ')[0];
const isAdmin = (id = actor.id) => db.workspace_members.some((m) => m.user_id === id && m.role === 'admin' && m.is_active);
const participant = (t: Row, id = actor.id) =>
  (t.assignee_id !== null && t.assignee_id === id) || db.task_assignees.some((a) => a.task_id === t.id && a.user_id === id);

function emit(table: string, eventType: 'INSERT' | 'UPDATE' | 'DELETE', newRow: Row | null, oldRow: Row | null) {
  const row = newRow ?? oldRow!;
  setTimeout(() => {
    for (const l of listeners) {
      if (l.table !== table || (l.event !== '*' && l.event !== eventType)) continue;
      if (l.filter) {
        const [col, rest] = l.filter.split('=');
        const val = rest.replace(/^eq\./, '');
        if (String(row[col]) !== val) continue;
      }
      l.cb({ eventType, new: newRow ? { ...newRow } : {}, old: oldRow ? { ...oldRow } : {} });
    }
  }, 120); // a realistic network hop
}

function insertRow(table: string, row: Row) {
  db[table].push(row);
  emit(table, 'INSERT', row, null);
}

function log(action: string, entity_type: string, entity_id: string, entity_title: string | null, project_id: string | null, changes: Row = {}) {
  insertRow('activity_logs', { id: uid(), workspace_id: 'ws', actor_id: actor.id, action, entity_type, entity_id, entity_title, project_id, changes, created_at: now() });
}
function notify(user: string | null | undefined, type: string, title: string, entity_id: string) {
  if (!user || user === actor.id) return;
  insertRow('notifications', { id: uid(), workspace_id: 'ws', user_id: user, actor_id: actor.id, type, title, entity_type: 'task', entity_id, read_at: null, created_at: now() });
}
const label = (s: string) => s.replace('_', ' ');

// ── "database triggers" (mirror supabase/migrations: versions, rules, activity log, notifications)
const STATUS_RU: Record<string, string> = { todo: 'К выполнению', in_progress: 'В работе', review: 'На проверке', done: 'Готово', on_hold: 'На паузе' };
function beforeTask(op: 'INSERT' | 'UPDATE', t: Row, old?: Row): string | null {
  if (op === 'INSERT') {
    if (!isAdmin()) return 'new row violates row-level security policy for table "tasks"';
    Object.assign(t, { id: uid(), workspace_id: 'ws', created_by: actor.id, updated_by: actor.id, version: 1, created_at: now(), updated_at: now(),
      archived_at: null, position: Date.now(), completed_at: t.status === 'done' ? now() : null,
      assignee_id: t.assignee_id || null, description: t.description ?? null, project_id: t.project_id ?? null, category_id: t.category_id ?? null });
    return null;
  }
  if (!isAdmin()) {
    const o = old!;
    if (!(participant(o) || o.assignee_id === null)) return 'permission denied';
    if (t.assignee_id !== o.assignee_id && !((o.assignee_id === null && t.assignee_id === actor.id) || (o.assignee_id === actor.id && t.assignee_id === null)))
      return 'Only admins can assign tasks to other people.';
    if (o.assignee_id === null && t.assignee_id === null && t.status !== o.status) return 'Take the task first, then change its status.';
    for (const k of ['title', 'description', 'project_id', 'category_id', 'priority', 'due_date', 'archived_at'])
      if (t[k] !== o[k]) return 'Only admins can change task details. You can change the status.';
  }
  t.version = old!.version + 1; t.updated_at = now(); t.updated_by = actor.id;
  if (t.status === 'done' && old!.status !== 'done') t.completed_at = now();
  else if (t.status !== 'done') t.completed_at = null;
  return null;
}
function afterTask(op: 'INSERT' | 'UPDATE', t: Row, o?: Row) {
  const who = nameOf(actor.id);
  if (op === 'INSERT') {
    log('task.created', 'task', t.id, t.title, t.project_id);
    if (!t.assignee_id) for (const m of db.workspace_members.filter((x) => x.is_active)) notify(m.user_id, 'task_pool', `Новая общая задача: «${t.title}» — можно взять`, t.id);
    else notify(t.assignee_id, 'task_assigned', `Вам новая задача: «${t.title}». Автор: ${who}`, t.id);
    return;
  }
  if (t.archived_at !== o!.archived_at) log(t.archived_at ? 'task.archived' : 'task.restored', 'task', t.id, t.title, t.project_id);
  if (t.status !== o!.status) {
    log(t.status === 'done' ? 'task.completed' : 'task.status_changed', 'task', t.id, t.title, t.project_id, { from: o!.status, to: t.status });
    notify(t.created_by, 'task_status', `«${t.title}» → ${STATUS_RU[t.status]} (${who})`, t.id);
    if (t.assignee_id !== t.created_by) notify(t.assignee_id, 'task_status', `«${t.title}» → ${STATUS_RU[t.status]} (${who})`, t.id);
  }
  if (t.assignee_id !== o!.assignee_id) {
    if (o!.assignee_id === null && t.assignee_id === actor.id) {
      log('task.claimed', 'task', t.id, t.title, t.project_id);
      notify(t.created_by, 'task_claimed', `${who} берёт общую задачу «${t.title}»`, t.id);
    } else if (t.assignee_id === null) {
      log('task.released', 'task', t.id, t.title, t.project_id, { from: o!.assignee_id });
      notify(t.created_by, 'task_released', `«${t.title}» вернулась в общие задачи (${who})`, t.id);
    } else {
      log('task.reassigned', 'task', t.id, t.title, t.project_id, { from: o!.assignee_id, to: t.assignee_id });
      notify(t.assignee_id, 'task_assigned', `Вам новая задача: «${t.title}». Автор: ${who}`, t.id);
    }
  }
  if (t.due_date !== o!.due_date) {
    log('task.deadline_changed', 'task', t.id, t.title, t.project_id, { from: o!.due_date, to: t.due_date });
    notify(t.assignee_id, 'task_deadline', `Новый срок «${t.title}» (${who})`, t.id);
  }
  if (t.priority !== o!.priority) log('task.priority_changed', 'task', t.id, t.title, t.project_id, { from: o!.priority, to: t.priority });
  if (t.title !== o!.title || t.description !== o!.description || t.project_id !== o!.project_id || t.category_id !== o!.category_id)
    log('task.edited', 'task', t.id, t.title, t.project_id);
}

// ── query builder
class Query implements PromiseLike<{ data: any; error: any }> {
  private op: 'select' | 'insert' | 'update' | 'delete' = 'select';
  private cols = '*';
  private filters: ((r: Row) => boolean)[] = [];
  private orders: [string, boolean][] = [];
  private lim = Infinity;
  private payload: any;
  private returning = false;
  private mode: 'many' | 'single' | 'maybe' = 'many';
  constructor(private table: string) {}

  select(cols = '*') { if (this.op === 'select') this.cols = cols; else this.returning = true; return this; }
  insert(p: any) { this.op = 'insert'; this.payload = p; return this; }
  update(p: any) { this.op = 'update'; this.payload = p; return this; }
  delete() { this.op = 'delete'; return this; }
  eq(c: string, v: any) { this.filters.push((r) => r[c] === v); return this; }
  neq(c: string, v: any) { this.filters.push((r) => r[c] !== v); return this; }
  is(c: string, v: any) { this.filters.push((r) => (r[c] ?? null) === v); return this; }
  in(c: string, vs: any[]) { this.filters.push((r) => vs.includes(r[c])); return this; }
  order(c: string, o?: { ascending?: boolean }) { this.orders.push([c, o?.ascending !== false]); return this; }
  limit(n: number) { this.lim = n; return this; }
  single() { this.mode = 'single'; return this; }
  maybeSingle() { this.mode = 'maybe'; return this; }

  private shape(r: Row) {
    const out: Row = { ...r };
    if (this.table === 'workspace_members' && this.cols.includes('profiles')) {
      out.profiles = { full_name: db.profiles.find((p) => p.id === r.user_id)?.full_name ?? '' };
    }
    return out;
  }
  private result(rows: Row[], error: any = null) {
    if (error) return { data: null, error: { message: error } };
    const shaped = rows.map((r) => this.shape(r));
    if (this.mode === 'single') return shaped.length === 1 ? { data: shaped[0], error: null } : { data: null, error: { message: 'Row not found' } };
    if (this.mode === 'maybe') return { data: shaped[0] ?? null, error: null };
    return { data: shaped, error: null };
  }
  private run() {
    const rows = db[this.table] ?? (db[this.table] = []);
    const match = (r: Row) => this.filters.every((f) => f(r));
    if (this.op === 'select') {
      let out = rows.filter(match);
      for (const [c, asc] of [...this.orders].reverse())
        out = [...out].sort((a, b) => (a[c] < b[c] ? -1 : a[c] > b[c] ? 1 : 0) * (asc ? 1 : -1));
      return this.result(out.slice(0, this.lim));
    }
    if (this.op === 'insert') {
      const list = (Array.isArray(this.payload) ? this.payload : [this.payload]).map((p: Row) => ({ ...p }));
      const created: Row[] = [];
      for (const r of list) {
        if (this.table === 'tasks') { const e = beforeTask('INSERT', r); if (e) return this.result([], e); }
        else {
          r.id ??= uid(); r.created_at ??= now(); r.workspace_id = 'ws';
          if (this.table === 'task_comments') { r.author_id = actor.id; r.mentions ??= []; r.edited_at = null; r.body = String(r.body).trim(); }
          if (this.table === 'task_checklist_items') { if (!isAdmin()) return this.result([], 'permission denied'); r.is_done = false; r.position = Date.now(); }
          if (this.table === 'task_assignees' && !isAdmin()) return this.result([], 'permission denied');
        }
        insertRow(this.table, r);
        created.push(r);
        if (this.table === 'tasks') afterTask('INSERT', r);
        if (this.table === 'task_comments') {
          const t = db.tasks.find((x) => x.id === r.task_id)!;
          log('comment.created', 'task', t.id, t.title, t.project_id, { excerpt: r.body.slice(0, 140) });
          for (const m of r.mentions) notify(m, 'mention', `${nameOf(actor.id)} упоминает вас в «${t.title}»`, t.id);
          const people = new Set([t.assignee_id, t.created_by, ...db.task_assignees.filter((a) => a.task_id === t.id).map((a) => a.user_id)]);
          for (const p of people) if (p && !r.mentions.includes(p)) notify(p, 'task_comment', `Новый комментарий к «${t.title}» от ${nameOf(actor.id)}`, t.id);
        }
        if (this.table === 'task_assignees') {
          const t = db.tasks.find((x) => x.id === r.task_id)!;
          notify(r.user_id, 'task_assigned', `Вас добавили соисполнителем: «${t.title}» (${nameOf(actor.id)})`, t.id);
        }
      }
      return this.result(this.returning ? created : []);
    }
    if (this.op === 'update') {
      const updated: Row[] = [];
      for (const r of rows.filter(match)) {
        const old = { ...r };
        const next = { ...r, ...this.payload };
        if (this.table === 'tasks') { const e = beforeTask('UPDATE', next, old); if (e) return this.result([], e); }
        if (this.table === 'task_checklist_items') {
          const t = db.tasks.find((x) => x.id === r.task_id)!;
          if (!isAdmin() && !participant(t)) return this.result([], 'permission denied');
        }
        if (this.table === 'task_comments') next.edited_at = now();
        Object.assign(r, next);
        updated.push(r);
        emit(this.table, 'UPDATE', r, old);
        if (this.table === 'tasks') afterTask('UPDATE', r, old);
        if (this.table === 'task_checklist_items' && r.is_done && !old.is_done
            && db.task_checklist_items.filter((i) => i.task_id === r.task_id).every((i) => i.is_done)) {
          const t = db.tasks.find((x) => x.id === r.task_id)!;
          log('checklist.completed', 'task', t.id, t.title, t.project_id);
        }
      }
      return this.result(this.returning ? updated : []);
    }
    // delete
    if (this.table === 'tasks' && !isAdmin()) return this.result([], 'permission denied');
    const gone = rows.filter(match);
    db[this.table] = rows.filter((r) => !match(r));
    if (this.table === 'tasks') for (const g of gone) {
      for (const t of ['task_checklist_items', 'task_comments', 'task_assignees']) db[t] = db[t].filter((x) => x.task_id !== g.id);
    }
    for (const g of gone) emit(this.table, 'DELETE', null, g);
    return this.result([]);
  }
  then<A, B>(ok?: ((v: { data: any; error: any }) => A | PromiseLike<A>) | null, bad?: ((e: any) => B | PromiseLike<B>) | null) {
    return new Promise<{ data: any; error: any }>((res) => setTimeout(() => res(this.run()), 90)).then(ok, bad);
  }
}

class Channel {
  private mine: Listener[] = [];
  on(_kind: string, opts: { event: string; table: string; filter?: string }, cb: (p: any) => void) {
    this.mine.push({ table: opts.table, event: opts.event, filter: opts.filter, cb }); return this;
  }
  subscribe(cb?: (s: string) => void) { listeners.push(...this.mine); setTimeout(() => cb?.('SUBSCRIBED'), 50); return this; }
  unsubscribe() { listeners = listeners.filter((l) => !this.mine.includes(l)); }
}

const client = {
  from: (t: string) => new Query(t),
  channel: () => new Channel(),
  removeChannel: async (c: Channel) => { c.unsubscribe(); return 'ok'; },
  rpc: async () => ({ data: null, error: null }),
  auth: {
    getUser: async () => ({ data: { user: { id: actor.id } }, error: null }),
    signOut: async () => ({ error: null }),
  },
};

export function createClient(): SupabaseClient { return client as unknown as SupabaseClient; }

/** Lets the preview act as another teammate, to show live updates arriving. */
export async function asTeammate<T>(id: string, fn: () => PromiseLike<T>) {
  const prev = actor; actor = { id, isAdmin: isAdmin(id) };
  try { return await fn(); } finally { actor = prev; }
}
