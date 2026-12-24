'use client';

import { useEffect, useState } from 'react';
import { Hand, Loader2, User } from 'lucide-react';
import { toast } from 'sonner';
import { Modal } from '@/components/ui/bits';
import { useWorkspace, type NewTask } from '@/components/workspace-provider';
import { ProjectIcon } from '@/lib/project-icons';
import { PRIORITIES, STATUSES, addDaysISO } from '@/lib/task-meta';
import { cn } from '@/lib/utils';

export function TaskCreateDialog() {
  const { createDefaults, closeCreate, createTask, members, projects, categories, me, openTask } = useWorkspace();
  const open = createDefaults !== null;
  const blank = (): NewTask => ({
    title: '', assignee_id: '', status: 'todo', priority: 'medium', due_date: addDaysISO(3),
    description: '', project_id: null, category_id: null, ...createDefaults,
  });
  const [form, setForm] = useState<NewTask>(blank);
  const [mode, setMode] = useState<'person' | 'pool'>('person');
  const [busy, setBusy] = useState(false);
  const [openAfter, setOpenAfter] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm(blank());
    setMode(createDefaults?.assignee_id === null ? 'pool' : 'person');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const set = <K extends keyof NewTask>(k: K, v: NewTask[K]) => setForm((f) => ({ ...f, [k]: v }));
  const ready = form.title.trim() && (mode === 'pool' || form.assignee_id);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!ready) return;
    setBusy(true);
    const created = await createTask({
      ...form, title: form.title.trim(), description: form.description?.trim() || null,
      assignee_id: mode === 'pool' ? null : form.assignee_id,
    });
    setBusy(false);
    if (!created) return;
    toast.success(mode === 'pool' ? 'Задача в общих — команда её увидит' : 'Задача создана');
    closeCreate();
    if (openAfter) openTask(created.id);
  }

  return (
    <Modal open={open} onClose={closeCreate} title="Новая задача">
      <form onSubmit={submit} className="space-y-4 p-5">
        <div>
          <label className="label" htmlFor="t-title">Что нужно сделать</label>
          <input id="t-title" autoFocus className="input" maxLength={200} required placeholder="Например: подготовить вопросы к разговорному клубу"
            value={form.title} onChange={(e) => set('title', e.target.value)} />
        </div>

        <div>
          <span className="label">Кому</span>
          <div className="grid grid-cols-2 gap-2">
            {([['person', User, 'Конкретному человеку', 'Задача сразу у него'], ['pool', Hand, 'В общие задачи', 'Любой может взять себе']] as const).map(([m, Icon, title, hint]) => (
              <button key={m} type="button" onClick={() => setMode(m)}
                className={cn('flex items-start gap-2.5 rounded-xl border p-3 text-left transition',
                  mode === m ? (m === 'pool' ? 'border-[#d9a514] bg-sun-50' : 'border-teal bg-teal-50') : 'border-line hover:border-ink-faint')}>
                <Icon className={cn('mt-0.5 h-4 w-4 shrink-0', m === 'pool' ? 'text-[#b8860b]' : 'text-teal')} />
                <span><span className="block text-sm font-semibold">{title}</span><span className="text-xs text-ink-muted">{hint}</span></span>
              </button>
            ))}
          </div>
          {mode === 'person' && (
            <select aria-label="Исполнитель" className="input mt-2" required value={form.assignee_id ?? ''} onChange={(e) => set('assignee_id', e.target.value)}>
              <option value="" disabled>Выберите человека…</option>
              {members.map((m) => <option key={m.id} value={m.id}>{m.name}{m.id === me.id ? ' (я)' : ''}</option>)}
            </select>
          )}
        </div>

        <div>
          <span className="label">Проект <span className="font-normal">(необязательно)</span></span>
          <div className="flex flex-wrap gap-1.5">
            <button type="button" onClick={() => set('project_id', null)}
              className={cn('rounded-full border px-2.5 py-1 text-xs font-medium', !form.project_id ? 'border-navy bg-navy text-white' : 'border-line text-ink-muted hover:border-ink-faint')}>Без проекта</button>
            {projects.map((p) => (
              <button key={p.id} type="button" onClick={() => set('project_id', p.id)}
                className={cn('flex items-center gap-1.5 rounded-full border py-1 pl-1 pr-2.5 text-xs font-medium transition', form.project_id === p.id ? 'text-white' : 'border-line text-ink hover:border-ink-faint')}
                style={form.project_id === p.id ? { background: p.color, borderColor: p.color } : undefined}>
                <ProjectIcon project={p} size="sm" className={form.project_id === p.id ? 'bg-white/20' : ''} />{p.name}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div>
            <label className="label" htmlFor="t-due">Срок</label>
            <input id="t-due" type="date" className="input" required value={form.due_date} onChange={(e) => set('due_date', e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="t-priority">Приоритет</label>
            <select id="t-priority" className="input" value={form.priority} onChange={(e) => set('priority', e.target.value as NewTask['priority'])}>
              {PRIORITIES.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="t-status">Статус</label>
            <select id="t-status" className="input" value={form.status} onChange={(e) => set('status', e.target.value as NewTask['status'])}>
              {STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
          </div>
        </div>
        {categories.length > 0 && (
          <div>
            <label className="label" htmlFor="t-cat">Категория <span className="font-normal">(необязательно)</span></label>
            <select id="t-cat" className="input" value={form.category_id ?? ''} onChange={(e) => set('category_id', e.target.value || null)}>
              <option value="">Без категории</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
        )}
        <div>
          <label className="label" htmlFor="t-desc">Подробности <span className="font-normal">(необязательно)</span></label>
          <textarea id="t-desc" rows={3} className="input h-auto py-2" placeholder="Ссылки, контекст, что важно учесть"
            value={form.description ?? ''} onChange={(e) => set('description', e.target.value)} />
        </div>
        <div className="flex flex-col-reverse gap-3 pt-1 sm:flex-row sm:items-center sm:justify-between">
          <label className="flex items-center gap-2 text-xs text-ink-muted">
            <input type="checkbox" checked={openAfter} onChange={(e) => setOpenAfter(e.target.checked)} className="accent-teal" />
            Открыть после создания (добавить чек-лист)
          </label>
          <div className="flex gap-2">
            <button type="button" onClick={closeCreate} className="btn-secondary">Отмена</button>
            <button className="btn-primary" disabled={busy || !ready}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />} Создать
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
