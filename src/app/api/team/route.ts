import { NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { requireAdmin } from '@/lib/workspace';
import { createAdminClient } from '@/lib/supabase/admin';
import { issueAccessCode } from '@/lib/issue-code';
import { siteUrl } from '@/lib/telegram';

/** Admin creates a team member from a name only and gets their personal access code. */
export async function POST(request: Request) {
  const ctx = await requireAdmin();
  if (ctx instanceof NextResponse) return ctx;

  const body = await request.json().catch(() => ({}));
  const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
  if (fullName.length < 1 || fullName.length > 80) {
    return NextResponse.json({ error: 'Введите имя (до 80 символов).' }, { status: 400 });
  }

  const admin = createAdminClient();
  // Internal sign-in identifier only. Nobody sees it and no mail is ever sent to it.
  const { data: created, error } = await admin.auth.admin.createUser({
    email: `${randomUUID()}@members.debut-workspace.invalid`,
    email_confirm: true,
    user_metadata: { full_name: fullName },
    app_metadata: { auth_kind: 'code', workspace_id: ctx.workspaceId, role: 'member' },
  });
  if (error || !created.user) {
    console.error('createUser failed', error);
    return NextResponse.json({ error: 'Не получилось создать аккаунт. Попробуйте ещё раз.' }, { status: 500 });
  }

  // Belt and braces: make sure the new person is in the team even if the database trigger missed the metadata.
  await admin.from('workspace_members')
    .upsert({ workspace_id: ctx.workspaceId, user_id: created.user.id, role: 'member' }, { onConflict: 'workspace_id,user_id', ignoreDuplicates: true });

  try {
    const invite = await issueAccessCode(admin, ctx.workspaceId, created.user.id, ctx.userId, siteUrl(request));
    return NextResponse.json({ userId: created.user.id, fullName, ...invite });
  } catch (e) {
    console.error('issueAccessCode failed', e);
    return NextResponse.json({ error: 'Аккаунт создан, но код не выдан. Нажмите «Новый код».' }, { status: 500 });
  }
}
