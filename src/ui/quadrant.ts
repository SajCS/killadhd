/**
 * Eisenhower quadrant presentation (DESIGN.md §6 colours;
 * DESIGN_CALENDAR.md §6 labels and hover help). Enum values are unchanged —
 * only how they are displayed.
 */
import type { Quadrant } from '../types';

export interface QuadrantMeta {
  label: string;
  /** Hover tooltip describing what belongs in this quadrant. */
  help: string;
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
    label: 'Do First',
    help: 'Important and time-sensitive — a deadline is close and it matters. Do before anything else.',
    badge:
      'bg-red-500/15 text-red-700 border-red-500/40 dark:text-red-400',
    dot: 'bg-red-500',
  },
  'noturgent-important': {
    label: 'Schedule',
    help: "Important but not yet time-sensitive — give it planned time so it doesn't turn into a last-minute rush.",
    badge:
      'bg-blue-500/15 text-blue-700 border-blue-500/40 dark:text-blue-400',
    dot: 'bg-blue-500',
  },
  'urgent-notimportant': {
    label: 'Quick / Delegate',
    help: 'Time-sensitive but not very important — do it fast, batch it, or hand it off.',
    badge:
      'bg-amber-500/15 text-amber-700 border-amber-500/40 dark:text-amber-400',
    dot: 'bg-amber-500',
  },
  'noturgent-notimportant': {
    label: 'Whenever',
    help: 'Not important and not time-sensitive — do it when you have spare time, or drop it.',
    badge:
      'bg-zinc-500/15 text-zinc-600 border-zinc-500/40 dark:text-zinc-400',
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
