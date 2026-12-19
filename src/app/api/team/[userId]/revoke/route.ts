import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/workspace';
import { createAdminClient } from '@/lib/supabase/admin';

/**
 * Revoke access: data access stops at once (RLS checks is_active on every query and Realtime event),
 * sign-in and token refresh are blocked (ban), and the personal code stops working. History stays.
 */
export async function POST(_req: Request, { params }: { params: { userId: string } }) {
  const ctx = await requireAdmin();
  if (ctx instanceof NextResponse) return ctx;
  if (params.userId === ctx.userId) {
    return NextResponse.json({ error: 'You cannot revoke your own access.' }, { status: 400 });
  }
  const admin = createAdminClient();

  const { data: updated, error } = await admin
    .from('workspace_members')
    .update({ is_active: false })
    .eq('workspace_id', ctx.workspaceId)
    .eq('user_id', params.userId)
    .select('user_id');
  if (error) {
    const msg = error.message.includes('at least one admin') ? 'A workspace needs at least one admin.' : 'Could not revoke access.';
    return NextResponse.json({ error: msg }, { status: 400 });
  }
  if (!updated?.length) return NextResponse.json({ error: 'Member not found.' }, { status: 404 });

  await admin.from('access_codes').update({ revoked_at: new Date().toISOString() })
    .eq('user_id', params.userId).is('revoked_at', null);

  const { error: banError } = await admin.auth.admin.updateUserById(params.userId, { ban_duration: '876000h' });
  if (banError) {
    console.error('ban failed', banError);
    return NextResponse.json({ ok: true, warning: 'Access to data is removed, but sign-in could not be blocked. Try again.' });
  }
  return NextResponse.json({ ok: true });
}
