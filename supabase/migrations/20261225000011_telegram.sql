-- Telegram notifications: every in-app notification is also sent to the person's Telegram,
-- if they connected the DÉBUT Workspace bot.

create extension if not exists pg_net;

-- Server-only settings (no API access): the app's public address for the notification hook.
create table public.app_settings (
  key   text primary key,
  value text not null
);
alter table public.app_settings enable row level security;
alter table public.app_settings force row level security;
revoke all on public.app_settings from anon, authenticated;
grant all on public.app_settings to service_role;
insert into public.app_settings(key, value) values ('site_url', 'https://debut-workspace-jbz4.vercel.app')
on conflict (key) do nothing;

-- Who is connected. A person sees only their own row; chat ids are never visible to others.
create table public.telegram_links (
  user_id     uuid primary key references public.profiles(id) on delete cascade,
  chat_id     bigint not null unique,
  tg_username text,
  linked_at   timestamptz not null default now()
);
alter table public.telegram_links enable row level security;
alter table public.telegram_links force row level security;
create policy telegram_links_own_select on public.telegram_links for select to authenticated using (user_id = auth.uid());
create policy telegram_links_own_delete on public.telegram_links for delete to authenticated using (user_id = auth.uid());
grant select, delete on public.telegram_links to authenticated;
grant all on public.telegram_links to service_role;

-- Short-lived one-time tokens behind the "Подключить Telegram" button (hash only). Server-only.
create table public.telegram_link_tokens (
  token_hash text primary key,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  expires_at timestamptz not null default now() + interval '15 minutes',
  used_at    timestamptz
);
alter table public.telegram_link_tokens enable row level security;
alter table public.telegram_link_tokens force row level security;
revoke all on public.telegram_link_tokens from anon, authenticated;
grant all on public.telegram_link_tokens to service_role;

-- Each notification is delivered to Telegram at most once.
alter table public.notifications add column telegram_sent_at timestamptz;

-- After a notification is written, ask the app to deliver it (only for people with Telegram connected).
-- The hook carries just the id; the app looks the notification up itself and sends it once,
-- so calling the hook from anywhere else can't send anything new.
create or replace function public.notifications_to_telegram() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_url text;
begin
  if not exists (select 1 from telegram_links where user_id = new.user_id) then return new; end if;
  select value into v_url from app_settings where key = 'site_url';
  if v_url is null then return new; end if;
  begin
    perform net.http_post(
      url     := v_url || '/api/telegram/notify',
      body    := jsonb_build_object('id', new.id),
      headers := jsonb_build_object('Content-Type', 'application/json'),
      timeout_milliseconds := 5000
    );
  exception when others then
    raise warning 'telegram hook failed: %', sqlerrm;  -- never block the notification itself
  end;
  return new;
end $$;
revoke execute on function public.notifications_to_telegram() from public, anon, authenticated;

create trigger notifications_to_telegram after insert on public.notifications
  for each row execute function public.notifications_to_telegram();

-- Wording: names aren't declined in Russian here, so «Автор: Милена» instead of «(от Милена)».
create or replace function public.tasks_after_write() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_edit jsonb := '{}'::jsonb;
  v_who  text  := actor_name();
  v_uid  uuid;
begin
  if tg_op = 'INSERT' then
    perform log_activity(new.workspace_id, 'task.created', 'task', new.id, new.title, new.project_id,
      jsonb_build_object('assignee_id', new.assignee_id, 'status', new.status, 'due_date', new.due_date));
    if new.assignee_id is null then
      for v_uid in select user_id from workspace_members where workspace_id = new.workspace_id and is_active loop
        perform notify_user(new.workspace_id, v_uid, 'task_pool', 'Новая общая задача: «' || new.title || '» — можно взять', 'task', new.id);
      end loop;
    else
      perform notify_user(new.workspace_id, new.assignee_id, 'task_assigned',
        'Вам новая задача: «' || new.title || '». Автор: ' || v_who, 'task', new.id);
    end if;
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
      '«' || new.title || '» → ' || status_ru(new.status) || ' (' || v_who || ')', 'task', new.id);
    if new.assignee_id is distinct from new.created_by then
      perform notify_user(new.workspace_id, new.assignee_id, 'task_status',
        '«' || new.title || '» → ' || status_ru(new.status) || ' (' || v_who || ')', 'task', new.id);
    end if;
  end if;

  if new.assignee_id is distinct from old.assignee_id then
    if old.assignee_id is null and new.assignee_id = auth.uid() then
      perform log_activity(new.workspace_id, 'task.claimed', 'task', new.id, new.title, new.project_id);
      perform notify_user(new.workspace_id, new.created_by, 'task_claimed',
        v_who || ' берёт общую задачу «' || new.title || '»', 'task', new.id);
    elsif new.assignee_id is null then
      perform log_activity(new.workspace_id, 'task.released', 'task', new.id, new.title, new.project_id,
        jsonb_build_object('from', old.assignee_id));
      perform notify_user(new.workspace_id, new.created_by, 'task_released',
        '«' || new.title || '» вернулась в общие задачи (' || v_who || ')', 'task', new.id);
    else
      perform log_activity(new.workspace_id, 'task.reassigned', 'task', new.id, new.title, new.project_id,
        jsonb_build_object('from', old.assignee_id, 'to', new.assignee_id));
      perform notify_user(new.workspace_id, new.assignee_id, 'task_assigned',
        'Вам новая задача: «' || new.title || '». Автор: ' || v_who, 'task', new.id);
      perform notify_user(new.workspace_id, old.assignee_id, 'task_reassigned',
        '«' || new.title || '» передана другому человеку (' || v_who || ')', 'task', new.id);
    end if;
  end if;

  if new.due_date <> old.due_date then
    perform log_activity(new.workspace_id, 'task.deadline_changed', 'task', new.id, new.title, new.project_id,
      jsonb_build_object('from', old.due_date, 'to', new.due_date));
    perform notify_user(new.workspace_id, new.assignee_id, 'task_deadline',
      'Новый срок «' || new.title || '»: ' || to_char(new.due_date, 'DD.MM') || ' (' || v_who || ')', 'task', new.id);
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


create or replace function public.leads_after_write() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    perform log_activity(new.workspace_id, 'lead.created', 'lead', new.id, new.name);
    perform notify_user(new.workspace_id, new.assigned_to, 'lead_assigned', 'Вам новый лид: ' || new.name || '. Назначил(а): ' || actor_name(), 'lead', new.id);
  else
    if new.status <> old.status then
      perform log_activity(new.workspace_id, 'lead.status_changed', 'lead', new.id, new.name, null,
        jsonb_build_object('from', old.status, 'to', new.status));
    end if;
    if new.assigned_to is distinct from old.assigned_to then
      perform notify_user(new.workspace_id, new.assigned_to, 'lead_assigned', 'Вам новый лид: ' || new.name || '. Назначил(а): ' || actor_name(), 'lead', new.id);
    end if;
  end if;
  return new;
end $$;


revoke execute on function public.tasks_after_write() from public, anon, authenticated;
revoke execute on function public.leads_after_write() from public, anon, authenticated;
