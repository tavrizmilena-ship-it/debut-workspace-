-- DÉBUT Workspace — server-side logic: integrity, audit log, notifications, onboarding.
-- Activity and notifications are written here (not by the browser) so history can't be skipped or faked.

alter table public.profiles add column notification_prefs jsonb not null default '{}'::jsonb;

-- ───────────────────────────── Helpers ─────────────────────────────
create or replace function public.log_activity(
  p_ws uuid, p_action text, p_entity_type text, p_entity_id uuid,
  p_title text default null, p_project uuid default null, p_changes jsonb default '{}'::jsonb
) returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into public.activity_logs(workspace_id, actor_id, action, entity_type, entity_id, entity_title, project_id, changes)
  values (p_ws, auth.uid(), p_action, p_entity_type, p_entity_id, p_title, p_project, coalesce(p_changes, '{}'::jsonb));
end $$;

-- Sends one in-app notification unless the recipient is the person acting, isn't an active member,
-- or turned that notification type off.
create or replace function public.notify_user(
  p_ws uuid, p_user uuid, p_type text, p_title text, p_entity_type text, p_entity_id uuid
) returns void
language plpgsql security definer set search_path = public as $$
declare v_on boolean;
begin
  if p_user is null or p_user = auth.uid() then return; end if;
  if not exists (select 1 from workspace_members where workspace_id = p_ws and user_id = p_user and is_active) then
    return;
  end if;
  select coalesce((notification_prefs ->> p_type)::boolean, true) into v_on from profiles where id = p_user;
  if not coalesce(v_on, true) then return; end if;
  insert into notifications(workspace_id, user_id, actor_id, type, title, entity_type, entity_id)
  values (p_ws, p_user, auth.uid(), p_type, p_title, p_entity_type, p_entity_id)
  on conflict do nothing;
end $$;

create or replace function public.actor_name() returns text
language sql stable security definer set search_path = public as $$
  select coalesce(nullif(split_part(full_name, ' ', 1), ''), 'Someone') from profiles where id = auth.uid();
$$;

-- ───────────────────────────── workspace_id inheritance for child rows ─────────────────────────────
create or replace function public.inherit_ws_from_task() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  select workspace_id into new.workspace_id from tasks where id = new.task_id;
  if new.workspace_id is null then raise exception 'Task not found'; end if;
  return new;
end $$;

create trigger task_assignees_ws before insert on public.task_assignees       for each row execute function public.inherit_ws_from_task();
create trigger task_tags_ws      before insert on public.task_tags            for each row execute function public.inherit_ws_from_task();
create trigger checklist_ws      before insert on public.task_checklist_items for each row execute function public.inherit_ws_from_task();
create trigger comments_ws       before insert on public.task_comments        for each row execute function public.inherit_ws_from_task();
create trigger attachments_ws    before insert on public.task_attachments     for each row execute function public.inherit_ws_from_task();

create or replace function public.inherit_ws_from_project() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  select workspace_id into new.workspace_id from projects where id = new.project_id;
  if new.workspace_id is null then raise exception 'Project not found'; end if;
  return new;
end $$;
create trigger project_members_ws before insert on public.project_members for each row execute function public.inherit_ws_from_project();

create or replace function public.inherit_ws_from_event() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  select workspace_id into new.workspace_id from calendar_events where id = new.event_id;
  if new.workspace_id is null then raise exception 'Event not found'; end if;
  return new;
end $$;
create trigger event_participants_ws before insert on public.calendar_event_participants for each row execute function public.inherit_ws_from_event();

create or replace function public.inherit_ws_from_club_member() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  select workspace_id into new.workspace_id from club_members where id = new.club_member_id;
  if new.workspace_id is null then raise exception 'Club member not found'; end if;
  return new;
end $$;
create trigger payments_ws before insert on public.membership_payments for each row execute function public.inherit_ws_from_club_member();

