-- One more team section: «Контент».
insert into public.projects (workspace_id, name, description, color, icon, status, position)
select 'd0000000-0000-4000-8000-000000000001', 'Контент', 'Посты, рилсы, карусели, тексты и съёмки', '#B4436C', 'pen', 'active', 8
where not exists (select 1 from public.projects
                  where workspace_id = 'd0000000-0000-4000-8000-000000000001' and name = 'Контент');
delete from public.activity_logs where actor_id is null and action = 'project.created';
