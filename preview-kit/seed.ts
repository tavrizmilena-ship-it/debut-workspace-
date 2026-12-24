// ПРИМЕРНЫЕ ДАННЫЕ ДЛЯ ПРЕВЬЮ — придуманные задачи, чтобы экранам было что показать. Ничего из этого не настоящее.

type Row = Record<string, any>;

export const PEOPLE = [
  { id: 'u-milena',   name: 'Милена',   role: 'admin' },
  { id: 'u-kristina', name: 'Тина',     role: 'admin' },
  { id: 'u-dana',     name: 'Дана',     role: 'member' },
  { id: 'u-salma',    name: 'Сальма',   role: 'member' },
  { id: 'u-kris',     name: 'Крис',     role: 'member' },
  { id: 'u-stella',   name: 'Стелла',   role: 'member' },
  { id: 'u-karina',   name: 'Карина',   role: 'member' },
  { id: 'u-jasmin',   name: 'Жасмин',   role: 'member' },
] as const;

export const PROJECTS = [
  { id: 'p-club',    name: 'Закрытый клуб',     color: '#912A2D', icon: 'lock',      description: 'Платное сообщество: клубы, чат, подкаст, тренажёр' },
  { id: 'p-open',    name: 'Открытый канал',    color: '#357D77', icon: 'megaphone', description: 'Instagram, Threads, открытый Telegram' },
  { id: 'p-collab',  name: 'Коллаборации',      color: '#C2410C', icon: 'handshake', description: 'Партнёрства и совместные проекты' },
  { id: 'p-podcast', name: 'Подкаст',           color: '#B8860B', icon: 'mic',       description: 'Запись, монтаж и выпуск эпизодов' },
  { id: 'p-debate',  name: 'Дебаты',            color: '#5B4B8A', icon: 'swords',    description: 'Формат дебатов на английском' },
  { id: 'p-offline', name: 'Офлайн-встречи',    color: '#203D57', icon: 'map-pin',   description: 'Живые встречи и мероприятия' },
  { id: 'p-group',   name: 'Групповые занятия', color: '#0E7490', icon: 'users',     description: 'Групповые занятия и интенсивы' },
  { id: 'p-content', name: 'Контент',           color: '#B4436C', icon: 'pen',       description: 'Посты, рилсы, карусели, тексты и съёмки' },
];

export const CATEGORIES = [
  { id: 'c-content', name: 'Контент', color: '#357D77' },
  { id: 'c-event', name: 'Мероприятие', color: '#203D57' },
  { id: 'c-design', name: 'Дизайн', color: '#8E6C8A' },
  { id: 'c-admin', name: 'Организационное', color: '#6B7280' },
  { id: 'c-sales', name: 'Продажи', color: '#912A2D' },
];

