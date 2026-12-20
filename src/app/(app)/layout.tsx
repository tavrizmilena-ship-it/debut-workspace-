import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { getContext } from '@/lib/workspace';
import { createClient } from '@/lib/supabase/server';
import { Sidebar } from '@/components/sidebar';
import { AuthShell } from '@/components/brand';
import { WorkspaceProvider } from '@/components/workspace-provider';
import { TaskDrawer } from '@/components/tasks/task-drawer';
import { TaskCreateDialog } from '@/components/tasks/task-create-dialog';
import type { Category, Member, Project } from '@/lib/types';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/join');

  const ctx = await getContext();
  if (!ctx) {
    return (
      <AuthShell subtitle="Ask Milena or Kristina if you think this is a mistake.">
        <h1 className="text-lg font-bold">No access</h1>
        <p className="mt-1 text-sm text-ink-muted">This account is not an active member of the workspace.</p>
        <form action="/api/auth/signout" method="post" className="mt-5">
          <button className="btn-secondary w-full">Sign out</button>
        </form>
      </AuthShell>
    );
  }

  const [{ data: isAdminRole }, { data: aal }, { data: memberRows }, { data: projects }, { data: categories }] = await Promise.all([
    supabase.rpc('has_admin_role', { ws: ctx.workspaceId }),
    supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
    supabase.from('workspace_members').select('user_id, role, is_active, profiles!inner(full_name)').eq('workspace_id', ctx.workspaceId),
    supabase.from('projects').select('id, name, color, status, archived_at').eq('workspace_id', ctx.workspaceId).order('created_at'),
    supabase.from('categories').select('id, name, color').eq('workspace_id', ctx.workspaceId).order('name'),
  ]);
  // Admins must finish two-step verification before using the app.
  if (isAdminRole && aal?.currentLevel !== 'aal2') redirect('/admin-login');

  const members: Member[] = (memberRows ?? []).map((m) => ({
    id: m.user_id, role: m.role, isActive: m.is_active,
    name: (m.profiles as unknown as { full_name: string }).full_name,
  }));
  const me = members.find((m) => m.id === user.id)!;

  return (
    <Suspense>
      <WorkspaceProvider initial={{
        me: { id: user.id, name: me?.name ?? '' }, isAdmin: !!isAdminRole, workspaceId: ctx.workspaceId,
        members, projects: (projects ?? []) as Project[], categories: (categories ?? []) as Category[],
      }}>
        <div className="min-h-dvh lg:flex">
          <Sidebar name={me?.name ?? ''} isAdmin={!!isAdminRole} />
          <main className="min-w-0 flex-1">{children}</main>
        </div>
        <TaskDrawer />
        <TaskCreateDialog />
      </WorkspaceProvider>
    </Suspense>
  );
}
