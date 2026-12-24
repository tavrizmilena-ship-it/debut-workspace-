-- Projects show in the menu in the order the team listed them.
alter table public.projects add column position integer not null default 100;
update public.projects p set position = v.pos
from (values ('Закрытый клуб',1),('Открытый канал',2),('Коллаборации',3),('Подкаст',4),
             ('Дебаты',5),('Офлайн-встречи',6),('Групповые занятия',7)) v(name, pos)
where p.name = v.name;
