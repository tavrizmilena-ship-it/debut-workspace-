'use client';
// In-memory router for the preview: the whole app lives in one page, so screens switch without reloads.
import { useSyncExternalStore } from 'react';

let state = { path: '/', search: '' };
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
const subscribe = (f: () => void) => { subs.add(f); return () => subs.delete(f); };

export function navigate(href: string) {
  const [path, search = ''] = href.split('?');
  state = { path: path || state.path, search };
  emit();
  if (typeof window !== 'undefined' && path && path !== '/') window.scrollTo({ top: 0 });
}

export function usePathname() { return useSyncExternalStore(subscribe, () => state.path, () => state.path); }
export function useSearchParams() {
  const search = useSyncExternalStore(subscribe, () => state.search, () => state.search);
  return new URLSearchParams(search) as unknown as URLSearchParams;
}
export function useRouter() {
  return {
    push: (h: string, _o?: unknown) => navigate(h), replace: (h: string, _o?: unknown) => navigate(h),
    refresh: () => emit(), back: () => navigate('/'), forward: () => {}, prefetch: () => {},
  };
}
export function redirect(h: string): never { navigate(h); throw new Error('redirect'); }
