/**
 * Pure scheduling logic (DESIGN.md §7.2). No UI, DB, or timer side effects:
 * state in, new state out.
 */
import {
  addDays,
  addMinutes,
  differenceInMinutes,
  formatISO,
  isSameDay,
  parseISO,
  set,
  startOfDay,
} from 'date-fns';
import type { Task } from '../types';
import { endOfDay } from './deadline';
import { QUADRANT_RANK } from './priority';
import { snapToNextSlot } from './time';

/**
 * Deadline-follows-move (DESIGN_V5 §4): when a task is placed on a DIFFERENT
 * day than it was on, and its deadline was day-DERIVED (defaulted from the
 * day, not user-set), the deadline moves to the new day's end. Explicit
 * deadlines are left alone — the existing deadline-conflict dialog surfaces
 * any violation. Returns the (possibly updated) doneByLatest.
 */
function followDeadlineOnMove(
  task: Task,
  newStart: Date,
  dayEndsAt: string,
): string | undefined {
  if (!task.deadlineDerived || !task.doneByLatest) return task.doneByLatest;
  // Same-day placement (or first scheduling onto its own day) → unchanged.
  const oldDay = task.scheduledStart ? parseISO(task.scheduledStart) : parseISO(task.doneByLatest);
  if (isSameDay(oldDay, newStart)) return task.doneByLatest;
  return endOfDay(newStart, dayEndsAt);
}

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

// ---------------------------------------------------------------------------
// Explicit placement with conflict cascade (DESIGN_CALENDAR.md §4).
//
// The calendar and the creation form place tasks at explicit times. Unlike
// planSchedule (which reflows the whole day back-to-back), a placement moves
// one task and pushes back only the open tasks it now overlaps — each pushed
// start snapping to the NEXT 15-minute block — cascading while pushed tasks
// land on later ones. Gaps the user left on the calendar are preserved.
// ---------------------------------------------------------------------------

export interface DayWindow {
  dayStartsAt: string; // "08:00"
  dayEndsAt: string; // "23:00"
  /**
   * External calendar busy times (DESIGN_V3 §1.4): automated placement
   * treats these as immovable blocked time — pushed tasks and suggestions
   * flow around them. Explicit user placement may still overlap them
   * (that's the user's call).
   */
  busyBlocks?: { start: string; end: string }[];
}

/** One conflict-driven move, for the confirm-before-move dialog (§4.3). */
export interface Move {
  taskId: string;
  title: string;
  fromStart: string;
  toStart: string;
  toEnd: string;
}

export interface PlacementResult {
  tasks: Task[];
  /** Conflict-driven moves of OTHER tasks (the acted-on task is not listed). */
  moves: Move[];
}

/** Scheduled block length in minutes; falls back to the remaining work. */
function blockMinutes(t: Task): number {
  if (t.scheduledStart && t.scheduledEnd) {
    const len = differenceInMinutes(parseISO(t.scheduledEnd), parseISO(t.scheduledStart));
    if (len > 0) return len;
  }
  return Math.max(remainingMinutes(t), 1);
}

/**
 * Push back every open task the anchor now overlaps (§4.2/§4.3), snapping
 * each pushed start to the next 15-minute block. A pushed block that would
 * cross `dayEndsAt` rolls to the next day at `dayStartsAt` (§4.5). The
 * active task is never moved: it extends the chain instead, so tasks behind
 * it are pushed past its end.
 */
interface Interval {
  start: Date;
  end: Date;
}

const overlaps = (a: Interval, b: Interval) => a.start < b.end && a.end > b.start;

function cascadeFrom(tasks: Task[], anchor: Task, window: DayWindow): PlacementResult {
  // Every block moved so far (starting with the anchor). A task is pushed
  // exactly when it overlaps one of these; stationary tasks never cause
  // moves — pre-existing overlaps between untouched tasks are left alone.
  const placed: Interval[] = [
    { start: parseISO(anchor.scheduledStart!), end: parseISO(anchor.scheduledEnd!) },
  ];

  // External busy time (§1.4 v3): pushed tasks can't land on it, but it
  // never triggers a push by itself — only the anchor's chain does. It
  // therefore joins the free-slot search below, not the overlap test.
  const busy: Interval[] = (window.busyBlocks ?? []).map((b) => ({
    start: parseISO(b.start),
    end: parseISO(b.end),
  }));

  const candidates = tasks
    .filter(
      (t) =>
        t.id !== anchor.id &&
        (t.status === 'pending' || t.status === 'active' || t.status === 'deferred') &&
        t.scheduledStart &&
        t.scheduledEnd,
    )
    .sort((a, b) => a.scheduledStart!.localeCompare(b.scheduledStart!) || byPlanOrder(a, b));

  const moved = new Map<string, Task>();
  const moves: Move[] = [];

  for (const t of candidates) {
    const current: Interval = {
      start: parseISO(t.scheduledStart!),
      end: parseISO(t.scheduledEnd!),
    };
    if (!placed.some((p) => overlaps(current, p))) continue;

    if (t.status === 'active') {
      // A running task never moves; the chain flows around it instead.
      placed.push(current);
      continue;
    }

    // Find the first free slot at or after the blocking blocks — moved
    // tasks AND external busy time — on the 15-minute grid, rolling past
    // the day-end boundary into the next day's window (§4.5). Bounded to
    // avoid pathological loops.
    const len = blockMinutes(t);
    let start = current.start;
    for (let guard = 0; guard < 1000; guard += 1) {
      const blocking = [...placed, ...busy].filter((p) =>
        overlaps({ start, end: addMinutes(start, len) }, p),
      );
      if (blocking.length > 0) {
        const latestEnd = blocking.reduce((m, p) => (p.end > m ? p.end : m), blocking[0].end);
        start = snapToNextSlot(latestEnd);
        continue;
      }
      const boundary = timeOnDay(start, window.dayEndsAt);
      const windowStart = timeOnDay(start, window.dayStartsAt);
      if (addMinutes(start, len) > boundary && start > windowStart) {
        start = snapToNextSlot(timeOnDay(addDays(startOfDay(start), 1), window.dayStartsAt));
        continue;
      }
      break;
    }

    const end = addMinutes(start, len);
    moved.set(t.id, { ...t, scheduledStart: formatISO(start), scheduledEnd: formatISO(end) });
    moves.push({
      taskId: t.id,
      title: t.title,
      fromStart: t.scheduledStart!,
      toStart: formatISO(start),
      toEnd: formatISO(end),
    });
    placed.push({ start, end });
  }

  return {
    tasks: tasks.map((t) => (t.id === anchor.id ? anchor : (moved.get(t.id) ?? t))),
    moves,
  };
}

