/**
 * Pure scheduling logic (DESIGN.md §7.2). No UI, DB, or timer side effects:
 * state in, new state out.
 */
import { addMinutes, formatISO, parseISO } from 'date-fns';
import type { Task } from '../types';

/** Minutes still needed to finish a task in this session. */
export function remainingMinutes(task: Task): number {
  return Math.max(task.durationMinutes + task.extensionsMinutes - task.elapsedMinutes, 0);
}

/** Stable ordering of a day's plan: manual order, then creation time. */
export function byPlanOrder(a: Task, b: Task): number {
  return a.sortOrder - b.sortOrder || a.createdAt.localeCompare(b.createdAt);
}

function shiftIso(iso: string, deltaMinutes: number): string {
  return formatISO(addMinutes(parseISO(iso), deltaMinutes));
}

/**
 * Push-back: shift every task scheduled after `fromTaskId` by `deltaMinutes`.
 *
 * "Subsequent" means a later `scheduledStart` than the from-task (ties broken
 * by plan order). Tasks without a schedule, and completed tasks, are left
 * untouched. Returns a new array; input is not mutated.
 */
export function reschedule(tasks: Task[], fromTaskId: string, deltaMinutes: number): Task[] {
  if (deltaMinutes === 0) return tasks.slice();

  const from = tasks.find((t) => t.id === fromTaskId);
  if (!from) return tasks.slice();

  const isSubsequent = (t: Task): boolean => {
    if (t.id === from.id || t.status === 'completed') return false;
    if (!t.scheduledStart) return false;
    if (!from.scheduledStart) return byPlanOrder(from, t) < 0;
    const cmp = t.scheduledStart.localeCompare(from.scheduledStart);
    return cmp !== 0 ? cmp > 0 : byPlanOrder(from, t) < 0;
  };

  return tasks.map((t) =>
    isSubsequent(t)
      ? {
          ...t,
          scheduledStart: t.scheduledStart ? shiftIso(t.scheduledStart, deltaMinutes) : undefined,
          scheduledEnd: t.scheduledEnd ? shiftIso(t.scheduledEnd, deltaMinutes) : undefined,
        }
      : t,
  );
}

/**
 * Lay out the day: assign back-to-back scheduledStart/scheduledEnd to the
 * active task (if any) and all pending tasks, in plan order, starting at
 * `now`. Completed and deferred tasks keep their fields untouched.
 */
export function planDay(tasks: Task[], now: Date): Task[] {
  let cursor = now;
  return tasks
    .slice()
    .sort(byPlanOrder)
    .map((t) => {
      if (t.status !== 'pending' && t.status !== 'active') return t;
      const start = cursor;
      const end = addMinutes(start, remainingMinutes(t));
      cursor = end;
      return { ...t, scheduledStart: formatISO(start), scheduledEnd: formatISO(end) };
    });
}
