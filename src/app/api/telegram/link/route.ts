import { NextResponse } from 'next/server';
import { getContext } from '@/lib/workspace';
import { createAdminClient } from '@/lib/supabase/admin';
import { botUsername, ensureWebhook, hashLinkToken, newLinkToken, telegramConfigured } from '@/lib/telegram';

/** Gives the signed-in person a one-time t.me link that connects their Telegram to their account. */
export async function POST(request: Request) {
  const ctx = await getContext();
  if (!ctx) return NextResponse.json({ error: 'Нужно войти' }, { status: 401 });
  if (!telegramConfigured()) return NextResponse.json({ error: 'Бот ещё не подключён. Напишите Милене или Тине.' }, { status: 503 });

  try {
    await ensureWebhook(request);
    const token = newLinkToken();
    const admin = createAdminClient();
    const { error } = await admin.from('telegram_link_tokens').insert({ token_hash: hashLinkToken(token), user_id: ctx.userId });
    if (error) throw error;
    return NextResponse.json({ url: `https://t.me/${await botUsername()}?start=${token}` });
  } catch (e) {
    console.error('telegram link failed', e);
    return NextResponse.json({ error: 'Не получилось связаться с Telegram. Попробуйте ещё раз.' }, { status: 502 });
  }
}
