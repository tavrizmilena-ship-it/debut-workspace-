-- Shared task pool ("Общие задачи"), team's own project list, Russian notification texts.

-- ── 1. A task may have no assignee yet: it sits in the shared pool until someone takes it.
alter table public.tasks alter column assignee_id drop not null;
create index tasks_pool_idx on public.tasks(workspace_id) where assignee_id is null and archived_at is null;

-- ── 2. Projects get an icon key (shown next to the colour in the menu)
alter table public.projects add column icon text not null default 'folder';

-- Replace the starter list with the team's own sections. Only projects without tasks are removed.
delete from public.projects p
where p.workspace_id = 'd0000000-0000-4000-8000-000000000001'
  and p.name in ('Content & SMM','Speaking Clubs & Events','DÉBUT Club','Podcast','Educational Products',
                 'Marketing & Growth','Design & Creative','Internal Operations')
  and not exists (select 1 from public.tasks t where t.project_id = p.id);

insert into public.projects (workspace_id, name, description, color, icon, status)
select 'd0000000-0000-4000-8000-000000000001', v.name, v.description, v.color, v.icon, 'active'
from (values
  ('Закрытый клуб',      'Платное сообщество: клубы, чат, подкаст, тренажёр', '#912A2D', 'lock'),
  ('Открытый канал',     'Instagram, Threads, открытый Telegram',              '#357D77', 'megaphone'),
  ('Коллаборации',       'Партнёрства и совместные проекты',                   '#C2410C', 'handshake'),
  ('Подкаст',            'Запись, монтаж и выпуск эпизодов',                   '#B8860B', 'mic'),
  ('Дебаты',             'Формат дебатов на английском',                      '#5B4B8A', 'swords'),
  ('Офлайн-встречи',     'Живые встречи и мероприятия',                        '#203D57', 'map-pin'),
  ('Групповые занятия',  'Групповые занятия и интенсивы',                      '#0E7490', 'users')
) as v(name, description, color, icon)
where not exists (select 1 from public.projects p
                  where p.workspace_id = 'd0000000-0000-4000-8000-000000000001' and p.name = v.name);
delete from public.activity_logs where actor_id is null and action = 'project.created';

update public.categories set name = v.ru
from (values ('Content','Контент'),('Event','Мероприятие'),('Design','Дизайн'),('Admin','Организационное'),('Sales','Продажи')) v(en, ru)
where categories.name = v.en;

-- ── 3. Who may do what with pool tasks
-- Anyone in the team may take a free task; a person may hand back a task they hold.
drop policy tasks_update on public.tasks;
create policy tasks_update on public.tasks for update to authenticated
  using (public.is_workspace_admin(workspace_id) or public.is_task_participant(id)
         or (assignee_id is null and public.is_workspace_member(workspace_id)))
  with check (public.is_workspace_member(workspace_id));

create or replace function public.tasks_before_write() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid();
begin
  if new.project_id is not null and not exists (select 1 from projects where id = new.project_id and workspace_id = new.workspace_id) then
    raise exception 'Project belongs to another workspace';
  end if;
  if new.category_id is not null and not exists (select 1 from categories where id = new.category_id and workspace_id = new.workspace_id) then
    raise exception 'Category belongs to another workspace';
  end if;
  if new.assignee_id is not null and not exists (
       select 1 from workspace_members where workspace_id = new.workspace_id and user_id = new.assignee_id and is_active) then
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

  if new.workspace_id <> old.workspace_id then raise exception 'Tasks cannot move between workspaces'; end if;
  new.created_by := old.created_by;
  new.created_at := old.created_at;
  if v_uid is not null and not is_workspace_admin(old.workspace_id) then
    -- team members: take a free task, hand back their own, and move status of tasks they hold
    if new.assignee_id is distinct from old.assignee_id
       and not ((old.assignee_id is null and new.assignee_id = v_uid) or (old.assignee_id = v_uid and new.assignee_id is null)) then
      raise exception 'Only admins can assign tasks to other people.';
    end if;
    if old.assignee_id is null and new.assignee_id is null and new.status <> old.status then
      raise exception 'Take the task first, then change its status.';
    end if;
    if (new.title, new.description, new.project_id, new.category_id, new.priority, new.due_date, new.archived_at)
       is distinct from
       (old.title, old.description, old.project_id, old.category_id, old.priority, old.due_date, old.archived_at) then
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

