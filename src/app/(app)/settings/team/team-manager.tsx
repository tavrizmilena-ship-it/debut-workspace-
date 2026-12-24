'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Check, Copy, KeyRound, Loader2, Plus, ShieldCheck, UserX } from 'lucide-react';
import { initials } from '@/components/sidebar';
import { cn } from '@/lib/utils';

type Code = { created_at: string; last_used_at: string | null };
export type TeamRow = {
  userId: string; name: string; authKind: 'code' | 'email'; email: string | null;
  role: 'admin' | 'member'; isActive: boolean; code: Code | null;
};
type Issued = { fullName: string; code: string; link: string };

const fmt = (d: string) => new Date(d).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' }).replace('.', '');

function accessState(r: TeamRow) {
  if (!r.isActive) return { label: 'Доступ закрыт', tone: 'text-burgundy bg-burgundy-50' };
  if (r.authKind === 'email') return { label: 'Админ · почта + аутентификатор', tone: 'text-teal bg-teal-50' };
  if (!r.code) return { label: 'Кода нет', tone: 'text-ink-muted bg-navy-50' };
  if (r.code.last_used_at) return { label: `Активен · вход ${fmt(r.code.last_used_at)}`, tone: 'text-teal bg-teal-50' };
  return { label: 'Код выдан · ещё не входил(а)', tone: 'text-navy bg-sun-50' };
}

async function post(url: string, body?: unknown) {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? 'Что-то пошло не так.');
  return json;
}

export function TeamManager({ initialRows, currentUserId }: { initialRows: TeamRow[]; currentUserId: string }) {
  const router = useRouter();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [issued, setIssued] = useState<Issued | null>(null);
  const [copied, setCopied] = useState<'code' | 'link' | null>(null);

  async function run(key: string, fn: () => Promise<void>) {
    setBusy(key);
    try { await fn(); router.refresh(); }
    catch (e) { toast.error(e instanceof Error ? e.message : 'Что-то пошло не так.'); }
    finally { setBusy(null); }
  }

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    run('add', async () => {
      const res = await post('/api/team', { fullName: name });
      setIssued(res); setName('');
      toast.success(`${res.fullName}: аккаунт создан`);
    });
  };
  const newCode = (r: TeamRow) => {
    if (r.isActive && r.code && !confirm(`Выдать новый код для ${r.name}? Старый код перестанет работать, а уже вошедшие устройства останутся в системе.`)) return;
    run(r.userId, async () => {
      setIssued(await post(`/api/team/${r.userId}/code`));
      toast.success(`Новый код для ${r.name}`);
    });
  };
  const revoke = (r: TeamRow) => {
    if (!confirm(`Закрыть доступ для ${r.name}? Человек выйдет на всех устройствах, код перестанет работать. Задачи и история останутся.`)) return;
    run(r.userId, async () => {
      const res = await post(`/api/team/${r.userId}/revoke`);
      res.warning ? toast.warning(res.warning) : toast.success(`Доступ для ${r.name} закрыт`);
    });
  };
  async function copy(kind: 'code' | 'link', text: string) {
    try { await navigator.clipboard.writeText(text); setCopied(kind); setTimeout(() => setCopied(null), 1500); }
    catch { toast.error('Не получилось скопировать — выделите и скопируйте вручную.'); }
  }

  return (
    <div className="mt-6 space-y-6">
      <form onSubmit={add} className="card p-4 sm:p-5 flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex-1"><label className="label" htmlFor="n">Имя</label>
          <input id="n" className="input" placeholder="Например: Стелла" value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} /></div>
        <button className="btn-primary h-10" disabled={busy === 'add' || !name.trim()}>
          {busy === 'add' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} Добавить
        </button>
      </form>

      {issued && (
        <div className="card border-teal/40 bg-teal-50/40 p-4 sm:p-5">
          <p className="text-sm font-semibold">Личный код для {issued.fullName}</p>
          <p className="mt-0.5 text-xs text-ink-muted">
            Код показывается только сейчас: мы храним лишь его отпечаток. Отправьте лично, например в Telegram. Он работает, пока вы не закроете доступ или не выдадите новый.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <code className="rounded-lg bg-white border border-line px-3 py-2 font-mono text-base tracking-widest">{issued.code}</code>
            <button onClick={() => copy('code', issued.code)} className="btn-secondary">
              {copied === 'code' ? <Check className="h-4 w-4 text-teal" /> : <Copy className="h-4 w-4" />} Код
            </button>
            <button onClick={() => copy('link', issued.link)} className="btn-secondary">
              {copied === 'link' ? <Check className="h-4 w-4 text-teal" /> : <Copy className="h-4 w-4" />} Ссылка
            </button>
            <button onClick={() => setIssued(null)} className="btn-ghost ml-auto">Готово</button>
          </div>
        </div>
      )}

      <ul className="card divide-y divide-line">
        {initialRows.map((r) => {
          const s = accessState(r);
          return (
            <li key={r.userId} className={cn('flex flex-wrap items-center gap-3 p-4', !r.isActive && 'opacity-70')}>
              <span className="grid h-9 w-9 place-items-center rounded-full bg-cream text-xs font-bold text-navy">{initials(r.name)}</span>
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1.5 text-sm font-semibold">
                  {r.name}
                  {r.role === 'admin' && <ShieldCheck className="h-3.5 w-3.5 text-teal" aria-label="Админ" />}
                  {r.userId === currentUserId && <span className="text-xs font-normal text-ink-faint">(вы)</span>}
                </p>
                <p className="text-xs text-ink-muted">{r.role === 'admin' ? 'Админ' : 'Команда'}</p>
              </div>
              <span className={cn('rounded-full px-2.5 py-1 text-xs font-medium', s.tone)}>{s.label}</span>
              {r.authKind === 'code' && (
                <div className="flex gap-1.5">
                  <button onClick={() => newCode(r)} disabled={busy === r.userId} className="btn-secondary h-8 px-2.5 text-xs">
                    {busy === r.userId ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <KeyRound className="h-3.5 w-3.5" />}
                    {r.isActive ? 'Новый код' : 'Вернуть доступ'}
                  </button>
                  {r.isActive && (
                    <button onClick={() => revoke(r)} disabled={busy === r.userId} className="btn-danger h-8 px-2.5 text-xs">
                      <UserX className="h-3.5 w-3.5" /> Закрыть доступ
                    </button>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
