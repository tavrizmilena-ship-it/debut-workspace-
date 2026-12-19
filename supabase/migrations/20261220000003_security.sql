-- DÉBUT Workspace — Row Level Security, grants, Realtime.
-- Rule of thumb: every active member can SEE everything in their workspace;
-- writes are limited to the people the brief names; admin powers need an MFA-verified session.

-- Nothing in public is for signed-out visitors.
revoke all on all tables    in schema public from anon;
revoke all on all functions in schema public from anon;
revoke all on all sequences in schema public from anon;
alter default privileges in schema public revoke all on tables    from anon;
alter default privileges in schema public revoke all on functions from anon;

do $$
declare t text;
begin
  foreach t in array array[
    'profiles','workspaces','workspace_members','access_codes','admin_allowlist','projects','project_members',
    'categories','tags','tasks','task_assignees','task_tags','task_checklist_items','task_comments',
    'task_attachments','calendar_events','calendar_event_participants','lead_sources','club_members',
    'membership_payments','leads','notifications','activity_logs'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
  end loop;
end $$;

-- ── profiles
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.shares_workspace_with(id));
create policy profiles_update_self on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());
-- users may change their name/avatar/preferences, not how they log in
revoke update on public.profiles from authenticated;
grant update (full_name, avatar_url, notification_prefs) on public.profiles to authenticated;

-- ── workspaces
create policy workspaces_select on public.workspaces for select to authenticated
  using (public.is_workspace_member(id));
create policy workspaces_update on public.workspaces for update to authenticated
  using (public.is_workspace_admin(id)) with check (public.is_workspace_admin(id));

-- ── workspace_members (inserts happen in the new-user trigger / server)
create policy members_select on public.workspace_members for select to authenticated
  using (public.is_workspace_member(workspace_id) or user_id = auth.uid());
create policy members_update on public.workspace_members for update to authenticated
  using (public.is_workspace_admin(workspace_id)) with check (public.is_workspace_admin(workspace_id));
create policy members_delete on public.workspace_members for delete to authenticated
  using (public.is_workspace_admin(workspace_id));

-- ── access_codes: admins see metadata; the hash column is never exposed to the browser
create policy access_codes_admin_select on public.access_codes for select to authenticated
  using (public.is_workspace_admin(workspace_id));
revoke all on public.access_codes from authenticated;
grant select (id, workspace_id, user_id, created_by, created_at, last_used_at, last_used_user_agent, use_count, revoked_at)
  on public.access_codes to authenticated;
revoke all on public.admin_allowlist from authenticated;  -- no policies: dashboard only

-- ── projects (members see all; admins manage — per brief "Admin: manage projects")
create policy projects_select on public.projects for select to authenticated
  using (public.is_workspace_member(workspace_id));
create policy projects_insert on public.projects for insert to authenticated
  with check (public.is_workspace_admin(workspace_id));
create policy projects_update on public.projects for update to authenticated
  using (public.is_workspace_admin(workspace_id)) with check (public.is_workspace_admin(workspace_id));
create policy projects_delete on public.projects for delete to authenticated
  using (public.is_workspace_admin(workspace_id));

create policy project_members_select on public.project_members for select to authenticated
  using (public.is_workspace_member(workspace_id));
create policy project_members_write on public.project_members for all to authenticated
  using (public.is_workspace_admin(workspace_id))
  with check (exists (select 1 from public.projects p where p.id = project_id and public.is_workspace_admin(p.workspace_id)));

-- ── categories / tags / lead sources: everyone reads, admins edit (Settings)
create policy categories_select on public.categories for select to authenticated using (public.is_workspace_member(workspace_id));
create policy categories_write  on public.categories for all    to authenticated
  using (public.is_workspace_admin(workspace_id)) with check (public.is_workspace_admin(workspace_id));
create policy tags_select on public.tags for select to authenticated using (public.is_workspace_member(workspace_id));
create policy tags_insert on public.tags for insert to authenticated with check (public.is_workspace_member(workspace_id));
create policy tags_admin  on public.tags for delete to authenticated using (public.is_workspace_admin(workspace_id));
create policy lead_sources_select on public.lead_sources for select to authenticated using (public.is_workspace_member(workspace_id));
create policy lead_sources_write  on public.lead_sources for all    to authenticated
  using (public.is_workspace_admin(workspace_id)) with check (public.is_workspace_admin(workspace_id));