-- ───────────────────────────── Tasks: integrity ─────────────────────────────
create or replace function public.tasks_before_write() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid();
begin
  -- references must live in the same workspace
  if new.project_id is not null and not exists (select 1 from projects where id = new.project_id and workspace_id = new.workspace_id) then
    raise exception 'Project belongs to another workspace';
  end if;
  if new.category_id is not null and not exists (select 1 from categories where id = new.category_id and workspace_id = new.workspace_id) then
    raise exception 'Category belongs to another workspace';
  end if;
  if not exists (select 1 from workspace_members where workspace_id = new.workspace_id and user_id = new.assignee_id and is_active) then
    raise exception 'Assignee is not an active member of this workspace';
  end if;
  new.title := btrim(new.title);

  if tg_op = 'INSERT' then
    if v_uid is not null then new.created_by := v_uid; end if;
    new.updated_by := coalesce(v_uid, new.created_by);
    new.version := 1;
    new.completed_at := case when new.status = 'done' then now() end;
    return new;
  end if;

  -- UPDATE
  if new.workspace_id <> old.workspace_id then raise exception 'Tasks cannot move between workspaces'; end if;
  new.created_by := old.created_by;
  new.created_at := old.created_at;
  -- Team members may only move their tasks between statuses; everything else is for admins.
  if v_uid is not null and not is_workspace_admin(old.workspace_id) then
    if (new.title, new.description, new.project_id, new.category_id, new.priority, new.due_date,
        new.assignee_id, new.archived_at)
       is distinct from
       (old.title, old.description, old.project_id, old.category_id, old.priority, old.due_date,
        old.assignee_id, old.archived_at) then
      raise exception 'Only admins can change task details. You can change the status.';
    end if;
  end if;
  new.version    := old.version + 1;
  new.updated_at := now();
  new.updated_by := coalesce(v_uid, old.updated_by);
  if new.status = 'done' and old.status <> 'done' then new.completed_at := now();
  elsif new.status <> 'done' then new.completed_at := null;
  end if;
  return new;
end $$;

create trigger tasks_before_write before insert or update on public.tasks
  for each row execute function public.tasks_before_write();

-- ───────────────────────────── Tasks: audit + notifications ─────────────────────────────
create or replace function public.tasks_after_write() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_edit jsonb := '{}'::jsonb;
  v_who  text  := actor_name();
