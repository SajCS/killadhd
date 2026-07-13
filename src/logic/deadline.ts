/**
 * Deadline rules (DESIGN_V2 §7): every category except Whenever requires a
 * deadline. When the user doesn't set one it defaults to the end of the
 * task's day — the chosen start day, or today for backlog tasks.
 */
import { addDays, formatISO, parseISO, set, startOfDay } from 'date-fns';
import type { Quadrant } from '../types';

/** Whenever tasks are the only ones allowed to float without a deadline. */
export function requiresDeadline(quadrant: Quadrant): boolean {
  return quadrant !== 'noturgent-notimportant';
}

/** ISO datetime for `dayEndsAt` on the given day. */
export function endOfDay(day: Date, dayEndsAt: string): string {
  const [hours, minutes] = dayEndsAt.split(':').map(Number);
  return formatISO(set(startOfDay(day), { hours, minutes, seconds: 0, milliseconds: 0 }));
}

/**
 * The §7.1 default: end of the chosen start day; end of today when the task
 * has no start yet.
 */
export function defaultDeadline(
  startIso: string | undefined,
  dayEndsAt: string,
  now: Date,
): string {
  return endOfDay(startIso ? parseISO(startIso) : now, dayEndsAt);
}

/** Quick presets (§7.2), rendered next to the custom picker. */
export const DEADLINE_PRESETS: { label: string; days: number }[] = [
  { label: 'End of today', days: 0 },
  { label: 'In 3 days', days: 3 },
  { label: 'In 5 days', days: 5 },
  { label: 'In 7 days', days: 7 },
];

export function presetDeadline(days: number, dayEndsAt: string, now: Date): string {
  return endOfDay(addDays(now, days), dayEndsAt);
}
