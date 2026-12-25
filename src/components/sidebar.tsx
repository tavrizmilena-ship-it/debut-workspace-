'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { CheckSquare, ChevronsLeft, ChevronsRight, Hand, LayoutDashboard, ListTodo, LogOut, Menu, Users, X } from 'lucide-react';
import { Wordmark } from '@/components/brand';
import { useWorkspace } from '@/components/workspace-provider';
import { TelegramConnect } from '@/components/telegram-connect';
import { ProjectIcon } from '@/lib/project-icons';
import { cn } from '@/lib/utils';

export function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join('') || '?';
}

export function Sidebar({ name, isAdmin }: { name: string; isAdmin: boolean }) {
  const path = usePathname();
  const { tasks, projects, me } = useWorkspace();
  const [collapsed, setCollapsed] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => { try { setCollapsed(localStorage.getItem('sidebar-collapsed') === '1'); } catch {} }, []);
  useEffect(() => setOpen(false), [path]);
  function toggle() {
    setCollapsed((c) => { try { localStorage.setItem('sidebar-collapsed', c ? '0' : '1'); } catch {} return !c; });
  }

  const counts = useMemo(() => {
    const open = tasks.filter((t) => t.status !== 'done');
    const perProject = new Map<string, number>();
    for (const t of open) if (t.project_id) perProject.set(t.project_id, (perProject.get(t.project_id) ?? 0) + 1);
    return {
      pool: open.filter((t) => !t.assignee_id).length,
      mine: open.filter((t) => t.assignee_id === me.id).length,
      perProject,
    };
  }, [tasks, me.id]);

  const main = [
    { href: '/', label: 'Главная', icon: LayoutDashboard, tone: 'text-navy' },
    { href: '/my-tasks', label: 'Мои задачи', icon: CheckSquare, tone: 'text-teal', badge: counts.mine },
    { href: '/pool', label: 'Общие задачи', icon: Hand, tone: 'text-[#b8860b]', badge: counts.pool, accent: true },
    { href: '/tasks', label: 'Все задачи', icon: ListTodo, tone: 'text-navy' },
  ];
  const isActive = (href: string) => (href === '/' ? path === '/' : path.startsWith(href));
  const row = 'flex h-9 items-center gap-3 rounded-lg px-2.5 text-sm font-medium transition';
  const hideWhenCollapsed = cn(collapsed && 'lg:hidden');

  const body = (
    <div className="flex h-full flex-col">
      <div className={cn('flex h-14 items-center px-4', collapsed && 'lg:justify-center lg:px-0')}>
        {collapsed && <span className="hidden font-extrabold text-navy lg:inline">D</span>}
        <Wordmark className={cn('text-base', collapsed && 'lg:hidden')} />
      </div>
      <nav className="flex-1 overflow-y-auto px-2 pb-3">
        <ul className="space-y-0.5">
          {main.map(({ href, label, icon: Icon, tone, badge, accent }) => (
            <li key={href}>
              <Link href={href} title={label}
                className={cn(row, isActive(href) ? 'bg-navy text-white' : 'text-ink hover:bg-navy-50', collapsed && 'lg:justify-center lg:px-0')}>
                <Icon className={cn('h-4 w-4 shrink-0', !isActive(href) && tone)} />
                <span className={cn('flex-1', hideWhenCollapsed)}>{label}</span>
                {!!badge && (
                  <span className={cn('rounded-full px-1.5 text-[11px] font-bold tabular-nums', hideWhenCollapsed,
                    isActive(href) ? 'bg-white/20 text-white' : accent ? 'bg-sun text-navy' : 'bg-navy-50 text-ink-muted')}>{badge}</span>
                )}
              </Link>
            </li>
          ))}
        </ul>

        <p className={cn('mb-1 mt-5 px-2.5 text-[11px] font-bold uppercase tracking-wider text-ink-faint', hideWhenCollapsed)}>Проекты</p>
        {collapsed && <div className="mx-3 my-4 hidden border-t border-line lg:block" />}
        <ul className="space-y-0.5">
          {projects.map((p) => {
            const href = `/projects/${p.id}`;
            const active = path === href;
            return (
              <li key={p.id}>
                <Link href={href} title={p.name}
                  className={cn(row, 'px-2', active ? 'bg-white text-ink shadow-card ring-1 ring-line' : 'text-ink hover:bg-navy-50', collapsed && 'lg:justify-center lg:px-0')}
                  style={active ? { boxShadow: `inset 3px 0 0 ${p.color}` } : undefined}>
                  <ProjectIcon project={p} size="sm" />
                  <span className={cn('flex-1 truncate', hideWhenCollapsed)}>{p.name}</span>
                  {!!counts.perProject.get(p.id) && <span className={cn('text-[11px] tabular-nums text-ink-faint', hideWhenCollapsed)}>{counts.perProject.get(p.id)}</span>}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <div className="space-y-0.5 border-t border-line p-2">
        <TelegramConnect compact={collapsed} />
        {isAdmin && (
          <Link href="/settings/team" title="Команда и доступ"
            className={cn(row, isActive('/settings') ? 'bg-navy text-white' : 'text-ink-muted hover:bg-navy-50 hover:text-ink', collapsed && 'lg:justify-center lg:px-0')}>
            <Users className="h-4 w-4" /><span className={hideWhenCollapsed}>Команда и доступ</span>
          </Link>
        )}
        <div className={cn('flex items-center gap-3 px-2.5 py-2', collapsed && 'lg:justify-center lg:px-0')}>
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-cream text-[11px] font-bold text-navy">{initials(name)}</span>
          <span className={cn('min-w-0 truncate text-sm font-semibold', hideWhenCollapsed)}>{name}<span className="block text-[11px] font-normal text-ink-faint">{isAdmin ? 'админ' : 'команда'}</span></span>
        </div>
        <form action="/api/auth/signout" method="post">
          <button title="Выйти" className={cn(row, 'w-full text-ink-muted hover:bg-burgundy-50 hover:text-burgundy', collapsed && 'lg:justify-center lg:px-0')}>
            <LogOut className="h-4 w-4" /><span className={hideWhenCollapsed}>Выйти</span>
          </button>
        </form>
        <button onClick={toggle} className="hidden h-8 w-full items-center justify-center rounded-lg text-ink-faint hover:text-ink lg:flex" aria-label="Свернуть меню">
          {collapsed ? <ChevronsRight className="h-4 w-4" /> : <ChevronsLeft className="h-4 w-4" />}
        </button>
      </div>
    </div>
  );

  return (
    <>
      <div className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-paper/90 px-4 backdrop-blur lg:hidden">
        <Wordmark className="text-base" />
        <button onClick={() => setOpen(true)} className="btn-ghost h-9 w-9 px-0" aria-label="Открыть меню"><Menu className="h-5 w-5" /></button>
      </div>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-ink/30" onClick={() => setOpen(false)} />
          <aside className="absolute left-0 top-0 h-full w-72 bg-white shadow-xl">
            <button onClick={() => setOpen(false)} className="btn-ghost absolute right-3 top-3 h-8 w-8 px-0" aria-label="Закрыть меню"><X className="h-4 w-4" /></button>
            {body}
          </aside>
        </div>
      )}
      <aside className={cn('sticky top-0 hidden h-dvh shrink-0 border-r border-line bg-white transition-[width] lg:block', collapsed ? 'w-16' : 'w-64')}>
        {body}
      </aside>
    </>
  );
}
