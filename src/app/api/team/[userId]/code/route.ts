import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/workspace';
import { createAdminClient } from '@/lib/supabase/admin';
import { issueAccessCode } from '@/lib/issue-code';
import { siteUrl } from '@/lib/telegram';

/** New one-time code for an existing code-login member. Restores access if it was revoked. */
export async function POST(request: Request, { params }: { params: { userId: string } }) {
  const ctx = await requireAdmin();
  if (ctx instanceof NextResponse) return ctx;
  const admin = createAdminClient();

  const { data: member } = await admin
    .from('workspace_members')
    .select('user_id, profiles!inner(auth_kind, full_name)')
    .eq('workspace_id', ctx.workspaceId)
    .eq('user_id', params.userId)
    .maybeSingle();
  if (!member) return NextResponse.json({ error: 'Человек не найден.' }, { status: 404 });
  const profile = member.profiles as unknown as { auth_kind: string; full_name: string };
  if (profile.auth_kind !== 'code') {
    return NextResponse.json({ error: 'Этот аккаунт входит по почте и приложению-аутентификатору.' }, { status: 400 });
  }

  const { error: unbanError } = await admin.auth.admin.updateUserById(params.userId, { ban_duration: 'none' });
  if (unbanError) return NextResponse.json({ error: 'Не получилось вернуть вход этому аккаунту.' }, { status: 500 });
  await admin.from('workspace_members').update({ is_active: true })
    .eq('workspace_id', ctx.workspaceId).eq('user_id', params.userId);

  try {
    const invite = await issueAccessCode(admin, ctx.workspaceId, params.userId, ctx.userId, siteUrl(request));
    return NextResponse.json({ userId: params.userId, fullName: profile.full_name, ...invite });
  } catch (e) {
    console.error('issueAccessCode failed', e);
    return NextResponse.json({ error: 'Не получилось выдать новый код.' }, { status: 500 });
  }
}
