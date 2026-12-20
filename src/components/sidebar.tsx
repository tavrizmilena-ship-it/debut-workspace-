'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { CheckSquare, ChevronsLeft, ChevronsRight, LayoutDashboard, ListTodo, LogOut, Menu, Settings, X } from 'lucide-react';
import { Wordmark } from '@/components/brand';
import { cn } from '@/lib/utils';

const NAV = [
  { href: '/', label: 'Overview', icon: LayoutDashboard },
  { href: '/my-tasks', label: 'My Tasks', icon: CheckSquare },
  { href: '/tasks', label: 'All Tasks', icon: ListTodo },
];

export function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join('') || '?';
}

export function Sidebar({ name, isAdmin }: { name: string; isAdmin: boolean }) {
  const path = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [open, setOpen] = useState(false);

  // Harmless UI preference: fine to keep in localStorage.
  useEffect(() => {
    try { setCollapsed(localStorage.getItem('sidebar-collapsed') === '1'); } catch {}
  }, []);
  useEffect(() => setOpen(false), [path]);
  function toggle() {
    setCollapsed((c) => {
      try { localStorage.setItem('sidebar-collapsed', c ? '0' : '1'); } catch {}
      return !c;
    });
  }

  const items = NAV;

  const body = (
    <div className="flex h-full flex-col">
      <div className={cn('flex h-14 items-center px-4', collapsed && 'lg:justify-center lg:px-0')}>
        {collapsed ? <span className="hidden lg:inline font-extrabold text-navy">D</span> : null}
        <Wordmark className={cn('text-base', collapsed && 'lg:hidden')} />
      </div>
      <nav className="flex-1 space-y-0.5 px-2">
        {items.map(({ href, label, icon: Icon }) => {
          const active = href === '/' ? path === '/' : path.startsWith(href);
          return (
            <Link key={href} href={href} title={label}
              className={cn('flex h-9 items-center gap-3 rounded-lg px-3 text-sm font-medium transition',
                active ? 'bg-navy text-white' : 'text-ink-muted hover:bg-navy-50 hover:text-ink',
                collapsed && 'lg:justify-center lg:px-0')}>
              <Icon className="h-4 w-4 shrink-0" />
              <span className={cn(collapsed && 'lg:hidden')}>{label}</span>
            </Link>
          );
        })}
      </nav>
      <div className="border-t border-line p-2 space-y-0.5">
        {isAdmin && (
          <Link href="/settings/team" title="Settings"
            className={cn('flex h-9 items-center gap-3 rounded-lg px-3 text-sm text-ink-muted hover:bg-navy-50 hover:text-ink', collapsed && 'lg:justify-center lg:px-0')}>
            <Settings className="h-4 w-4" /><span className={cn(collapsed && 'lg:hidden')}>Settings</span>
          </Link>
        )}
        <div className={cn('flex items-center gap-3 px-3 py-2', collapsed && 'lg:justify-center lg:px-0')}>
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-cream text-[11px] font-bold text-navy">{initials(name)}</span>
          <span className={cn('truncate text-sm font-semibold', collapsed && 'lg:hidden')}>{name}</span>
        </div>
        <form action="/api/auth/signout" method="post">
          <button title="Log out" className={cn('flex h-9 w-full items-center gap-3 rounded-lg px-3 text-sm text-ink-muted hover:bg-burgundy-50 hover:text-burgundy', collapsed && 'lg:justify-center lg:px-0')}>
            <LogOut className="h-4 w-4" /><span className={cn(collapsed && 'lg:hidden')}>Log out</span>
          </button>
        </form>
        <button onClick={toggle} className="hidden lg:flex h-8 w-full items-center justify-center rounded-lg text-ink-faint hover:text-ink" aria-label="Collapse sidebar">
          {collapsed ? <ChevronsRight className="h-4 w-4" /> : <ChevronsLeft className="h-4 w-4" />}
        </button>
      </div>
    </div>
  );

  return (
    <>
      <div className="lg:hidden sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-paper/90 px-4 backdrop-blur">
        <Wordmark className="text-base" />
        <button onClick={() => setOpen(true)} className="btn-ghost h-9 w-9 px-0" aria-label="Open menu"><Menu className="h-5 w-5" /></button>
      </div>
      {open && (
        <div className="lg:hidden fixed inset-0 z-40">
          <div className="absolute inset-0 bg-ink/30" onClick={() => setOpen(false)} />
          <aside className="absolute left-0 top-0 h-full w-72 bg-white shadow-xl">
            <button onClick={() => setOpen(false)} className="absolute right-3 top-3 btn-ghost h-8 w-8 px-0" aria-label="Close menu"><X className="h-4 w-4" /></button>
            {body}
          </aside>
        </div>
      )}
      <aside className={cn('hidden lg:block sticky top-0 h-dvh shrink-0 border-r border-line bg-white transition-[width]', collapsed ? 'w-16' : 'w-60')}>
        {body}
      </aside>
    </>
  );
}