-- ── 4. Russian notification texts (names stay as people wrote them; phrasing avoids grammatical gender)
create or replace function public.status_ru(s public.task_status) returns text
language sql immutable set search_path = public as $$
  select case s when 'todo' then 'К выполнению' when 'in_progress' then 'В работе' when 'review' then 'На проверке'
                when 'done' then 'Готово' else 'На паузе' end;
$$;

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
        'Вам новая задача: «' || new.title || '» (от ' || v_who || ')', 'task', new.id);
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
        'Вам новая задача: «' || new.title || '» (от ' || v_who || ')', 'task', new.id);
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

create or replace function public.task_assignees_after_insert() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_title text;
begin
  select title into v_title from tasks where id = new.task_id;
  perform notify_user(new.workspace_id, new.user_id, 'task_assigned',
    'Вас добавили соисполнителем: «' || v_title || '» (' || actor_name() || ')', 'task', new.task_id);
  return new;
end $$;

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
  foreach v_uid in array coalesce(new.mentions, '{}') loop
    perform notify_user(new.workspace_id, v_uid, 'mention', v_who || ' упоминает вас в «' || t.title || '»', 'task', t.id);
  end loop;
  for v_uid in
    select distinct u from (
      select t.assignee_id as u union select t.created_by
      union select user_id from task_assignees where task_id = t.id
    ) s where u is not null and not (u = any(coalesce(new.mentions, '{}')))
  loop
    perform notify_user(new.workspace_id, v_uid, 'task_comment', 'Новый комментарий к «' || t.title || '» от ' || v_who, 'task', t.id);
  end loop;
  return new;
end $$;

create or replace function public.event_participants_after_insert() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_title text;
begin
  select title into v_title from calendar_events where id = new.event_id;
  perform notify_user(new.workspace_id, new.user_id, 'event_invited',
    'Вас добавили в событие «' || v_title || '» (' || actor_name() || ')', 'event', new.event_id);
  return new;
end $$;

create or replace function public.leads_after_write() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    perform log_activity(new.workspace_id, 'lead.created', 'lead', new.id, new.name);
    perform notify_user(new.workspace_id, new.assigned_to, 'lead_assigned', 'Вам новый лид: ' || new.name || ' (' || actor_name() || ')', 'lead', new.id);
  else
    if new.status <> old.status then
      perform log_activity(new.workspace_id, 'lead.status_changed', 'lead', new.id, new.name, null,
        jsonb_build_object('from', old.status, 'to', new.status));
    end if;
    if new.assigned_to is distinct from old.assigned_to then
      perform notify_user(new.workspace_id, new.assigned_to, 'lead_assigned', 'Вам новый лид: ' || new.name || ' (' || actor_name() || ')', 'lead', new.id);
    end if;
  end if;
  return new;
end $$;

create or replace function public.notify_overdue_tasks() returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  insert into notifications(workspace_id, user_id, type, title, entity_type, entity_id)
  select t.workspace_id, t.assignee_id, 'task_overdue', 'Просрочено: «' || t.title || '»', 'task', t.id
  from tasks t
  join profiles p on p.id = t.assignee_id
  where t.archived_at is null and t.status <> 'done' and t.due_date < current_date
    and coalesce((p.notification_prefs ->> 'task_overdue')::boolean, true)
  on conflict do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

-- the same function permissions as before
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.is_workspace_member(uuid)   to authenticated;
grant execute on function public.is_workspace_admin(uuid)    to authenticated;
grant execute on function public.has_admin_role(uuid)        to authenticated;
grant execute on function public.shares_workspace_with(uuid) to authenticated;
grant execute on function public.is_task_participant(uuid)   to authenticated;
grant execute on function public.team_workload(uuid)         to authenticated;
grant execute on function public.convert_lead(uuid, date)    to authenticated;
grant execute on function public.redeem_access_code(text, text) to service_role;
grant execute on function public.notify_overdue_tasks()      to service_role;
