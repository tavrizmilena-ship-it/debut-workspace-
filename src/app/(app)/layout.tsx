import { redirect } from 'next/navigation';
import { getContext } from '@/lib/workspace';
import { createClient } from '@/lib/supabase/server';
import { Sidebar } from '@/components/sidebar';
import { AuthShell } from '@/components/brand';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/join');

  const ctx = await getContext();
  if (!ctx) {
    return (
      <AuthShell subtitle="Ask an admin if you think this is a mistake.">
        <h1 className="text-lg font-bold">No access</h1>
        <p className="mt-1 text-sm text-ink-muted">This account is not an active member of the workspace.</p>
        <form action="/api/auth/signout" method="post" className="mt-5">
          <button className="btn-secondary w-full">Sign out</button>
        </form>
      </AuthShell>
    );
  }

  const [{ data: profile }, { data: isAdminRole }, { data: aal }] = await Promise.all([
    supabase.from('profiles').select('full_name, auth_kind').eq('id', user.id).single(),
    supabase.rpc('has_admin_role', { ws: ctx.workspaceId }),
    supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
  ]);
  // Admins must finish two-step verification before using the app.
  if (isAdminRole && aal?.currentLevel !== 'aal2') redirect('/admin-login');

  return (
    <div className="min-h-dvh lg:flex">
      <Sidebar name={profile?.full_name ?? ''} isAdmin={!!isAdminRole} />
      <main className="flex-1 min-w-0">{children}</main>
    </div>
  );
}