/**
 * Place a task at an explicit start (drag, or create-with-time). The start
 * snaps forward onto the 15-minute grid; the end is always derived
 * (start + block length, §2.1). Overlapped open tasks are pushed via
 * {@link cascadeFrom}.
 */
export function placeTaskAt(
  tasks: Task[],
  taskId: string,
  newStartIso: string,
  window: DayWindow,
): PlacementResult {
  const task = tasks.find((t) => t.id === taskId);
  if (!task || task.status === 'completed') return { tasks: tasks.slice(), moves: [] };

  const start = snapToNextSlot(parseISO(newStartIso));
  const end = addMinutes(start, Math.max(remainingMinutes(task), 1));
  const anchor: Task = {
    ...task,
    status: task.status === 'deferred' ? 'pending' : task.status,
    scheduledStart: formatISO(start),
    scheduledEnd: formatISO(end),
    // A day-derived deadline follows the task across days (§4 v5).
    doneByLatest: followDeadlineOnMove(task, start, window.dayEndsAt),
  };
  return cascadeFrom(tasks, anchor, window);
}

/**
 * Change a task's duration from the calendar (resize, §5.1). The new
 * duration is assumed already snapped to the grid; the end is re-derived and
 * newly overlapped tasks are pushed back.
 */
export function resizeTaskTo(
  tasks: Task[],
  taskId: string,
  newDurationMinutes: number,
  window: DayWindow,
): PlacementResult {
  const task = tasks.find((t) => t.id === taskId);
  if (!task || !task.scheduledStart || task.status === 'completed' || newDurationMinutes <= 0) {
    return { tasks: tasks.slice(), moves: [] };
  }

  const anchor: Task = {
    ...task,
    durationMinutes: newDurationMinutes,
    scheduledEnd: formatISO(addMinutes(parseISO(task.scheduledStart), newDurationMinutes)),
  };
  return cascadeFrom(tasks, anchor, window);
}

/**
 * Start now (§4.4): the task starts at the current minute — deliberately NOT
 * rounded to the grid, it genuinely starts now — and everything it overlaps
 * is pushed to the next 15-minute block. Worked example: starting a 20-minute
 * task at 3:03 occupies 3:03–3:23 and pushes a 3:00 task to 3:30.
 *
 * Status/timer changes are the stores' job; this only computes the schedule.
 */
export function startNowPlacement(
  tasks: Task[],
  taskId: string,
  now: Date,
  window: DayWindow,
): PlacementResult {
  const task = tasks.find((t) => t.id === taskId);
  if (!task || task.status === 'completed') return { tasks: tasks.slice(), moves: [] };

  const start = set(now, { seconds: 0, milliseconds: 0 });
  const end = addMinutes(start, Math.max(remainingMinutes(task), 1));
  const anchor: Task = {
    ...task,
    status: task.status === 'deferred' ? 'pending' : task.status,
    scheduledStart: formatISO(start),
    scheduledEnd: formatISO(end),
  };
  return cascadeFrom(tasks, anchor, window);
}

/**
 * Overlap choice (DESIGN_V3 §5): apply ONLY the acted-on task's new
 * schedule from a computed placement, leaving every would-be-pushed task
 * where it was, and mark the anchor as intentionally concurrent. Default
 * push behaviour elsewhere is untouched — overlap is opt-in per conflict.
 */
export function overlapPlacement(
  originalTasks: Task[],
  placement: PlacementResult,
  anchorId: string,
): PlacementResult {
  const anchor = placement.tasks.find((t) => t.id === anchorId);
  if (!anchor) return { tasks: originalTasks.slice(), moves: [] };
  return {
    tasks: originalTasks.map((t) =>
      t.id === anchorId ? { ...anchor, allowOverlap: true } : t,
    ),
    moves: [],
  };
}

/**
 * Extension push-back (§7.2 driven through the cascade): the active task's
 * block grows to `newEnd`; whatever it now overlaps snaps to the next
 * 15-minute block after it.
 */
export function extendPlacement(
  tasks: Task[],
  taskId: string,
  newEnd: Date,
  window: DayWindow,
): PlacementResult {
  const task = tasks.find((t) => t.id === taskId);
  if (!task || !task.scheduledStart) return { tasks: tasks.slice(), moves: [] };

  const anchor: Task = { ...task, scheduledEnd: formatISO(newEnd) };
  return cascadeFrom(tasks, anchor, window);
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
