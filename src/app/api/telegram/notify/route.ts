import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { escapeHtml, siteUrl, telegramConfigured, tg } from '@/lib/telegram';

const ICON: Record<string, string> = {
  task_assigned: '📌', task_self: '📝', task_pool: '✋', task_status: '🔄', task_comment: '💬', mention: '👋', task_deadline: '📅',
  task_overdue: '⏰', task_claimed: '🙌', task_released: '↩️', task_reassigned: '↪️', event_invited: '🗓', lead_assigned: '✨',
};

/**
 * Called by the database right after a notification is written. It carries only the id; we load the
 * notification ourselves and send it at most once, and only if it is fresh — so a stray call can't send anything new.
 */
export async function POST(request: Request) {
  if (!telegramConfigured()) return NextResponse.json({ ok: true, skipped: 'no bot' });
  const { id } = await request.json().catch(() => ({ id: null }));
  if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ ok: false }, { status: 400 });

  const admin = createAdminClient();
  const freshSince = new Date(Date.now() - 10 * 60_000).toISOString();
  const { data: n } = await admin.from('notifications')
    .update({ telegram_sent_at: new Date().toISOString() })
    .eq('id', id).is('telegram_sent_at', null).gt('created_at', freshSince)
    .select('user_id, type, title, entity_type, entity_id').maybeSingle();
  if (!n) return NextResponse.json({ ok: true, skipped: 'sent or stale' });

  const { data: link } = await admin.from('telegram_links').select('chat_id').eq('user_id', n.user_id).maybeSingle();
  if (!link) return NextResponse.json({ ok: true, skipped: 'not linked' });

  const url = n.entity_type === 'task' ? `${siteUrl(request)}/?task=${n.entity_id}` : siteUrl(request);
  try {
    await tg('sendMessage', {
      chat_id: link.chat_id, parse_mode: 'HTML', disable_web_page_preview: true,
      text: `${ICON[n.type] ?? '🔔'} ${escapeHtml(n.title)}`,
      ...(url ? { reply_markup: { inline_keyboard: [[{ text: n.entity_type === 'task' ? 'Открыть задачу' : 'Открыть', url }]] } } : {}),
    });
  } catch (e) {
    // Person blocked the bot or deleted the chat: stop trying to reach them.
    if (/blocked|chat not found|deactivated/i.test(String(e))) await admin.from('telegram_links').delete().eq('user_id', n.user_id);
    console.error('telegram send failed', e);
  }
  return NextResponse.json({ ok: true });
}
