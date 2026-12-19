-- DÉBUT Workspace — core schema
-- Every shared record carries workspace_id so RLS (and Realtime, which evaluates RLS per subscriber)
-- can check membership with a single indexed lookup.

create extension if not exists pgcrypto;

-- ───────────────────────────── Enums ─────────────────────────────
create type public.workspace_role    as enum ('admin', 'member');
create type public.task_status       as enum ('todo', 'in_progress', 'review', 'done', 'on_hold');
create type public.task_priority     as enum ('low', 'medium', 'high');
create type public.project_status    as enum ('active', 'planned', 'completed', 'archived');
create type public.event_type        as enum ('meeting', 'speaking_club', 'podcast', 'content', 'launch', 'other');
create type public.membership_status as enum ('active', 'payment_due', 'paused', 'cancelled');
create type public.lead_status       as enum ('new', 'contacted', 'interested', 'joined', 'not_interested');

-- ───────────────────────────── Shared helpers ─────────────────────────────
create or replace function public.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ───────────────────────────── Identity & workspace ─────────────────────────────
create table public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  full_name   text not null default '',
  email       text,                                   -- only for email-login accounts (admins)
  auth_kind   text not null default 'code' check (auth_kind in ('code', 'email')),
  avatar_url  text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

create table public.workspaces (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 1 and 80),
  description text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create trigger workspaces_updated_at before update on public.workspaces
  for each row execute function public.set_updated_at();

create table public.workspace_members (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id      uuid not null references public.profiles(id) on delete cascade,
  role         public.workspace_role not null default 'member',
  job_title    text,
  is_active    boolean not null default true,
  joined_at    timestamptz not null default now(),
  primary key (workspace_id, user_id)
);
create index workspace_members_user_idx on public.workspace_members(user_id);

-- Personal access codes for passwordless team login.
-- A code stays valid until an admin revokes it or issues a new one (one active code per person).
-- Only a SHA-256 hash is stored; the plain code is shown once to the admin who issued it.
-- Rows are written exclusively by the server (secret key); admins can read metadata, never the hash.
create table public.access_codes (
  id                   uuid primary key default gen_random_uuid(),
  workspace_id         uuid not null references public.workspaces(id) on delete cascade,
  user_id              uuid not null references public.profiles(id) on delete cascade,
  code_hash            text not null unique,
  created_by           uuid references public.profiles(id) on delete set null,
  created_at           timestamptz not null default now(),
  last_used_at         timestamptz,
  last_used_user_agent text,
  use_count            integer not null default 0,
  revoked_at           timestamptz
);
create unique index access_codes_one_active on public.access_codes(user_id) where revoked_at is null;
create index access_codes_user_idx on public.access_codes(user_id, created_at desc);

-- Emails allowed to become admins (Milena, Kristina). Readable/writable only from the Supabase
-- dashboard or SQL editor — no API access at all. An email account not on this list gets no access.
create table public.admin_allowlist (
  email      text primary key check (email = lower(email)),
  created_at timestamptz not null default now()
);

-- Membership checks. SECURITY DEFINER so they can read workspace_members without recursing into its RLS.
create or replace function public.is_workspace_member(ws uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.workspace_members
    where workspace_id = ws and user_id = auth.uid() and is_active
  );
$$;

create or replace function public.is_workspace_admin(ws uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.workspace_members
    where workspace_id = ws and user_id = auth.uid() and is_active and role = 'admin'
  )
  -- admin powers need a session verified with a second factor (TOTP)
  and coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2';
$$;

-- Same check without the MFA requirement: used only to show admin UI before the second factor is verified.
create or replace function public.has_admin_role(ws uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.workspace_members
    where workspace_id = ws and user_id = auth.uid() and is_active and role = 'admin'
  );
$$;

create or replace function public.shares_workspace_with(other uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.workspace_members a
    join public.workspace_members b on a.workspace_id = b.workspace_id
    where a.user_id = auth.uid() and a.is_active and b.user_id = other
  );
$$;