function day(offset: number) {
  const d = new Date(); d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
const ago = (hours: number) => new Date(Date.now() - hours * 3600e3).toISOString();

// название, проект, исполнитель (null = общая), статус, приоритет, срок (дней от сегодня), автор, соисполнители
const T: [string, string, string | null, string, string, number, string, string[]?][] = [
  ['Holiday Talks: вопросы для пятничного клуба',     'p-club',    'u-salma',  'in_progress', 'high',   1, 'u-milena', ['u-kris']],
  ['Holiday Talks: карточки со словами на воскресенье','p-club',   'u-kris',   'todo',        'high',   3, 'u-milena'],
  ['Анонс следующего разговорного клуба',             'p-open',    'u-jasmin', 'review',      'medium', 0, 'u-kristina'],
  ['Memory Book: собрать отзывы участников',          'p-club',    'u-dana',   'in_progress', 'medium', 2, 'u-kristina'],
  ['Записать выпуск подкаста со Стеллой',             'p-podcast', 'u-stella', 'todo',        'high',   4, 'u-milena', ['u-milena']],
  ['Обложка для январских выпусков',                  'p-podcast', null,       'todo',        'low',    9, 'u-milena'],
  ['Подобрать 3 темы для первых дебатов',             'p-debate',  null,       'todo',        'medium', 6, 'u-kristina'],
  ['Правила и тайминг формата дебатов',               'p-debate',  'u-kristina','in_progress','medium', 8, 'u-milena'],
  ['Рилс «3 фразы для small talk»',                   'p-content',    'u-jasmin', 'done',        'medium', -2, 'u-kristina'],
  ['Ответить участникам, которые спрашивали про паузу','p-club',   'u-dana',   'todo',        'medium', -1, 'u-milena'],
  ['Threads: серия «совет недели»',                   'p-open',    null,       'todo',        'low',    12, 'u-kristina'],
  ['Предложение о партнёрстве для кофейни',           'p-collab',  'u-kristina','review',     'medium', 6, 'u-milena'],
  ['Найти площадку для февральской встречи',          'p-offline', null,       'todo',        'high',   10, 'u-kristina'],
  ['Бюджет офлайн-встречи',                           'p-offline', 'u-milena', 'todo',        'high',   12, 'u-kristina'],
  ['Расписание групповых занятий на январь',          'p-group',   'u-milena', 'in_progress', 'medium', 2, 'u-kristina'],
  ['Приветствие для новых участников клуба',          'p-club',    'u-dana',   'done',        'high',   -3, 'u-kristina'],
  ['Карусель «English is a tool»',                    'p-content',    'u-jasmin', 'in_progress', 'medium', -3, 'u-kristina'],
  ['Смонтировать короткое видео с прошлого клуба',    'p-content',    null,       'todo',        'medium', 4, 'u-milena'],
  ['Коллаборация с книжным клубом: созвон',           'p-collab',  'u-salma',  'todo',        'low',    7, 'u-milena'],
  ['Материалы для группового занятия по сериалам',    'p-group',   'u-stella', 'done',        'low',    -4, 'u-milena'],
  ['Напоминание об оплате участникам клуба',          'p-club',    'u-karina', 'in_progress', 'medium', 1, 'u-kristina'],
  ['Контент-план на январь',                         'p-content', 'u-jasmin', 'todo',        'high',   3, 'u-kristina'],
  ['Список гостей для офлайн-встречи',                'p-offline', 'u-karina', 'todo',        'low',    9, 'u-milena'],
];

export function seed(): Record<string, Row[]> {
  const tasks: Row[] = T.map(([title, project_id, assignee_id, status, priority, due, created_by], i) => ({
    id: `t-${i + 1}`, workspace_id: 'ws', project_id, category_id: null, title, description: null, status, priority,
    due_date: day(due), assignee_id, created_by, updated_by: created_by,
    completed_at: status === 'done' ? ago(20 + i) : null, archived_at: null, position: i, version: 1,
    created_at: ago(72 + i * 5), updated_at: ago(2 + i),
  }));
  tasks[0].description = 'Тема: новогодние традиции в разных странах.\nРазминка → 3 раунда обсуждения → финальная игра. Уровень A2–B1.';
  tasks[6].description = 'Нужны темы, где у обеих сторон есть сильные аргументы. Без политики.';
  tasks[12].description = 'Человек на 25–30, центр Москвы, вечер буднего дня.';

  const task_assignees: Row[] = T.flatMap(([, , , , , , , co], i) => (co ?? []).map((u) => ({ task_id: `t-${i + 1}`, user_id: u, workspace_id: 'ws' })));

  const task_checklist_items: Row[] = [
    ['t-1', 'Выбрать тему', true], ['t-1', 'Вопросы для разминки', true], ['t-1', 'Три раунда обсуждения', false],
    ['t-1', 'Финальная игра', false], ['t-1', 'Отправить Милене на проверку', false],
    ['t-5', 'Согласовать тему', true], ['t-5', 'Забронировать время записи', false], ['t-5', 'Смонтировать и выложить', false],
  ].map(([task_id, title, is_done], i) => ({ id: `ci-${i}`, task_id, workspace_id: 'ws', title, is_done, position: i, created_at: ago(30) }));

  const task_comments: Row[] = [
    { id: 'cm-1', task_id: 't-1', author_id: 'u-milena', body: 'Давайте второй раунд полегче — в прошлый раз не уложились по времени.', mentions: [], edited_at: null, created_at: ago(20) },
    { id: 'cm-2', task_id: 't-1', author_id: 'u-salma', body: 'Поняла! @Крис, проверишь, что слова совпадают с карточками?', mentions: ['u-kris'], edited_at: null, created_at: ago(6) },
    { id: 'cm-3', task_id: 't-3', author_id: 'u-jasmin', body: 'Черновик в общей папке, можно смотреть.', mentions: [], edited_at: null, created_at: ago(3) },
  ].map((c) => ({ ...c, workspace_id: 'ws' }));

  const activity_logs: Row[] = [
    ['u-salma', 'task.status_changed', 't-1', { from: 'todo', to: 'in_progress' }, 1.2],
    ['u-jasmin', 'task.status_changed', 't-3', { from: 'in_progress', to: 'review' }, 3],
    ['u-jasmin', 'comment.created', 't-3', {}, 3.1],
    ['u-kristina', 'task.created', 't-7', {}, 5],
    ['u-salma', 'task.claimed', 't-19', {}, 9],
    ['u-dana', 'task.completed', 't-16', {}, 20],
    ['u-stella', 'task.completed', 't-20', {}, 40],
  ].map(([actor_id, action, eid, changes, h], i) => {
    const t = tasks.find((x) => x.id === eid)!;
    return { id: `a-${i}`, workspace_id: 'ws', actor_id, action, entity_type: 'task', entity_id: eid, entity_title: t.title, project_id: t.project_id, changes, created_at: ago(h as number) };
  });

  const notifications: Row[] = [
    { user_id: 'u-dana', type: 'task_pool', title: 'Новая общая задача: «Подобрать 3 темы для первых дебатов» — можно взять', entity_id: 't-7', h: 5 },
    { user_id: 'u-kris', type: 'mention', title: 'Сальма упоминает вас в «Holiday Talks: вопросы для пятничного клуба»', entity_id: 't-1', h: 6 },
    { user_id: 'u-milena', type: 'task_status', title: '«Holiday Talks: вопросы для пятничного клуба» → В работе (Сальма)', entity_id: 't-1', h: 1.2 },
    { user_id: 'u-kristina', type: 'task_status', title: '«Анонс следующего разговорного клуба» → На проверке (Жасмин)', entity_id: 't-3', h: 3 },
  ].map((n, i) => ({ id: `n-${i}`, workspace_id: 'ws', actor_id: null, entity_type: 'task', read_at: null, created_at: ago(n.h), ...n }));

  return {
    profiles: PEOPLE.map((p) => ({ id: p.id, full_name: p.name, auth_kind: p.role === 'admin' ? 'email' : 'code' })),
    workspace_members: PEOPLE.map((p, i) => ({ workspace_id: 'ws', user_id: p.id, role: p.role, is_active: true, joined_at: ago(500 - i) })),
    projects: PROJECTS.map((p, i) => ({ ...p, workspace_id: 'ws', status: 'active', archived_at: null, position: i + 1, created_at: ago(900 - i) })),
    categories: CATEGORIES.map((c) => ({ ...c, workspace_id: 'ws' })),
    tasks, task_assignees, task_checklist_items, task_comments, activity_logs, notifications,
    access_codes: [],
  };
}