begin
  if tg_op = 'INSERT' then
    perform log_activity(new.workspace_id, 'task.created', 'task', new.id, new.title, new.project_id,
      jsonb_build_object('assignee_id', new.assignee_id, 'status', new.status, 'due_date', new.due_date));
    perform notify_user(new.workspace_id, new.assignee_id, 'task_assigned',
      v_who || ' assigned you: ' || new.title, 'task', new.id);
    return new;
  end if;

  if new.archived_at is distinct from old.archived_at then
    perform log_activity(new.workspace_id, case when new.archived_at is null then 'task.restored' else 'task.archived' end,
      'task', new.id, new.title, new.project_id);
  end if;

  if new.status <> old.status then
    perform log_activity(new.workspace_id, case when new.status = 'done' then 'task.completed' else 'task.status_changed' end,
      'task', new.id, new.title, new.project_id, jsonb_build_object('from', old.status, 'to', new.status));
    perform notify_user(new.workspace_id, new.created_by, 'task_status',
      v_who || ' moved "' || new.title || '" to ' || replace(new.status::text, '_', ' '), 'task', new.id);
    if new.assignee_id <> new.created_by then
      perform notify_user(new.workspace_id, new.assignee_id, 'task_status',
        v_who || ' moved "' || new.title || '" to ' || replace(new.status::text, '_', ' '), 'task', new.id);
    end if;
  end if;

  if new.assignee_id <> old.assignee_id then
    perform log_activity(new.workspace_id, 'task.reassigned', 'task', new.id, new.title, new.project_id,
      jsonb_build_object('from', old.assignee_id, 'to', new.assignee_id));
    perform notify_user(new.workspace_id, new.assignee_id, 'task_assigned', v_who || ' assigned you: ' || new.title, 'task', new.id);
    perform notify_user(new.workspace_id, old.assignee_id, 'task_reassigned', v_who || ' reassigned "' || new.title || '" to someone else', 'task', new.id);
  end if;

  if new.due_date <> old.due_date then
    perform log_activity(new.workspace_id, 'task.deadline_changed', 'task', new.id, new.title, new.project_id,
      jsonb_build_object('from', old.due_date, 'to', new.due_date));
    perform notify_user(new.workspace_id, new.assignee_id, 'task_deadline',
      v_who || ' moved the deadline of "' || new.title || '" to ' || to_char(new.due_date, 'DD Mon'), 'task', new.id);
    -- a fresh deadline means a fresh overdue warning later
    delete from notifications where type = 'task_overdue' and entity_id = new.id;
  end if;

  if new.priority <> old.priority then
    perform log_activity(new.workspace_id, 'task.priority_changed', 'task', new.id, new.title, new.project_id,
      jsonb_build_object('from', old.priority, 'to', new.priority));
  end if;

  if new.title <> old.title then v_edit := v_edit || jsonb_build_object('title', jsonb_build_object('from', old.title, 'to', new.title)); end if;
  if new.description is distinct from old.description then v_edit := v_edit || jsonb_build_object('description', true); end if;
  if new.project_id  is distinct from old.project_id  then v_edit := v_edit || jsonb_build_object('project', jsonb_build_object('from', old.project_id, 'to', new.project_id)); end if;
  if new.category_id is distinct from old.category_id then v_edit := v_edit || jsonb_build_object('category', true); end if;
  if v_edit <> '{}'::jsonb then
    perform log_activity(new.workspace_id, 'task.edited', 'task', new.id, new.title, new.project_id, v_edit);
  end if;
  return new;
end $$;

create trigger tasks_after_write after insert or update on public.tasks
  for each row execute function public.tasks_after_write();

-- Collaborators get told when they're added.
create or replace function public.task_assignees_after_insert() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_title text;
begin
  select title into v_title from tasks where id = new.task_id;
  perform notify_user(new.workspace_id, new.user_id, 'task_assigned',
    actor_name() || ' added you as a collaborator on "' || v_title || '"', 'task', new.task_id);
  return new;
end $$;
create trigger task_assignees_notify after insert on public.task_assignees
  for each row execute function public.task_assignees_after_insert();

-- ───────────────────────────── Comments ─────────────────────────────
create or replace function public.comments_before_update() returns trigger
language plpgsql as $$
begin
  new.task_id := old.task_id; new.author_id := old.author_id;
  new.workspace_id := old.workspace_id; new.created_at := old.created_at;
  if new.body <> old.body then new.edited_at := now(); end if;
  return new;
end $$;
create trigger comments_before_update before update on public.task_comments
  for each row execute function public.comments_before_update();

create or replace function public.comments_after_insert() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  t record;
  v_who text := actor_name();
  v_uid uuid;
begin
  select id, title, project_id, assignee_id, created_by into t from tasks where id = new.task_id;
  perform log_activity(new.workspace_id, 'comment.created', 'task', t.id, t.title, t.project_id,
    jsonb_build_object('comment_id', new.id, 'excerpt', left(new.body, 140)));

  -- mentions first (they get the more specific notice)
  foreach v_uid in array coalesce(new.mentions, '{}') loop
    perform notify_user(new.workspace_id, v_uid, 'mention', v_who || ' mentioned you on "' || t.title || '"', 'task', t.id);
  end loop;

  for v_uid in
    select distinct u from (
      select t.assignee_id as u union select t.created_by
      union select user_id from task_assignees where task_id = t.id
    ) s where u is not null and not (u = any(coalesce(new.mentions, '{}')))
  loop
    perform notify_user(new.workspace_id, v_uid, 'task_comment', v_who || ' commented on "' || t.title || '"', 'task', t.id);
  end loop;
  return new;
