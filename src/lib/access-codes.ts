import 'server-only';
import { createHash, randomInt } from 'node:crypto';

// No 0/O, 1/I/L: codes are often read aloud or retyped from a phone.
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const LENGTH = 16; // 31^16 ≈ 2^79 — not guessable, so no shared rate-limit store is required.

export function generateAccessCode(): string {
  let raw = '';
  for (let i = 0; i < LENGTH; i++) raw += ALPHABET[randomInt(ALPHABET.length)];
  return raw.match(/.{4}/g)!.join('-');
}

/** Accepts "k7qm 2xpa-9rtd wh4c", a full join link, etc. Returns null if it can't be a code. */
export function normalizeAccessCode(input: string): string | null {
  const afterHash = input.includes('#') ? input.slice(input.lastIndexOf('#') + 1) : input;
  const cleaned = afterHash.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (cleaned.length !== LENGTH) return null;
  for (const ch of cleaned) if (!ALPHABET.includes(ch)) return null;
  return cleaned;
}

export function hashAccessCode(normalized: string): string {
  return createHash('sha256').update(`debut-access:${normalized}`).digest('hex');
}

export function joinUrl(code: string, origin?: string): string {
  const base = (origin ?? process.env.NEXT_PUBLIC_SITE_URL ?? '').replace(/\/$/, '');
  return `${base}/join#${code}`;
}
