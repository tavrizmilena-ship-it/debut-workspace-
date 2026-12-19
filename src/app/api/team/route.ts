import { NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { requireAdmin } from '@/lib/workspace';
import { createAdminClient } from '@/lib/supabase/admin';
import { issueAccessCode } from '@/lib/issue-code';

/** Admin creates a team member from a name only and gets their personal access code. */
export async function POST(request: Request) {
  const ctx = await requireAdmin();
  if (ctx instanceof NextResponse) return ctx;

  const body = await request.json().catch(() => ({}));
  const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
  if (fullName.length < 1 || fullName.length > 80) {
    return NextResponse.json({ error: 'Enter a name (up to 80 characters).' }, { status: 400 });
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
    return NextResponse.json({ error: 'Could not create the account. Please try again.' }, { status: 500 });
  }

  try {
    const invite = await issueAccessCode(admin, ctx.workspaceId, created.user.id, ctx.userId);
    return NextResponse.json({ userId: created.user.id, fullName, ...invite });
  } catch (e) {
    console.error('issueAccessCode failed', e);
    return NextResponse.json({ error: 'Account created, but the code could not be issued. Use “New code”.' }, { status: 500 });
  }
}
