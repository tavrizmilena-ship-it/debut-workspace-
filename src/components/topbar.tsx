'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Bell, CheckCheck, Plus, WifiOff } from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { useWorkspace } from '@/components/workspace-provider';
import { timeAgo, todayLong } from '@/lib/task-meta';
import type { Notification } from '@/lib/types';
import { cn } from '@/lib/utils';

export function Topbar({ title, children }: { title: string; children?: React.ReactNode }) {
  const { isAdmin, openCreate, connection } = useWorkspace();
  const today = todayLong();
  const path = usePathname();
  const router = useRouter();
  // Back to where you came from; if the page was opened directly, back to the home screen.
  const back = () => { if (window.history.length > 1) router.back(); else router.push('/'); };
  return (
    <div className="sticky top-14 z-20 border-b border-line bg-paper/90 backdrop-blur lg:top-0">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-3 px-4 sm:px-8">
        {path !== '/' && (
          <button onClick={back} className="btn-ghost -ml-2 h-9 gap-1 px-2 text-ink-muted" aria-label="Назад" title="Назад">
            <ArrowLeft className="h-4 w-4" /><span className="hidden text-sm sm:inline">Назад</span>
          </button>
        )}
        <h1 className="truncate text-lg font-bold tracking-tight">{title}</h1>
        <span className="hidden text-sm text-ink-faint md:inline">{today}</span>
        {connection === 'offline' && (
          <span className="flex items-center gap-1 rounded-full bg-burgundy-50 px-2 py-0.5 text-xs font-semibold text-burgundy" title="Переподключаемся…">
            <WifiOff className="h-3 w-3" /> Нет связи
          </span>
        )}
        <div className="ml-auto flex items-center gap-2">
          {children}
          <NotificationsBell />
          {isAdmin && (
            <button onClick={() => openCreate()} className="btn-primary h-9 px-3">
              <Plus className="h-4 w-4" /><span className="hidden sm:inline">Новая задача</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function NotificationsBell() {
  const supabase = createClient();
  const { me, openTask } = useWorkspace();
  const [items, setItems] = useState<Notification[]>([]);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    const { data } = await supabase.from('notifications').select('id, type, title, entity_type, entity_id, read_at, created_at')
      .eq('user_id', me.id).order('created_at', { ascending: false }).limit(30);
    setItems((data as Notification[]) ?? []);
  }, [supabase, me.id]);

  useEffect(() => {
    void load();
    const ch = supabase.channel(`notifications:${me.id}:${Date.now()}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications', filter: `user_id=eq.${me.id}` }, () => void load())
      .subscribe();
    const onVisible = () => document.visibilityState === 'visible' && void load();
    document.addEventListener('visibilitychange', onVisible);
    return () => { void supabase.removeChannel(ch); document.removeEventListener('visibilitychange', onVisible); };
  }, [supabase, me.id, load]);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  const unread = items.filter((n) => !n.read_at).length;

  async function markRead(ids: string[]) {
    if (!ids.length) return;
    const now = new Date().toISOString();
    setItems((xs) => xs.map((n) => ids.includes(n.id) ? { ...n, read_at: now } : n));
    await supabase.from('notifications').update({ read_at: now }).in('id', ids);
  }

  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen((o) => !o)} className="btn-ghost relative h-9 w-9 px-0" aria-label={`Уведомления${unread ? `, непрочитанных: ${unread}` : ''}`}>
        <Bell className="h-[18px] w-[18px]" />
        {unread > 0 && <span className="absolute right-1 top-1 grid h-4 min-w-4 place-items-center rounded-full bg-burgundy px-1 text-[10px] font-bold text-white">{unread > 9 ? '9+' : unread}</span>}
      </button>
      {open && (
        <div className="absolute right-0 top-full z-30 mt-2 w-[min(22rem,calc(100vw-2rem))] rounded-xl border border-line bg-white shadow-xl">
          <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
            <span className="text-sm font-bold">Уведомления</span>
            {unread > 0 && <button onClick={() => void markRead(items.filter((n) => !n.read_at).map((n) => n.id))}
              className="flex items-center gap-1 text-xs font-semibold text-teal hover:underline"><CheckCheck className="h-3.5 w-3.5" />Прочитать все</button>}
          </div>
          <ul className="max-h-96 overflow-y-auto py-1">
            {items.length === 0 && <li className="px-4 py-8 text-center text-sm text-ink-faint">Новых уведомлений нет.</li>}
            {items.map((n) => (
              <li key={n.id}>
                <button onClick={() => { void markRead([n.id]); setOpen(false); if (n.entity_type === 'task') openTask(n.entity_id); }}
                  className={cn('flex w-full gap-3 px-4 py-2.5 text-left hover:bg-paper', !n.read_at && 'bg-teal-50/40')}>
                  <span className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', n.read_at ? 'bg-transparent' : 'bg-teal')} />
                  <span className="min-w-0">
                    <span className="block text-sm leading-snug">{n.title}</span>
                    <span className="text-xs text-ink-faint">{timeAgo(n.created_at)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
