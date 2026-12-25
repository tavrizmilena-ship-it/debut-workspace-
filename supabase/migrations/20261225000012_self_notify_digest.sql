-- Self-notifications (a task you give yourself or take from the pool still reaches your Telegram)
-- and a daily morning digest of overdue / today / tomorrow tasks.

-- notify_user gains p_self: when true, the person acting is notified too. Such notices arrive already
-- read in the app (you know what you just did) but still go to Telegram.
drop function if exists public.notify_user(uuid, uuid, text, text, text, uuid);
create or replace function public.notify_user(
  p_ws uuid, p_user uuid, p_type text, p_title text, p_entity_type text, p_entity_id uuid, p_self boolean default false
) returns void
language plpgsql security definer set search_path = public as $$
declare v_on boolean; v_is_self boolean := (p_user = auth.uid());
begin
  if p_user is null or (v_is_self and not p_self) then return; end if;
  if not exists (select 1 from workspace_members where workspace_id = p_ws and user_id = p_user and is_active) then
    return;
  end if;
  select coalesce((notification_prefs ->> p_type)::boolean, true) into v_on from profiles where id = p_user;
  if not coalesce(v_on, true) then return; end if;
  insert into notifications(workspace_id, user_id, actor_id, type, title, entity_type, entity_id, read_at)
  values (p_ws, p_user, auth.uid(), p_type, p_title, p_entity_type, p_entity_id, case when v_is_self then now() end)
  on conflict do nothing;
end $$;
revoke execute on function public.notify_user(uuid, uuid, text, text, text, uuid, boolean) from public, anon, authenticated;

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
    elsif new.assignee_id = auth.uid() then
      perform notify_user(new.workspace_id, new.assignee_id, 'task_self',
        'Новая задача для вас: «' || new.title || '»' || coalesce(', срок ' || to_char(new.due_date, 'DD.MM'), ''), 'task', new.id, true);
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
      perform notify_user(new.workspace_id, new.assignee_id, 'task_self',
        'Вы взяли задачу «' || new.title || '»' || coalesce(', срок ' || to_char(new.due_date, 'DD.MM'), ''), 'task', new.id, true);
    elsif new.assignee_id is null then
      perform log_activity(new.workspace_id, 'task.released', 'task', new.id, new.title, new.project_id,
        jsonb_build_object('from', old.assignee_id));
      perform notify_user(new.workspace_id, new.created_by, 'task_released',
        '«' || new.title || '» вернулась в общие задачи (' || v_who || ')', 'task', new.id);
    else
      perform log_activity(new.workspace_id, 'task.reassigned', 'task', new.id, new.title, new.project_id,
        jsonb_build_object('from', old.assignee_id, 'to', new.assignee_id));
      if new.assignee_id = auth.uid() then
        perform notify_user(new.workspace_id, new.assignee_id, 'task_self',
          'Задача теперь на вас: «' || new.title || '»' || coalesce(', срок ' || to_char(new.due_date, 'DD.MM'), ''), 'task', new.id, true);
      else
        perform notify_user(new.workspace_id, new.assignee_id, 'task_assigned',
          'Вам новая задача: «' || new.title || '». Автор: ' || v_who, 'task', new.id);
      end if;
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



revoke execute on function public.tasks_after_write() from public, anon, authenticated;

-- ── Daily digest
alter table public.telegram_links add column last_digest_on date;

create extension if not exists pg_cron;
-- 07:00 UTC = 10:00 Moscow. The app sends each person at most one digest per day, so extra runs are harmless.
select cron.schedule('debut-daily-digest', '0 7 * * *', $cron$
  select net.http_post(
    url     := (select value from public.app_settings where key = 'site_url') || '/api/telegram/digest',
    body    := '{}'::jsonb,
    headers := '{"Content-Type": "application/json"}'::jsonb,
    timeout_milliseconds := 20000
  );
$cron$);
