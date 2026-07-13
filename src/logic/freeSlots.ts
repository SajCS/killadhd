/**
 * Smart free-slot suggestions (DESIGN_V2 §8). Pure helper — not an
 * auto-scheduler: given a task's duration and a day's existing schedule,
 * propose bookable, task-sized options inside the day window. Larger gaps
 * are sliced into duration-sized, 15-min-aligned options (a 30-min task in
 * a free 1–2pm hour offers 1:00–1:30 and 1:30–2:00). The user chooses.
 */
import { addMinutes, isSameDay, set, startOfDay } from 'date-fns';
import type { Task } from '../types';
import type { DayWindow } from './scheduler';
import { snapToNextSlot } from './time';

export interface SlotOption {
  start: Date;
  end: Date;
}

function timeOn(day: Date, hhmm: string): Date {
  const [hours, minutes] = hhmm.split(':').map(Number);
  return set(startOfDay(day), { hours, minutes, seconds: 0, milliseconds: 0 });
}

interface Busy {
  start: Date;
  end: Date;
}

/**
 * Blocked intervals intersecting [from, to], merged and sorted: open
 * scheduled tasks plus any external calendar busy time on the window
 * (DESIGN_V3 §1.4 — suggestions must avoid meetings).
 */
function busyBlocks(tasks: Task[], from: Date, to: Date, window: DayWindow): Busy[] {
  const external: Busy[] = (window.busyBlocks ?? []).map((b) => ({
    start: new Date(b.start),
    end: new Date(b.end),
  }));
  const blocks = tasks
    .filter(
      (t) =>
        (t.status === 'pending' || t.status === 'active') && t.scheduledStart && t.scheduledEnd,
    )
    .map((t) => ({ start: new Date(t.scheduledStart!), end: new Date(t.scheduledEnd!) }))
    .concat(external)
    .filter((b) => b.end > from && b.start < to)
    .sort((a, b) => a.start.getTime() - b.start.getTime());

  const merged: Busy[] = [];
  for (const b of blocks) {
    const last = merged[merged.length - 1];
    if (last && b.start <= last.end) {
      if (b.end > last.end) last.end = b.end;
    } else {
      merged.push({ ...b });
    }
  }
  return merged;
}

export interface FreeSlotOptions {
  /** "Now" — on today, slots before this are not offered. */
  now?: Date;
  /** Max options offered per gap (default 3). */
  maxPerGap?: number;
  /** Max options overall (default 6). */
  maxTotal?: number;
}

/**
 * Bookable options for a task of `durationMinutes` on `day`, within the day
 * window, avoiding existing open tasks. Earliest-first.
 */
export function freeSlots(
  tasks: Task[],
  day: Date,
  durationMinutes: number,
  window: DayWindow,
  { now, maxPerGap = 3, maxTotal = 6 }: FreeSlotOptions = {},
): SlotOption[] {
  if (durationMinutes <= 0) return [];

  let windowStart = timeOn(day, window.dayStartsAt);
  const windowEnd = timeOn(day, window.dayEndsAt);
  if (now && isSameDay(day, now) && now > windowStart) windowStart = snapToNextSlot(now);
  if (windowStart >= windowEnd) return [];

  const busy = busyBlocks(tasks, windowStart, windowEnd, window);
  const gaps: Busy[] = [];
  let cursor = windowStart;
  for (const b of busy) {
    if (b.start > cursor) gaps.push({ start: cursor, end: b.start });
    if (b.end > cursor) cursor = b.end;
  }
  if (cursor < windowEnd) gaps.push({ start: cursor, end: windowEnd });

  const options: SlotOption[] = [];
  for (const gap of gaps) {
    let start = snapToNextSlot(gap.start);
    let inGap = 0;
    while (
      inGap < maxPerGap &&
      options.length < maxTotal &&
      addMinutes(start, durationMinutes) <= gap.end
    ) {
      options.push({ start, end: addMinutes(start, durationMinutes) });
      // Slice the gap task-sized, but keep every OFFERED start on the
      // 15-min grid (DESIGN_V3 §4: automation aligns; user values don't).
      start = snapToNextSlot(addMinutes(start, durationMinutes));
      inGap += 1;
    }
    if (options.length >= maxTotal) break;
  }
  return options;
}
