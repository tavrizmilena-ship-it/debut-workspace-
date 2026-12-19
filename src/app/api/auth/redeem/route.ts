import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { hashAccessCode, normalizeAccessCode } from '@/lib/access-codes';

const INVALID = 'This code doesn’t work. Check it, or ask Milena or Kristina for a new one.';

export async function POST(request: Request) {
  let body: { code?: unknown };
  try { body = await request.json(); } catch { return NextResponse.json({ error: INVALID }, { status: 400 }); }

  const normalized = typeof body.code === 'string' ? normalizeAccessCode(body.code) : null;
  if (!normalized) return NextResponse.json({ error: INVALID }, { status: 400 });

  const admin = createAdminClient();

  // 1. Consume the code atomically in the database (single use, expiry, revocation, active member).
  const { data: userId, error: redeemError } = await admin.rpc('redeem_access_code', {
    p_hash: hashAccessCode(normalized),
    p_user_agent: request.headers.get('user-agent'),
  });
  if (redeemError) {
    console.error('redeem_access_code failed', redeemError);
    return NextResponse.json({ error: 'Could not check the code right now. Please try again.' }, { status: 500 });
  }
  if (!userId) return NextResponse.json({ error: INVALID }, { status: 400 });

  // 2. Mint a session for that account without sending any email:
  //    generate a magic-link token server-side and verify it immediately into the user's cookies.
  const { data: found, error: userError } = await admin.auth.admin.getUserById(userId as string);
  if (userError || !found.user?.email) {
    console.error('getUserById failed', userError);
    return NextResponse.json({ error: 'Your account could not be loaded. Ask an admin for a new code.' }, { status: 500 });
  }
  const { data: link, error: linkError } = await admin.auth.admin.generateLink({
    type: 'magiclink',
    email: found.user.email,
  });
  if (linkError || !link.properties?.hashed_token) {
    console.error('generateLink failed', linkError);
    return NextResponse.json({ error: 'Could not start your session. Ask an admin for a new code.' }, { status: 500 });
  }

  const supabase = createClient();
  const { error: verifyError } = await supabase.auth.verifyOtp({
    type: 'magiclink',
    token_hash: link.properties.hashed_token,
  });
  if (verifyError) {
    console.error('verifyOtp failed', verifyError);
    return NextResponse.json({ error: 'Could not start your session. Ask an admin for a new code.' }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
