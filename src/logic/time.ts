/**
 * Slot-granularity time helpers (DESIGN_CALENDAR.md §2.3, amended by
 * DESIGN_V2.md §4.1).
 *
 * All schedulable time — start times, durations, calendar slots — lives on a
 * 15-minute grid. Pushed tasks snap *forward* to the next block; durations
 * the user types round to the nearest block (ties round up).
 */
import { addMinutes, formatISO, parseISO } from 'date-fns';

/** Fixed scheduling granularity (documented constant, DESIGN_V2 §4.1/§12). */
export const SLOT_MINUTES = 15;

/** Round a minute count to the nearest slot; ties round up. 0 stays 0. */
export function roundToSlot(minutes: number): number {
  return Math.floor(minutes / SLOT_MINUTES + 0.5) * SLOT_MINUTES;
}

/**
 * Round a duration for storage: nearest slot, ties up, but never below one
 * slot (a task can't take 0 minutes).
 */
export function roundDuration(minutes: number): number {
  return Math.max(roundToSlot(minutes), SLOT_MINUTES);
}

/**
 * Snap a date forward to the next slot boundary. A date already on the grid
 * is left unchanged (3:23 → 3:30, 3:30 → 3:30). Seconds/millis are cleared.
 */
export function snapToNextSlot(date: Date): Date {
  const clean = new Date(date);
  clean.setSeconds(0, 0);
  const rem = clean.getMinutes() % SLOT_MINUTES;
  const bumped = rem === 0 && clean.getTime() >= date.getTime() ? clean : addMinutes(clean, SLOT_MINUTES - rem);
  return bumped;
}

/** ISO-string flavour of {@link snapToNextSlot}. */
export function snapIsoToNextSlot(iso: string): string {
  return formatISO(snapToNextSlot(parseISO(iso)));
}

/** Format minutes as a human duration: 45 → "45m", 80 → "1h 20m", 120 → "2h". */
export function formatDuration(totalMinutes: number): string {
  const rounded = Math.round(totalMinutes);
  const h = Math.floor(rounded / 60);
  const m = rounded % 60;
  if (h === 0) return `${m}m`;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}
