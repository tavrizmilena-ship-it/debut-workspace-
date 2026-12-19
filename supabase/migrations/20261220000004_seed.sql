-- DÉBUT Workspace — initial data (idempotent). No people and no fake activity: only reference data.
insert into public.workspaces (id, name, description)
values ('d0000000-0000-4000-8000-000000000001', 'DÉBUT Workspace', 'One space. One team. Everything in motion.')
on conflict (id) do nothing;

insert into public.projects (workspace_id, name, description, color, status)
select 'd0000000-0000-4000-8000-000000000001', v.name, v.description, v.color, 'active'
from (values
  ('Content & SMM',            'Instagram, Threads and Telegram content',     '#357D77'),
  ('Speaking Clubs & Events',  'Weekly clubs and online events',              '#203D57'),
  ('DÉBUT Club',               'The paid closed community',                   '#912A2D'),
  ('Podcast',                  'Recording, editing and publishing episodes',  '#B8860B'),
  ('Educational Products',     'Intensives and learning products',            '#5B6C8F'),
  ('Marketing & Growth',       'Campaigns, partnerships and funnels',         '#C0392B'),
  ('Design & Creative',        'Visual identity and creative production',     '#8E6C8A'),
  ('Internal Operations',      'How the team works',                          '#6B7280')
) as v(name, description, color)
where not exists (select 1 from public.projects p where p.workspace_id = 'd0000000-0000-4000-8000-000000000001' and p.name = v.name);

-- Seeding runs without a signed-in user; drop the seed rows from the activity feed.
delete from public.activity_logs where actor_id is null and action = 'project.created';

insert into public.categories (workspace_id, name, color)
select 'd0000000-0000-4000-8000-000000000001', v.name, v.color
from (values ('Content','#357D77'),('Event','#203D57'),('Design','#8E6C8A'),('Admin','#6B7280'),('Sales','#912A2D'))
  as v(name, color)
on conflict (workspace_id, name) do nothing;

insert into public.lead_sources (workspace_id, name, position)
select 'd0000000-0000-4000-8000-000000000001', v.name, v.pos
from (values ('Instagram',1),('Threads',2),('Telegram',3),('Recommendation',4),('Speaking Club',5),('Website',6),('Other',7))
  as v(name, pos)
on conflict (workspace_id, name) do nothing;
