/**
 * Eisenhower quadrant presentation (DESIGN.md §6 colour mapping).
 */
import type { Quadrant } from '../types';

export interface QuadrantMeta {
  label: string;
  hint: string;
  /** Tailwind classes for badges/cards. */
  badge: string;
  dot: string;
}

export const QUADRANTS: Quadrant[] = [
  'urgent-important',
  'noturgent-important',
  'urgent-notimportant',
  'noturgent-notimportant',
];

export const QUADRANT_META: Record<Quadrant, QuadrantMeta> = {
  'urgent-important': {
    label: 'Urgent & important',
    hint: 'do first',
    badge: 'bg-red-500/15 text-red-400 border-red-500/40',
    dot: 'bg-red-500',
  },
  'noturgent-important': {
    label: 'Important, not urgent',
    hint: 'schedule',
    badge: 'bg-blue-500/15 text-blue-400 border-blue-500/40',
    dot: 'bg-blue-500',
  },
  'urgent-notimportant': {
    label: 'Urgent, not important',
    hint: 'delegate / quick',
    badge: 'bg-amber-500/15 text-amber-400 border-amber-500/40',
    dot: 'bg-amber-500',
  },
  'noturgent-notimportant': {
    label: 'Neither',
    hint: 'eliminate',
    badge: 'bg-zinc-500/15 text-zinc-400 border-zinc-500/40',
    dot: 'bg-zinc-500',
  },
};

export function formatMinutes(totalMinutes: number): string {
  const rounded = Math.round(totalMinutes);
  const h = Math.floor(rounded / 60);
  const m = rounded % 60;
  if (h === 0) return `${m}m`;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

export function formatCountdown(ms: number): string {
  const totalSeconds = Math.max(Math.ceil(ms / 1000), 0);
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${m}:${ss}`;
}
