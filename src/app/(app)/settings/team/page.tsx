import { redirect } from 'next/navigation';
import { getContext } from '@/lib/workspace';
import { TeamManager, type TeamRow } from './team-manager';

export default async function TeamPage() {
  const ctx = await getContext();
  if (!ctx) redirect('/join');
  const { data: isAdmin } = await ctx.supabase.rpc('is_workspace_admin', { ws: ctx.workspaceId });
  if (!isAdmin) redirect('/');

  const [{ data: members }, { data: codes }] = await Promise.all([
    ctx.supabase
      .from('workspace_members')
      .select('user_id, role, is_active, joined_at, profiles!inner(full_name, auth_kind, email)')
      .eq('workspace_id', ctx.workspaceId)
      .order('joined_at'),
    ctx.supabase
      .from('access_codes')
      .select('user_id, created_at, last_used_at, revoked_at')
      .eq('workspace_id', ctx.workspaceId)
      .is('revoked_at', null)
      .order('created_at', { ascending: false }),
  ]);

  const rows: TeamRow[] = (members ?? []).map((m) => {
    const p = m.profiles as unknown as { full_name: string; auth_kind: 'code' | 'email'; email: string | null };
    const last = codes?.find((c) => c.user_id === m.user_id) ?? null;
    return {
      userId: m.user_id, name: p.full_name, authKind: p.auth_kind, email: p.email,
      role: m.role, isActive: m.is_active, code: last,
    };
  });

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-8">
      <h1 className="text-2xl font-bold tracking-tight">Команда и доступ</h1>
      <p className="mt-1 text-sm text-ink-muted">
        Добавьте человека по имени и отправьте ему личный код. Код работает, пока вы не закроете доступ или не выдадите новый.
      </p>
      <TeamManager initialRows={rows} currentUserId={ctx.userId} />
    </div>
  );
}