-- ───────────────────────────── Projects ─────────────────────────────
create table public.projects (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name         text not null check (char_length(name) between 1 and 120),
  description  text,
  color        text not null default '#357D77' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  status       public.project_status not null default 'active',
  created_by   uuid references public.profiles(id) on delete set null,
  archived_at  timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index projects_workspace_idx on public.projects(workspace_id);
create trigger projects_updated_at before update on public.projects
  for each row execute function public.set_updated_at();

create table public.project_members (
  project_id   uuid not null references public.projects(id) on delete cascade,
  user_id      uuid not null references public.profiles(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  primary key (project_id, user_id)
);

-- ───────────────────────────── Categories & tags ─────────────────────────────
create table public.categories (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name         text not null check (char_length(name) between 1 and 60),
  color        text not null default '#203D57',
  created_at   timestamptz not null default now(),
  unique (workspace_id, name)
);

create table public.tags (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name         text not null check (char_length(name) between 1 and 40),
  created_at   timestamptz not null default now(),
  unique (workspace_id, name)
);

-- ───────────────────────────── Tasks ─────────────────────────────
create table public.tasks (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  project_id   uuid references public.projects(id) on delete restrict,
  category_id  uuid references public.categories(id) on delete set null,
  title        text not null check (char_length(btrim(title)) between 1 and 200),
  description  text,
  status       public.task_status not null default 'todo',
  priority     public.task_priority not null default 'medium',
  due_date     date not null,
  assignee_id  uuid not null references public.profiles(id) on delete restrict,
  created_by   uuid not null references public.profiles(id) on delete restrict default auth.uid(),
  updated_by   uuid references public.profiles(id) on delete set null,
  completed_at timestamptz,
  archived_at  timestamptz,
  position     double precision not null default extract(epoch from now()),
  version      integer not null default 1,   -- optimistic concurrency: updates must match the version they read
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index tasks_ws_active_idx   on public.tasks(workspace_id, status) where archived_at is null;
create index tasks_assignee_idx    on public.tasks(assignee_id) where archived_at is null;
create index tasks_project_idx     on public.tasks(project_id);
create index tasks_due_idx         on public.tasks(workspace_id, due_date) where archived_at is null;
create index tasks_title_idx       on public.tasks using btree (workspace_id, lower(title));

create table public.task_assignees (   -- optional collaborators (primary owner lives in tasks.assignee_id)
  task_id      uuid not null references public.tasks(id) on delete cascade,
  user_id      uuid not null references public.profiles(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  added_at     timestamptz not null default now(),
  primary key (task_id, user_id)
);
create index task_assignees_user_idx on public.task_assignees(user_id);

create table public.task_tags (
  task_id      uuid not null references public.tasks(id) on delete cascade,
  tag_id       uuid not null references public.tags(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  primary key (task_id, tag_id)
);

-- One checklist per task (the brief's task_checklists table was folded in: a task never needed two).
create table public.task_checklist_items (
  id           uuid primary key default gen_random_uuid(),
  task_id      uuid not null references public.tasks(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  title        text not null check (char_length(btrim(title)) between 1 and 300),
  is_done      boolean not null default false,
  position     double precision not null default extract(epoch from now()),
  created_by   uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index checklist_task_idx on public.task_checklist_items(task_id);
create trigger checklist_updated_at before update on public.task_checklist_items
  for each row execute function public.set_updated_at();

create table public.task_comments (
  id           uuid primary key default gen_random_uuid(),
  task_id      uuid not null references public.tasks(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  author_id    uuid not null references public.profiles(id) on delete restrict default auth.uid(),
  body         text not null check (char_length(btrim(body)) between 1 and 5000),
  mentions     uuid[] not null default '{}',
  edited_at    timestamptz,
  created_at   timestamptz not null default now()
);
create index comments_task_idx on public.task_comments(task_id, created_at);

create table public.task_attachments (
  id           uuid primary key default gen_random_uuid(),
  task_id      uuid not null references public.tasks(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  storage_path text not null unique,
  file_name    text not null,
  size_bytes   bigint,
  mime_type    text,
  uploaded_by  uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at   timestamptz not null default now()
);
create index attachments_task_idx on public.task_attachments(task_id);

-- ───────────────────────────── Calendar ─────────────────────────────
create table public.calendar_events (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  project_id   uuid references public.projects(id) on delete set null,
  title        text not null check (char_length(btrim(title)) between 1 and 200),
  description  text,
  event_type   public.event_type not null default 'other',
  starts_at    timestamptz not null,
  ends_at      timestamptz not null,
  location     text,
  created_by   uuid references public.profiles(id) on delete set null default auth.uid(),
  archived_at  timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  check (ends_at >= starts_at)
);
create index events_ws_time_idx on public.calendar_events(workspace_id, starts_at);
create trigger events_updated_at before update on public.calendar_events
  for each row execute function public.set_updated_at();

create table public.calendar_event_participants (
  event_id     uuid not null references public.calendar_events(id) on delete cascade,
  user_id      uuid not null references public.profiles(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  primary key (event_id, user_id)
);

-- ───────────────────────────── Lightweight CRM ─────────────────────────────
create table public.lead_sources (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name         text not null,
  position     integer not null default 0,
  unique (workspace_id, name)
);

create table public.club_members (
  id                uuid primary key default gen_random_uuid(),
  workspace_id      uuid not null references public.workspaces(id) on delete cascade,
  full_name         text not null check (char_length(btrim(full_name)) between 1 and 120),
  contact           text,
  telegram          text,
  join_date         date not null default current_date,
  last_payment_date date,
  last_payment_amount numeric(12,2),
  next_payment_date date,
  status            public.membership_status not null default 'active',
  notes             text,
  converted_from_lead_id uuid,
  created_by        uuid references public.profiles(id) on delete set null default auth.uid(),
  archived_at       timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index club_members_ws_idx on public.club_members(workspace_id, next_payment_date);
create unique index club_members_from_lead_uq on public.club_members(converted_from_lead_id)
  where converted_from_lead_id is not null;
create trigger club_members_updated_at before update on public.club_members
  for each row execute function public.set_updated_at();

create table public.membership_payments (
  id                uuid primary key default gen_random_uuid(),
  workspace_id      uuid not null references public.workspaces(id) on delete cascade,
  club_member_id    uuid not null references public.club_members(id) on delete cascade,
  amount            numeric(12,2) not null check (amount >= 0),
  paid_on           date not null default current_date,
  next_payment_date date,
  note              text,
  recorded_by       uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at        timestamptz not null default now()
);
create index payments_member_idx on public.membership_payments(club_member_id, paid_on desc);

create table public.leads (
  id                uuid primary key default gen_random_uuid(),
  workspace_id      uuid not null references public.workspaces(id) on delete cascade,
  name              text not null check (char_length(btrim(name)) between 1 and 120),
  contact           text,
  telegram          text,
  source_id         uuid references public.lead_sources(id) on delete set null,
  interested_product text,
  status            public.lead_status not null default 'new',
  last_contact_date date,
  next_follow_up_date date,
  assigned_to       uuid references public.profiles(id) on delete set null,
  notes             text,
  club_member_id    uuid references public.club_members(id) on delete set null,
  created_by        uuid references public.profiles(id) on delete set null default auth.uid(),
  archived_at       timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index leads_ws_status_idx on public.leads(workspace_id, status);
create trigger leads_updated_at before update on public.leads
  for each row execute function public.set_updated_at();

-- ───────────────────────────── Notifications & activity ─────────────────────────────
create table public.notifications (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id      uuid not null references public.profiles(id) on delete cascade,
  actor_id     uuid references public.profiles(id) on delete set null,
  type         text not null,
  title        text not null,
  entity_type  text not null,
  entity_id    uuid not null,
  read_at      timestamptz,
  created_at   timestamptz not null default now()
);
create index notifications_user_idx on public.notifications(user_id, created_at desc);
-- At most one "overdue" notice per task per user.
create unique index notifications_overdue_once
  on public.notifications(user_id, entity_id) where type = 'task_overdue';

create table public.activity_logs (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  actor_id     uuid references public.profiles(id) on delete set null,
  action       text not null,      -- e.g. task.created, task.status_changed
  entity_type  text not null,      -- task | project | comment | event | club_member | payment | lead
  entity_id    uuid not null,
  entity_title text,
  project_id   uuid references public.projects(id) on delete set null,
  changes      jsonb not null default '{}'::jsonb,
  created_at   timestamptz not null default now()
);
create index activity_ws_time_idx on public.activity_logs(workspace_id, created_at desc);
create index activity_entity_idx  on public.activity_logs(entity_type, entity_id, created_at desc);
