import 'server-only';
import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export type Ctx = { supabase: ReturnType<typeof createClient>; userId: string; workspaceId: string };

/** The signed-in user's workspace (single-workspace today, schema allows more). */
export async function getContext(): Promise<Ctx | null> {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: membership } = await supabase
    .from('workspace_members')
    .select('workspace_id')
    .eq('user_id', user.id)
    .eq('is_active', true)
    .order('joined_at')
    .limit(1)
    .maybeSingle();
  if (!membership) return null;
  return { supabase, userId: user.id, workspaceId: membership.workspace_id };
}

/**
 * Admin gate for server routes. The database decides (is_workspace_admin also requires an
 * MFA-verified session), so this can't drift from the RLS rules.
 */
export async function requireAdmin(): Promise<Ctx | NextResponse> {
  const ctx = await getContext();
  if (!ctx) return NextResponse.json({ error: 'Нужно войти' }, { status: 401 });
  const { data: ok, error } = await ctx.supabase.rpc('is_workspace_admin', { ws: ctx.workspaceId });
  if (error) return NextResponse.json({ error: 'Не получилось проверить права' }, { status: 500 });
  if (!ok) {
    return NextResponse.json(
      { error: 'Для админских действий подтвердите вход кодом из приложения-аутентификатора.' },
      { status: 403 },
    );
  }
  return ctx;
}
