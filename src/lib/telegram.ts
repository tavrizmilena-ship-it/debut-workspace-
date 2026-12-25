import 'server-only';
import { createHash, randomBytes } from 'node:crypto';

const token = () => {
  const t = process.env.TELEGRAM_BOT_TOKEN;
  if (!t) throw new Error('TELEGRAM_BOT_TOKEN is not configured on the server.');
  return t;
};
export const telegramConfigured = () => !!process.env.TELEGRAM_BOT_TOKEN;

export async function tg<T = unknown>(method: string, body: Record<string, unknown>): Promise<T> {
  const res = await fetch(`https://api.telegram.org/bot${token()}/${method}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store',
  });
  const json = await res.json().catch(() => ({}));
  if (!json.ok) throw new Error(`Telegram ${method}: ${json.description ?? res.status}`);
  return json.result as T;
}

/** Secret Telegram must send with every webhook call. Derived from the bot token: no extra setting needed. */
export const webhookSecret = () => createHash('sha256').update(`debut-webhook:${token()}`).digest('hex').slice(0, 48);

/**
 * The app's public address. Taken from the request itself when there is one (always right, even if the
 * NEXT_PUBLIC_SITE_URL setting is stale), otherwise from the setting.
 */
export function siteUrl(request?: Request) {
  const host = request?.headers.get('x-forwarded-host') ?? request?.headers.get('host');
  if (host && !host.startsWith('localhost')) return `https://${host}`;
  return (process.env.NEXT_PUBLIC_SITE_URL ?? '').replace(/\/$/, '');
}

let username: string | null = null;
let webhookFor: string | null = null;

export async function botUsername() {
  if (!username) username = (await tg<{ username: string }>('getMe', {})).username;
  return username;
}

/** Points the bot at this deployment (idempotent, done lazily the first time someone connects). */
export async function ensureWebhook(request?: Request) {
  const url = `${siteUrl(request)}/api/telegram/webhook`;
  if (webhookFor === url) return;
  await tg('setWebhook', { url, secret_token: webhookSecret(), allowed_updates: ['message'], drop_pending_updates: true });
  webhookFor = url;
}

export const newLinkToken = () => randomBytes(18).toString('base64url'); // fits Telegram's 64-char start param
export const hashLinkToken = (t: string) => createHash('sha256').update(`debut-tg:${t}`).digest('hex');

export const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
