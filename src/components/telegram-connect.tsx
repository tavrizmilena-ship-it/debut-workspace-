'use client';

import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { BellRing, Check, Loader2, Send } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { useWorkspace } from '@/components/workspace-provider';
import { Modal } from '@/components/ui/bits';
import { cn } from '@/lib/utils';

/** "Telegram-уведомления": connect the bot in one tap, or turn it off. */
export function TelegramConnect({ compact }: { compact?: boolean }) {
  const supabase = createClient();
  const { me } = useWorkspace();
  const [open, setOpen] = useState(false);
  const [linked, setLinked] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [waiting, setWaiting] = useState(false);

  const check = useCallback(async () => {
    const { data } = await supabase.from('telegram_links').select('user_id').eq('user_id', me.id).maybeSingle();
    setLinked(!!data);
    return !!data;
  }, [supabase, me.id]);

  useEffect(() => { void check(); }, [check]);
  // After the person taps Start in Telegram and comes back, notice the new connection.
  useEffect(() => {
    if (!waiting) return;
    const t = setInterval(async () => { if (await check()) { setWaiting(false); toast.success('Telegram подключён 🎉'); } }, 2500);
    const stop = setTimeout(() => setWaiting(false), 5 * 60_000);
    return () => { clearInterval(t); clearTimeout(stop); };
  }, [waiting, check]);

  async function connect() {
    setBusy(true);
    // Open the tab right away (inside the click) so phones don't block it, then point it at the bot.
    const tab = window.open('', '_blank');
    try {
      const res = await fetch('/api/telegram/link', { method: 'POST' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error ?? 'Что-то пошло не так.');
      if (tab) tab.location.href = json.url; else window.location.href = json.url;
      setWaiting(true);
    } catch (e) {
      tab?.close();
      toast.error(e instanceof Error ? e.message : 'Что-то пошло не так.');
    } finally { setBusy(false); }
  }

  async function disconnect() {
    setBusy(true);
    const { error } = await supabase.from('telegram_links').delete().eq('user_id', me.id);
    setBusy(false);
    if (error) return toast.error('Не получилось отключить. Попробуйте ещё раз.');
    setLinked(false);
    toast.success('Уведомления в Telegram отключены');
  }

  return (
    <>
      <button onClick={() => setOpen(true)} title="Telegram-уведомления"
        className={cn('flex h-9 w-full items-center gap-3 rounded-lg px-2.5 text-sm text-ink-muted transition hover:bg-navy-50 hover:text-ink', compact && 'lg:justify-center lg:px-0')}>
        <span className="relative">
          <Send className="h-4 w-4 text-[#229ED9]" />
          {linked === false && <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-sun ring-2 ring-white" />}
        </span>
        <span className={cn('flex-1 text-left', compact && 'lg:hidden')}>Telegram-уведомления</span>
        {linked && <Check className={cn('h-3.5 w-3.5 text-teal', compact && 'lg:hidden')} />}
      </button>

      <Modal open={open} onClose={() => setOpen(false)} title="Уведомления в Telegram">
        <div className="space-y-4 p-5">
          <div className="flex items-start gap-3 rounded-xl bg-[#e8f5fc] p-4">
            <BellRing className="mt-0.5 h-5 w-5 shrink-0 text-[#229ED9]" />
            <p className="text-sm">Бот DÉBUT Workspace будет писать вам в личку, когда вам дают задачу, упоминают вас, комментируют ваши задачи или появляется новая общая задача. В каждом сообщении есть кнопка «Открыть задачу».</p>
          </div>
          {linked === null ? <Loader2 className="mx-auto h-5 w-5 animate-spin text-ink-muted" />
            : linked ? (
              <>
                <p className="flex items-center gap-2 text-sm font-semibold text-teal-700"><Check className="h-4 w-4" />Подключено</p>
                <button onClick={() => void disconnect()} disabled={busy} className="btn-secondary w-full">Отключить уведомления</button>
              </>
            ) : (
              <>
                <ol className="list-decimal space-y-1 pl-5 text-sm text-ink-muted">
                  <li>Нажмите кнопку ниже — откроется Telegram.</li>
                  <li>В чате с ботом нажмите <span className="font-semibold text-ink">«Запустить»</span> (Start).</li>
                  <li>Бот ответит «Готово!» — можно возвращаться сюда.</li>
                </ol>
                <button onClick={() => void connect()} disabled={busy} className="btn w-full h-11 bg-[#229ED9] text-white hover:brightness-95">
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} Подключить Telegram
                </button>
                {waiting && <p className="flex items-center justify-center gap-2 text-xs text-ink-muted"><Loader2 className="h-3 w-3 animate-spin" />Ждём, когда вы нажмёте «Запустить» в Telegram…</p>}
              </>
            )}
        </div>
      </Modal>
    </>
  );
}