-- ── tasks
-- Admins (Milena, Kristina) create, edit, assign, archive and delete.
-- Team members see everything and move the status of tasks they're on (column guard in tasks_before_write).
create or replace function public.is_task_participant(p_task uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from tasks t
    where t.id = p_task and is_workspace_member(t.workspace_id) and (
      t.assignee_id = auth.uid()
      or exists (select 1 from task_assignees a where a.task_id = t.id and a.user_id = auth.uid())
    )
  );
$$;

create policy tasks_select on public.tasks for select to authenticated
  using (public.is_workspace_member(workspace_id));
create policy tasks_insert on public.tasks for insert to authenticated
  with check (public.is_workspace_admin(workspace_id));
create policy tasks_update on public.tasks for update to authenticated
  using (public.is_workspace_admin(workspace_id) or public.is_task_participant(id))
  with check (public.is_workspace_member(workspace_id));
create policy tasks_delete on public.tasks for delete to authenticated
  using (public.is_workspace_admin(workspace_id));

create policy task_assignees_select on public.task_assignees for select to authenticated using (public.is_workspace_member(workspace_id));
create policy task_assignees_write  on public.task_assignees for all to authenticated
  using (public.is_workspace_admin(workspace_id))
  with check (exists (select 1 from public.tasks t where t.id = task_id and public.is_workspace_admin(t.workspace_id)));

create policy task_tags_select on public.task_tags for select to authenticated using (public.is_workspace_member(workspace_id));
create policy task_tags_write  on public.task_tags for all to authenticated
  using (public.is_workspace_admin(workspace_id))
  with check (exists (select 1 from public.tasks t where t.id = task_id and public.is_workspace_admin(t.workspace_id)));

-- checklist: admins write it; people on the task tick items off
create policy checklist_select on public.task_checklist_items for select to authenticated using (public.is_workspace_member(workspace_id));
create policy checklist_insert on public.task_checklist_items for insert to authenticated
  with check (exists (select 1 from public.tasks t where t.id = task_id and public.is_workspace_admin(t.workspace_id)));
create policy checklist_update on public.task_checklist_items for update to authenticated
  using (public.is_workspace_admin(workspace_id) or public.is_task_participant(task_id))
  with check (public.is_workspace_member(workspace_id));
create policy checklist_delete on public.task_checklist_items for delete to authenticated using (public.is_workspace_admin(workspace_id));
revoke update on public.task_checklist_items from authenticated;
grant update (is_done, title, position) on public.task_checklist_items to authenticated;

-- comments: any member comments; you edit/delete your own; admins can delete any
create policy comments_select on public.task_comments for select to authenticated using (public.is_workspace_member(workspace_id));
create policy comments_insert on public.task_comments for insert to authenticated
  with check (author_id = auth.uid() and exists (select 1 from public.tasks t where t.id = task_id and public.is_workspace_member(t.workspace_id)));
create policy comments_update on public.task_comments for update to authenticated
  using (author_id = auth.uid()) with check (author_id = auth.uid());
create policy comments_delete on public.task_comments for delete to authenticated
  using (author_id = auth.uid() or public.is_workspace_admin(workspace_id));

create policy attachments_select on public.task_attachments for select to authenticated using (public.is_workspace_member(workspace_id));
create policy attachments_insert on public.task_attachments for insert to authenticated
  with check (exists (select 1 from public.tasks t where t.id = task_id and public.is_workspace_member(t.workspace_id)));
create policy attachments_delete on public.task_attachments for delete to authenticated
  using (uploaded_by = auth.uid() or public.is_workspace_admin(workspace_id));

-- ── calendar: members create; creator or admin edits
create policy events_select on public.calendar_events for select to authenticated using (public.is_workspace_member(workspace_id));
create policy events_insert on public.calendar_events for insert to authenticated with check (public.is_workspace_member(workspace_id));
create policy events_update on public.calendar_events for update to authenticated
  using (created_by = auth.uid() or public.is_workspace_admin(workspace_id)) with check (public.is_workspace_member(workspace_id));
