-- Supabase Auth writes app_metadata in a second step after inserting the user, so the insert trigger saw
-- no auth_kind/workspace. Also run the setup when app_metadata arrives, and repair accounts made so far.
create or replace function public.handle_user_metadata() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_ws   uuid := nullif(new.raw_app_meta_data ->> 'workspace_id', '')::uuid;
  v_role public.workspace_role := coalesce(nullif(new.raw_app_meta_data ->> 'role', ''), 'member')::public.workspace_role;
begin
  if new.raw_app_meta_data ->> 'auth_kind' = 'code' then
    update profiles set auth_kind = 'code', email = null where id = new.id and auth_kind <> 'code';
  end if;
  if v_ws is not null then
    insert into workspace_members(workspace_id, user_id, role) values (v_ws, new.id, v_role)
    on conflict (workspace_id, user_id) do nothing;
  end if;
  return new;
end $$;
revoke execute on function public.handle_user_metadata() from public, anon, authenticated;

create trigger on_auth_user_metadata after update of raw_app_meta_data on auth.users
  for each row when (new.raw_app_meta_data is distinct from old.raw_app_meta_data)
  execute function public.handle_user_metadata();

update public.profiles p set auth_kind = 'code', email = null
from auth.users u where u.id = p.id and u.raw_app_meta_data ->> 'auth_kind' = 'code' and p.auth_kind <> 'code';
insert into public.workspace_members(workspace_id, user_id, role)
select (u.raw_app_meta_data ->> 'workspace_id')::uuid, u.id, coalesce(nullif(u.raw_app_meta_data ->> 'role', ''), 'member')::public.workspace_role
from auth.users u
where u.raw_app_meta_data ->> 'auth_kind' = 'code' and nullif(u.raw_app_meta_data ->> 'workspace_id', '') is not null
on conflict (workspace_id, user_id) do nothing;
