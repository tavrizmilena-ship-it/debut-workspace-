import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { escapeHtml, siteUrl, telegramConfigured, tg } from '@/lib/telegram';

export const dynamic = 'force-dynamic';

/** A date as YYYY-MM-DD in Moscow time, `plusDays` from now. */
function moscowDate(plusDays = 0) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Moscow' }).format(new Date(Date.now() + plusDays * 86_400_000));
}
const ddmm = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}`;

/**
 * Morning digest, called once a day by the database scheduler. Each linked person gets at most one per day
 * (claimed atomically before sending), so extra or stray calls send nothing new.
 */
export async function POST(request: Request) {
  if (!telegramConfigured()) return NextResponse.json({ ok: true, skipped: 'no bot' });
  const admin = createAdminClient();
  const today = moscowDate(), tomorrow = moscowDate(1);

  // Claim today's digest for everyone who hasn't had one yet.
  const { data: links } = await admin.from('telegram_links')
    .update({ last_digest_on: today })
    .or(`last_digest_on.is.null,last_digest_on.lt.${today}`)
    .select('user_id, chat_id');
  if (!links?.length) return NextResponse.json({ ok: true, sent: 0 });

  const ids = links.map((l) => l.user_id);
  const [{ data: tasks }, { data: people }] = await Promise.all([
    admin.from('tasks').select('id, title, due_date, assignee_id')
      .in('assignee_id', ids).not('status', 'in', '(done,on_hold)')
      .not('due_date', 'is', null).lte('due_date', tomorrow).order('due_date'),
    admin.from('profiles').select('id, full_name').in('id', ids),
  ]);

  const site = siteUrl(request);
  let sent = 0;
  for (const link of links) {
    const mine = (tasks ?? []).filter((t) => t.assignee_id === link.user_id);
    if (!mine.length) continue;
    const group = (title: string, list: typeof mine, withDate = false) => list.length
      ? `${title}\n${list.map((t) => `• ${escapeHtml(t.title)}${withDate ? ` — ${ddmm(t.due_date)}` : ''}`).join('\n')}`
      : '';
    const name = (people ?? []).find((p) => p.id === link.user_id)?.full_name?.split(' ')[0];
    const text = [
      `☀️ Доброе утро${name ? `, ${escapeHtml(name)}` : ''}! Не забудьте про задачи:`,
      group('⏰ <b>Просрочено</b>', mine.filter((t) => t.due_date < today), true),
      group('📌 <b>Сегодня</b>', mine.filter((t) => t.due_date === today)),
      group('📅 <b>Завтра</b>', mine.filter((t) => t.due_date === tomorrow)),
    ].filter(Boolean).join('\n\n');
    try {
      await tg('sendMessage', {
        chat_id: link.chat_id, parse_mode: 'HTML', disable_web_page_preview: true, text,
        ...(site ? { reply_markup: { inline_keyboard: [[{ text: 'Мои задачи', url: `${site}/my-tasks` }]] } } : {}),
      });
      sent++;
    } catch (e) {
      if (/blocked|chat not found|deactivated/i.test(String(e))) await admin.from('telegram_links').delete().eq('user_id', link.user_id);
      console.error('digest send failed', e);
    }
  }
  return NextResponse.json({ ok: true, sent });
}
