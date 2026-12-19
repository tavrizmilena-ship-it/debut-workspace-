-- Hardening after the Supabase security advisor.
alter function public.set_updated_at()         set search_path = public;
alter function public.comments_before_update() set search_path = public;
alter function public.comments_before_insert() set search_path = public;
alter function public.projects_before_insert() set search_path = public;

-- Nothing is callable through the API by default (PostgreSQL grants EXECUTE to PUBLIC).
revoke execute on all functions in schema public from public, anon, authenticated;
alter default privileges in schema public revoke execute on functions from public;

-- Only what RLS policies and the app actually call.
grant execute on function public.is_workspace_member(uuid)   to authenticated;
grant execute on function public.is_workspace_admin(uuid)    to authenticated;
grant execute on function public.has_admin_role(uuid)        to authenticated;
grant execute on function public.shares_workspace_with(uuid) to authenticated;
grant execute on function public.is_task_participant(uuid)   to authenticated;
grant execute on function public.team_workload(uuid)         to authenticated;
grant execute on function public.convert_lead(uuid, date)    to authenticated;
grant execute on function public.redeem_access_code(text, text) to service_role;
grant execute on function public.notify_overdue_tasks()      to service_role;
