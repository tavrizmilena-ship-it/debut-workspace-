import { Folder, Handshake, Lock, MapPin, Megaphone, Mic, PenLine, Swords, Users, type LucideIcon } from 'lucide-react';
import type { Project } from './types';
import { cn } from './utils';

const ICONS: Record<string, LucideIcon> = {
  lock: Lock, megaphone: Megaphone, handshake: Handshake, mic: Mic, swords: Swords, 'map-pin': MapPin, users: Users, pen: PenLine, folder: Folder,
};

/** A project's coloured tile with its icon — the same everywhere, so a project is recognisable at a glance. */
export function ProjectIcon({ project, size = 'md', className }: { project: Pick<Project, 'icon' | 'color'>; size?: 'sm' | 'md' | 'lg'; className?: string }) {
  const Icon = ICONS[project.icon] ?? Folder;
  const box = size === 'sm' ? 'h-5 w-5 rounded-md' : size === 'lg' ? 'h-12 w-12 rounded-xl' : 'h-7 w-7 rounded-lg';
  const ic = size === 'sm' ? 'h-3 w-3' : size === 'lg' ? 'h-6 w-6' : 'h-3.5 w-3.5';
  return (
    <span className={cn('inline-grid shrink-0 place-items-center text-white', box, className)} style={{ background: project.color }}>
      <Icon className={ic} strokeWidth={2.2} />
    </span>
  );
}

/** Light tint of a project colour for backgrounds. */
export const tint = (hex: string, alpha = 0.1) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
};
