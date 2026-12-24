'use client';
// In-memory router for the preview: the whole app lives in one page. Each screen gets a #name in the
// address, so the browser's Back button and the app's "Назад" move between screens.
import { useSyncExternalStore } from 'react';

let state = { path: '/', search: '' };
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
const subscribe = (f: () => void) => { subs.add(f); return () => subs.delete(f); };

const toHash = (path: string) =>
  path === '/' ? '' : path.startsWith('/projects/') ? 'project-' + path.slice(10) : path.slice(1).replace(/\//g, '-');
const fromHash = (hash: string) => {
  const h = hash.replace(/^#/, '');
  if (!h) return '/';
  if (h.startsWith('project-')) return '/projects/' + h.slice(8);
  return h === 'settings-team' ? '/settings/team' : '/' + h;
};

if (typeof window !== 'undefined') {
  state = { path: fromHash(location.hash), search: '' };
  addEventListener('hashchange', () => {
    const path = fromHash(location.hash);
    if (path !== state.path) { state = { path, search: '' }; emit(); }
  });
}

export function navigate(href: string, replace = false) {
  const [path, search = ''] = href.split('?');
  const nextPath = path || state.path;
  const changed = nextPath !== state.path;
  state = { path: nextPath, search };
  if (typeof window !== 'undefined' && changed) {
    const h = toHash(nextPath);
    const url = location.pathname + location.search + (h ? '#' + h : '');
    if (replace) history.replaceState(null, '', url); else history.pushState(null, '', url);
    window.scrollTo({ top: 0 });
  }
  emit();
}

export function usePathname() { return useSyncExternalStore(subscribe, () => state.path, () => state.path); }
export function useSearchParams() {
  const search = useSyncExternalStore(subscribe, () => state.search, () => state.search);
  return new URLSearchParams(search) as unknown as URLSearchParams;
}
export function useRouter() {
  return {
    push: (h: string, _o?: unknown) => navigate(h),
    replace: (h: string, _o?: unknown) => navigate(h, true),
    refresh: () => emit(),
    back: () => { if (history.length > 1 && location.hash) history.back(); else navigate('/'); },
    forward: () => history.forward(), prefetch: () => {},
  };
}
export function redirect(h: string): never { navigate(h); throw new Error('redirect'); }