create policy events_delete on public.calendar_events for delete to authenticated
  using (created_by = auth.uid() or public.is_workspace_admin(workspace_id));
create policy event_participants_select on public.calendar_event_participants for select to authenticated using (public.is_workspace_member(workspace_id));
create policy event_participants_write on public.calendar_event_participants for all to authenticated
  using (exists (select 1 from public.calendar_events e where e.id = event_id and (e.created_by = auth.uid() or public.is_workspace_admin(e.workspace_id))))
  with check (exists (select 1 from public.calendar_events e where e.id = event_id and (e.created_by = auth.uid() or public.is_workspace_admin(e.workspace_id))));

-- ── CRM: everyone in the team reads; club members & payments are admin-managed; leads are team-managed
create policy club_members_select on public.club_members for select to authenticated using (public.is_workspace_member(workspace_id));
create policy club_members_write  on public.club_members for all    to authenticated
  using (public.is_workspace_admin(workspace_id)) with check (public.is_workspace_admin(workspace_id));
create policy payments_select on public.membership_payments for select to authenticated using (public.is_workspace_member(workspace_id));
create policy payments_insert on public.membership_payments for insert to authenticated
  with check (exists (select 1 from public.club_members c where c.id = club_member_id and public.is_workspace_admin(c.workspace_id)));
create policy payments_delete on public.membership_payments for delete to authenticated using (public.is_workspace_admin(workspace_id));
create policy leads_select on public.leads for select to authenticated using (public.is_workspace_member(workspace_id));
create policy leads_insert on public.leads for insert to authenticated with check (public.is_workspace_member(workspace_id));
create policy leads_update on public.leads for update to authenticated
  using (public.is_workspace_member(workspace_id)) with check (public.is_workspace_member(workspace_id));
create policy leads_delete on public.leads for delete to authenticated using (public.is_workspace_admin(workspace_id));

-- ── notifications: only your own; written by triggers
create policy notifications_select on public.notifications for select to authenticated using (user_id = auth.uid());
create policy notifications_update on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy notifications_delete on public.notifications for delete to authenticated using (user_id = auth.uid());
revoke insert on public.notifications from authenticated;
revoke update on public.notifications from authenticated;
grant update (read_at) on public.notifications to authenticated;

-- ── activity log: read-only history, written by triggers
create policy activity_select on public.activity_logs for select to authenticated using (public.is_workspace_member(workspace_id));
revoke insert, update, delete on public.activity_logs from authenticated;

-- Internal helpers are not part of the public API.
revoke execute on function public.log_activity(uuid, text, text, uuid, text, uuid, jsonb) from public, authenticated;
revoke execute on function public.notify_user(uuid, uuid, text, text, text, uuid) from public, authenticated;

-- ── Realtime (postgres_changes respects the RLS above for every subscriber)
do $$
declare t text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
  foreach t in array array[
    'tasks','task_assignees','task_checklist_items','task_comments','projects','calendar_events',
    'club_members','membership_payments','leads','activity_logs','notifications','workspace_members','profiles'
  ] loop
    execute format('alter table public.%I replica identity full', t);
    execute format('alter publication supabase_realtime add table public.%I', t);
  end loop;
end $$;

-- ── Storage: private bucket for task attachments, path = <workspace_id>/<task_id>/<file>
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public) values ('task-attachments', 'task-attachments', false)
    on conflict (id) do nothing;
    begin
      execute $p$
        create policy "attachments read"  on storage.objects for select to authenticated
          using (bucket_id = 'task-attachments' and public.is_workspace_member(((storage.foldername(name))[1])::uuid));
        create policy "attachments write" on storage.objects for insert to authenticated
          with check (bucket_id = 'task-attachments' and public.is_workspace_member(((storage.foldername(name))[1])::uuid));
        create policy "attachments delete" on storage.objects for delete to authenticated
          using (bucket_id = 'task-attachments' and (owner = auth.uid() or public.is_workspace_admin(((storage.foldername(name))[1])::uuid)));
      $p$;
    exception when insufficient_privilege or duplicate_object then
      raise notice 'Storage policies not created here (%). Attachments are added in a later phase.', sqlerrm;
    end;
  end if;
end $$;