end $$;
create trigger comments_after_insert after insert on public.task_comments
  for each row execute function public.comments_after_insert();

-- Comment authors are always the signed-in user.
create or replace function public.comments_before_insert() returns trigger
language plpgsql as $$
begin
  if auth.uid() is not null then new.author_id := auth.uid(); end if;
  new.body := btrim(new.body);
  return new;
end $$;
create trigger comments_before_insert before insert on public.task_comments
  for each row execute function public.comments_before_insert();

-- ───────────────────────────── Checklist ─────────────────────────────
create or replace function public.checklist_before_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.task_id := old.task_id; new.workspace_id := old.workspace_id;
  if auth.uid() is not null and not is_workspace_admin(old.workspace_id)
     and (new.title, new.position) is distinct from (old.title, old.position) then
    raise exception 'Only admins can edit checklist items. You can tick them off.';
  end if;
  return new;
end $$;
create trigger checklist_before_update before update on public.task_checklist_items
  for each row execute function public.checklist_before_update();

create or replace function public.checklist_after_update() returns trigger
language plpgsql security definer set search_path = public as $$
declare t record;
begin
  if new.is_done and not old.is_done
     and not exists (select 1 from task_checklist_items where task_id = new.task_id and not is_done) then
    select id, title, project_id into t from tasks where id = new.task_id;
    perform log_activity(new.workspace_id, 'checklist.completed', 'task', t.id, t.title, t.project_id);
  end if;
  return new;
end $$;
create trigger checklist_after_update after update on public.task_checklist_items
  for each row execute function public.checklist_after_update();

-- ───────────────────────────── Projects ─────────────────────────────
create or replace function public.projects_after_write() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    perform log_activity(new.workspace_id, 'project.created', 'project', new.id, new.name, new.id);
  elsif new.status <> old.status or new.archived_at is distinct from old.archived_at then
    perform log_activity(new.workspace_id, 'project.status_changed', 'project', new.id, new.name, new.id,
      jsonb_build_object('from', old.status, 'to', new.status));
  elsif new.name <> old.name or new.description is distinct from old.description or new.color <> old.color then
    perform log_activity(new.workspace_id, 'project.updated', 'project', new.id, new.name, new.id);
  end if;
  return new;
end $$;
create trigger projects_after_write after insert or update on public.projects
  for each row execute function public.projects_after_write();

create or replace function public.projects_before_insert() returns trigger
language plpgsql as $$
begin
  if auth.uid() is not null then new.created_by := auth.uid(); end if;
  return new;
end $$;
create trigger projects_before_insert before insert on public.projects
  for each row execute function public.projects_before_insert();

-- ───────────────────────────── Calendar ─────────────────────────────
create or replace function public.events_after_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform log_activity(new.workspace_id, 'event.created', 'event', new.id, new.title, new.project_id,
    jsonb_build_object('starts_at', new.starts_at, 'type', new.event_type));
  return new;
end $$;
create trigger events_after_insert after insert on public.calendar_events
  for each row execute function public.events_after_insert();

create or replace function public.event_participants_after_insert() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_title text;
begin
  select title into v_title from calendar_events where id = new.event_id;
  perform notify_user(new.workspace_id, new.user_id, 'event_invited',
    actor_name() || ' added you to "' || v_title || '"', 'event', new.event_id);
  return new;
end $$;
create trigger event_participants_notify after insert on public.calendar_event_participants
  for each row execute function public.event_participants_after_insert();

-- ───────────────────────────── CRM ─────────────────────────────
create or replace function public.club_members_after_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform log_activity(new.workspace_id, 'club_member.created', 'club_member', new.id, new.full_name);
  return new;
