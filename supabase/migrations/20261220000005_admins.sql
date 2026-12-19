-- Admin accounts (email + password + authenticator). Team members never need an email.
insert into public.admin_allowlist (email) values
  ('tavrizmilena@gmail.com'),
  ('debutcommunity2026@gmail.com')
on conflict do nothing;

-- Accounts created before the trigger existed: give them a profile and, if allowlisted, admin rights.
insert into public.profiles (id, email, auth_kind, full_name)
select u.id, u.email, 'email', coalesce(nullif(u.raw_user_meta_data ->> 'full_name', ''), split_part(u.email, '@', 1))
from auth.users u
where coalesce(u.raw_app_meta_data ->> 'auth_kind', 'email') = 'email'
on conflict (id) do nothing;

insert into public.workspace_members (workspace_id, user_id, role)
select 'd0000000-0000-4000-8000-000000000001', u.id, 'admin'
from auth.users u
join public.admin_allowlist a on a.email = lower(u.email)
on conflict (workspace_id, user_id) do update set role = 'admin', is_active = true;
