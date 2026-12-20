'use client';

import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Modal } from '@/components/ui/bits';
import { useWorkspace, type NewTask } from '@/components/workspace-provider';
import { PRIORITIES, STATUSES, addDaysISO } from '@/lib/task-meta';

export function TaskCreateDialog() {
  const { createDefaults, closeCreate, createTask, members, projects, categories, me, openTask } = useWorkspace();
  const open = createDefaults !== null;
  const blank = (): NewTask => ({
    title: '', assignee_id: '', status: 'todo', priority: 'medium', due_date: addDaysISO(3),
    description: '', project_id: null, category_id: null, ...createDefaults,
  });
  const [form, setForm] = useState<NewTask>(blank);
  const [busy, setBusy] = useState(false);
  const [openAfter, setOpenAfter] = useState(false);

  useEffect(() => { if (open) setForm(blank()); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [open]);
  const set = <K extends keyof NewTask>(k: K, v: NewTask[K]) => setForm((f) => ({ ...f, [k]: v }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.title.trim() || !form.assignee_id) return;
    setBusy(true);
    const created = await createTask({
      ...form, title: form.title.trim(), description: form.description?.trim() || null,
    });
    setBusy(false);
    if (!created) return; // error already shown
    toast.success('Task created');
    closeCreate();
    if (openAfter) openTask(created.id);
  }

  return (
    <Modal open={open} onClose={closeCreate} title="New task">
      <form onSubmit={submit} className="space-y-4 p-5">
        <div>
          <label className="label" htmlFor="t-title">Title</label>
          <input id="t-title" autoFocus className="input" maxLength={200} required placeholder="e.g. Prepare Speaking Club questions"
            value={form.title} onChange={(e) => set('title', e.target.value)} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label" htmlFor="t-assignee">Assignee</label>
            <select id="t-assignee" className="input" required value={form.assignee_id} onChange={(e) => set('assignee_id', e.target.value)}>
              <option value="" disabled>Choose…</option>
              {members.map((m) => <option key={m.id} value={m.id}>{m.name}{m.id === me.id ? ' (me)' : ''}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="t-due">Due date</label>
            <input id="t-due" type="date" className="input" required value={form.due_date} onChange={(e) => set('due_date', e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="t-status">Status</label>
            <select id="t-status" className="input" value={form.status} onChange={(e) => set('status', e.target.value as NewTask['status'])}>
              {STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="t-priority">Priority</label>
            <select id="t-priority" className="input" value={form.priority} onChange={(e) => set('priority', e.target.value as NewTask['priority'])}>
              {PRIORITIES.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="t-project">Project <span className="font-normal">(optional)</span></label>
            <select id="t-project" className="input" value={form.project_id ?? ''} onChange={(e) => set('project_id', e.target.value || null)}>
              <option value="">No project</option>
              {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="t-cat">Category <span className="font-normal">(optional)</span></label>
            <select id="t-cat" className="input" value={form.category_id ?? ''} onChange={(e) => set('category_id', e.target.value || null)}>
              <option value="">None</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
        </div>
        <div>
          <label className="label" htmlFor="t-desc">Description <span className="font-normal">(optional)</span></label>
          <textarea id="t-desc" rows={3} className="input h-auto py-2" value={form.description ?? ''} onChange={(e) => set('description', e.target.value)} />
        </div>
        <div className="flex flex-col-reverse gap-3 pt-1 sm:flex-row sm:items-center sm:justify-between">
          <label className="flex items-center gap-2 text-xs text-ink-muted">
            <input type="checkbox" checked={openAfter} onChange={(e) => setOpenAfter(e.target.checked)} className="accent-teal" />
            Open after creating (to add a checklist or collaborators)
          </label>
          <div className="flex gap-2">
            <button type="button" onClick={closeCreate} className="btn-secondary">Cancel</button>
            <button className="btn-primary" disabled={busy || !form.title.trim() || !form.assignee_id}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />} Create task
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
