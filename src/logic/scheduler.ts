/**
 * Pure scheduling logic (DESIGN.md §7.2). No UI, DB, or timer side effects:
 * state in, new state out.
 */
import { addDays, addMinutes, formatISO, parseISO, set, startOfDay } from 'date-fns';
import type { Task } from '../types';
import { QUADRANT_RANK } from './priority';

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

/** Default start of the daily window (Settings.dayStartsAt overrides). */
export const DAY_STARTS_AT = '09:00';

function timeOnDay(day: Date, hhmm: string): Date {
  const [hours, minutes] = hhmm.split(':').map(Number);
  return set(startOfDay(day), { hours, minutes, seconds: 0, milliseconds: 0 });
}

/** Roll-over ordering (§7.4): priority first, then original plan order. */
function byPriorityThenPlanOrder(a: Task, b: Task): number {
  return QUADRANT_RANK[a.quadrant] - QUADRANT_RANK[b.quadrant] || byPlanOrder(a, b);
}

/**
 * Multi-day layout with end-of-day roll-over (DESIGN.md §7.4).
 *
 * Tasks are laid out back-to-back from `now`. A task whose start would reach,
 * or whose end would cross, the `dayEndsAt` boundary rolls to the next day
 * (starting at DAY_STARTS_AT), ordered by priority then original order, ahead
 * of anything that rolls later. Cascades across days as needed. Tasks with
 * status 'deferred' are placed from tomorrow onwards. A task too long to fit
 * even an empty day is scheduled at the top of a day anyway rather than
 * cascading forever.
 */
export function planSchedule(
  tasks: Task[],
  now: Date,
  dayEndsAt: string,
  dayStartsAt: string = DAY_STARTS_AT,
): Task[] {
  const open = tasks.filter((t) => t.status === 'pending' || t.status === 'active');
  const deferred = tasks.filter((t) => t.status === 'deferred');

  const queues = new Map<number, Task[]>(); // day offset → queue
  queues.set(0, open.slice().sort(byPlanOrder));
  if (deferred.length > 0) queues.set(1, deferred.slice().sort(byPriorityThenPlanOrder));

  const placed = new Map<string, Task>();

  for (let day = 0; queues.size > 0 && day < 3650; day += 1) {
    const queue = queues.get(day);
    queues.delete(day);
    if (!queue || queue.length === 0) continue;

    const dayDate = addDays(now, day);
    const boundary = timeOnDay(dayDate, dayEndsAt);
    let cursor = day === 0 ? now : timeOnDay(dayDate, dayStartsAt);
    if (day > 0 && cursor >= boundary) cursor = startOfDay(dayDate); // degenerate settings
    const overflow: Task[] = [];
    let placedToday = 0;

    for (const task of queue) {
      const end = addMinutes(cursor, remainingMinutes(task));
      const startsAtOrPastBoundary = cursor >= boundary;
      const crossesBoundary = end > boundary;
      const dayIsEmpty = placedToday === 0 && day > 0;

      // The active task always keeps running where it is; and a task that
      // cannot fit any day is placed at the top of one instead of cascading.
      if (task.status !== 'active' && (startsAtOrPastBoundary || (crossesBoundary && !dayIsEmpty))) {
        overflow.push(task);
        continue;
      }

      placed.set(task.id, {
        ...task,
        scheduledStart: formatISO(cursor),
        scheduledEnd: formatISO(end),
      });
      cursor = end;
      placedToday += 1;
    }

    if (overflow.length > 0) {
      const next = queues.get(day + 1) ?? [];
      queues.set(day + 1, [...overflow.sort(byPriorityThenPlanOrder), ...next]);
    }
  }

  return tasks.map((t) => placed.get(t.id) ?? t);
}

export interface DeadlineConflict {
  taskId: string;
  title: string;
  /** How many minutes past the deadline the task is scheduled to finish. */
  overrunMinutes: number;
}

/**
 * Done-by-latest constraint (DESIGN.md §7.3): a conflict exists when an open
 * task's scheduledEnd lands strictly after its doneByLatest. Finishing
 * exactly at the deadline is allowed.
 */
export function findDeadlineConflicts(tasks: Task[]): DeadlineConflict[] {
  const conflicts: DeadlineConflict[] = [];
  for (const t of tasks) {
    if (t.status === 'completed' || !t.doneByLatest || !t.scheduledEnd) continue;
    const overrunMs = parseISO(t.scheduledEnd).getTime() - parseISO(t.doneByLatest).getTime();
    if (overrunMs > 0) {
      conflicts.push({ taskId: t.id, title: t.title, overrunMinutes: Math.ceil(overrunMs / 60_000) });
    }
  }
  return conflicts;
}
