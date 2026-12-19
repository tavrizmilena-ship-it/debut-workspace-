-- Explicit table privileges for the API roles. New Supabase projects don't expose tables by default,
-- so each role gets exactly the verbs its RLS policies are written for. RLS still filters every row.
grant usage on schema public to authenticated, service_role;

-- Server (secret key): full access, used only by the invite/code/revoke routes.
grant all on all tables    in schema public to service_role;
grant all on all sequences in schema public to service_role;

-- Start clean for signed-in users, then grant per table.
revoke all on all tables in schema public from authenticated;

grant select                          on public.profiles                    to authenticated;
grant update (full_name, avatar_url, notification_prefs) on public.profiles to authenticated;
grant select, update                  on public.workspaces                  to authenticated;
grant select, update, delete          on public.workspace_members           to authenticated;
grant select (id, workspace_id, user_id, created_by, created_at, last_used_at, last_used_user_agent, use_count, revoked_at)
                                      on public.access_codes                to authenticated;
-- admin_allowlist: nothing (dashboard / SQL editor only)
grant select, insert, update, delete  on public.projects                    to authenticated;
grant select, insert, update, delete  on public.project_members             to authenticated;
grant select, insert, update, delete  on public.categories                  to authenticated;
grant select, insert, delete          on public.tags                        to authenticated;
grant select, insert, update, delete  on public.tasks                       to authenticated;
grant select, insert, update, delete  on public.task_assignees              to authenticated;
grant select, insert, update, delete  on public.task_tags                   to authenticated;
grant select, insert, delete          on public.task_checklist_items        to authenticated;
grant update (is_done, title, position) on public.task_checklist_items      to authenticated;
grant select, insert, update, delete  on public.task_comments               to authenticated;
grant select, insert, delete          on public.task_attachments            to authenticated;
grant select, insert, update, delete  on public.calendar_events             to authenticated;
grant select, insert, update, delete  on public.calendar_event_participants to authenticated;
grant select, insert, update, delete  on public.lead_sources                to authenticated;
grant select, insert, update, delete  on public.club_members                to authenticated;
grant select, insert, delete          on public.membership_payments         to authenticated;
grant select, insert, update, delete  on public.leads                       to authenticated;
grant select, delete                  on public.notifications               to authenticated;
grant update (read_at)                on public.notifications               to authenticated;
grant select                          on public.activity_logs               to authenticated;
