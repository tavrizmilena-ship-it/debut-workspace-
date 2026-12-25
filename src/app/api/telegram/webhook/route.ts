import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { hashLinkToken, siteUrl, tg, webhookSecret } from '@/lib/telegram';

type Update = { message?: { text?: string; chat: { id: number; type: string }; from?: { username?: string } } };

/** Messages people send to the bot: /start <token> connects, /stop disconnects. */
export async function POST(request: Request) {
  if (request.headers.get('x-telegram-bot-api-secret-token') !== webhookSecret()) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  const update = (await request.json().catch(() => ({}))) as Update;
  const msg = update.message;
  if (!msg?.text || msg.chat.type !== 'private') return NextResponse.json({ ok: true });
  const chatId = msg.chat.id;
  const admin = createAdminClient();
  const site = siteUrl(request);
  const reply = (text: string, url?: string) => tg('sendMessage', {
    chat_id: chatId, text, parse_mode: 'HTML',
    ...(url ? { reply_markup: { inline_keyboard: [[{ text: 'Открыть DÉBUT Workspace', url }]] } } : {}),
  }).catch((e) => console.error(e));

  const [cmd, arg] = msg.text.trim().split(/\s+/, 2);
  if (cmd === '/start' && arg) {
    const { data: tok } = await admin.from('telegram_link_tokens')
      .update({ used_at: new Date().toISOString() })
      .eq('token_hash', hashLinkToken(arg)).is('used_at', null).gt('expires_at', new Date().toISOString())
      .select('user_id').maybeSingle();
    if (!tok) {
      await reply('Эта ссылка устарела. Откройте DÉBUT Workspace и нажмите «Telegram-уведомления» ещё раз.', site || undefined);
      return NextResponse.json({ ok: true });
    }
    // One Telegram chat ↔ one person: move the chat if it was linked to someone else.
    await admin.from('telegram_links').delete().eq('chat_id', chatId);
    await admin.from('telegram_links').upsert({ user_id: tok.user_id, chat_id: chatId, tg_username: msg.from?.username ?? null, linked_at: new Date().toISOString() });
    const { data: p } = await admin.from('profiles').select('full_name').eq('id', tok.user_id).maybeSingle();
    await reply(`Готово, ${p?.full_name ?? ''}! 🎉\nТеперь сюда будут приходить новые задачи, упоминания и комментарии.\n\nОтключить: /stop`, site || undefined);
  } else if (cmd === '/stop') {
    await admin.from('telegram_links').delete().eq('chat_id', chatId);
    await reply('Уведомления отключены. Включить снова можно в DÉBUT Workspace → «Telegram-уведомления».');
  } else {
    await reply('Я присылаю уведомления из DÉBUT Workspace. Чтобы подключиться, откройте приложение и нажмите «Telegram-уведомления».', site || undefined);
  }
  return NextResponse.json({ ok: true });
}