end $$;
create trigger club_members_after_insert after insert on public.club_members
  for each row execute function public.club_members_after_insert();

-- Registering a payment updates the member's payment fields in the same transaction.
create or replace function public.payments_after_insert() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_name text;
begin
  update club_members set
    last_payment_date   = greatest(coalesce(last_payment_date, new.paid_on), new.paid_on),
    last_payment_amount = case when last_payment_date is null or new.paid_on >= last_payment_date then new.amount else last_payment_amount end,
    next_payment_date   = coalesce(new.next_payment_date, next_payment_date),
    status              = case when status in ('payment_due') then 'active' else status end
  where id = new.club_member_id
  returning full_name into v_name;
  perform log_activity(new.workspace_id, 'payment.registered', 'club_member', new.club_member_id, v_name, null,
    jsonb_build_object('amount', new.amount, 'paid_on', new.paid_on, 'next_payment_date', new.next_payment_date));
  return new;
end $$;
create trigger payments_after_insert after insert on public.membership_payments
  for each row execute function public.payments_after_insert();

create or replace function public.leads_after_write() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    perform log_activity(new.workspace_id, 'lead.created', 'lead', new.id, new.name);
    perform notify_user(new.workspace_id, new.assigned_to, 'lead_assigned', actor_name() || ' assigned you a lead: ' || new.name, 'lead', new.id);
  else
    if new.status <> old.status then
      perform log_activity(new.workspace_id, 'lead.status_changed', 'lead', new.id, new.name, null,
        jsonb_build_object('from', old.status, 'to', new.status));
    end if;
    if new.assigned_to is distinct from old.assigned_to then
      perform notify_user(new.workspace_id, new.assigned_to, 'lead_assigned', actor_name() || ' assigned you a lead: ' || new.name, 'lead', new.id);
    end if;
  end if;
  return new;
end $$;
create trigger leads_after_write after insert or update on public.leads
  for each row execute function public.leads_after_write();

-- Converts a lead into a club member exactly once (unique index on converted_from_lead_id).
create or replace function public.convert_lead(p_lead uuid, p_join_date date default current_date) returns uuid
language plpgsql security invoker set search_path = public as $$
declare l record; v_member uuid;
begin
  select * into l from leads where id = p_lead for update;
  if not found then raise exception 'Lead not found'; end if;
  if l.club_member_id is not null then return l.club_member_id; end if;
  insert into club_members(workspace_id, full_name, contact, telegram, join_date, notes, converted_from_lead_id)
  values (l.workspace_id, l.name, l.contact, l.telegram, p_join_date, l.notes, l.id)
  returning id into v_member;
  update leads set status = 'joined', club_member_id = v_member where id = p_lead;
  return v_member;
end $$;

-- ───────────────────────────── Membership safety ─────────────────────────────
create or replace function public.protect_last_admin() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_ws uuid := coalesce(old.workspace_id, new.workspace_id);
begin
  if old.role = 'admin' and old.is_active and (
       tg_op = 'DELETE' or new.role <> 'admin' or not new.is_active) then
    if not exists (select 1 from workspace_members
                   where workspace_id = v_ws and role = 'admin' and is_active and user_id <> old.user_id) then
      raise exception 'A workspace needs at least one admin';
    end if;
  end if;
  return coalesce(new, old);
end $$;
create trigger workspace_members_protect_admin before update or delete on public.workspace_members
  for each row execute function public.protect_last_admin();

-- ───────────────────────────── Onboarding ─────────────────────────────
-- New auth user → profile + membership.
-- Team members are created by the server with app_metadata {auth_kind:'code', workspace_id, role}.
-- app_metadata can only be written with the secret key, so a user can never grant themselves a role.
-- Admins are email accounts created in the Supabase dashboard whose email is on admin_allowlist.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_kind text := coalesce(new.raw_app_meta_data ->> 'auth_kind', 'email');
  v_ws   uuid := nullif(new.raw_app_meta_data ->> 'workspace_id', '')::uuid;
  v_role public.workspace_role := coalesce(nullif(new.raw_app_meta_data ->> 'role', ''), 'member')::public.workspace_role;
  v_name text := coalesce(nullif(new.raw_user_meta_data ->> 'full_name', ''), split_part(coalesce(new.email, 'member'), '@', 1));
begin
  insert into profiles(id, email, auth_kind, full_name)
  values (new.id, case when v_kind = 'email' then new.email end, v_kind, v_name)
  on conflict (id) do nothing;

  if v_ws is not null then
    insert into workspace_members(workspace_id, user_id, role) values (v_ws, new.id, v_role)
    on conflict (workspace_id, user_id) do nothing;
  elsif v_kind = 'email' and exists (select 1 from admin_allowlist where email = lower(new.email)) then
    select id into v_ws from workspaces order by created_at limit 1;
    if v_ws is not null then
      insert into workspace_members(workspace_id, user_id, role) values (v_ws, new.id, 'admin')
      on conflict (workspace_id, user_id) do update set role = 'admin', is_active = true;
    end if;
  end if;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ───────────────────────────── Read models ─────────────────────────────
-- Per-person workload for the dashboard. SECURITY INVOKER: RLS still applies.
create or replace function public.team_workload(p_ws uuid)
returns table(user_id uuid, active bigint, completed bigint, overdue bigint)
language sql stable security invoker set search_path = public as $$
  select m.user_id,
         count(t.id) filter (where t.status <> 'done'),
         count(t.id) filter (where t.status = 'done'),
         count(t.id) filter (where t.status <> 'done' and t.due_date < current_date)
  from workspace_members m
  left join tasks t on t.assignee_id = m.user_id and t.workspace_id = m.workspace_id and t.archived_at is null
  where m.workspace_id = p_ws and m.is_active
  group by m.user_id;
$$;

-- ───────────────────────────── Scheduled reminders ─────────────────────────────
-- Overdue tasks → one notice per task to its assignee. Safe to run as often as you like.
create or replace function public.notify_overdue_tasks() returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  insert into notifications(workspace_id, user_id, type, title, entity_type, entity_id)
  select t.workspace_id, t.assignee_id, 'task_overdue', 'Overdue: ' || t.title, 'task', t.id
  from tasks t
  join profiles p on p.id = t.assignee_id
  where t.archived_at is null and t.status <> 'done' and t.due_date < current_date
    and coalesce((p.notification_prefs ->> 'task_overdue')::boolean, true)
  on conflict do nothing;
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.notify_overdue_tasks() from public, anon, authenticated;

-- ───────────────────────────── Access codes ─────────────────────────────
-- Checks a personal code. Returns the account to sign in, or null if the code is unknown,
-- revoked/replaced, or belongs to a member whose access was revoked.
-- Callable only by the server (secret key / service_role).
create or replace function public.redeem_access_code(p_hash text, p_user_agent text default null)
returns uuid
language plpgsql security definer set search_path = public as $$
declare v_user uuid; v_ws uuid;
begin
  update access_codes
     set last_used_at = now(), last_used_user_agent = left(p_user_agent, 300), use_count = use_count + 1
   where code_hash = p_hash and revoked_at is null
  returning user_id, workspace_id into v_user, v_ws;
  if v_user is null then return null; end if;
  if not exists (select 1 from workspace_members where workspace_id = v_ws and user_id = v_user and is_active) then
    return null;
  end if;
  insert into activity_logs(workspace_id, actor_id, action, entity_type, entity_id, entity_title)
  select v_ws, v_user, 'member.signed_in', 'member', v_user, full_name from profiles where id = v_user;
  return v_user;
end $$;
revoke execute on function public.redeem_access_code(text, text) from public, anon, authenticated;
