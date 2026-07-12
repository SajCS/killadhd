/**
 * Greedy auto-suggestions (DESIGN.md §7.6). Pure: given the open tasks and
 * the time left before end-of-day, propose which tasks to defer. The result
 * is a proposal for the user to accept or adjust — callers must never apply
 * it silently.
 */
import { addMinutes, differenceInMinutes, parseISO } from 'date-fns';
import type { Task } from '../types';
import { QUADRANT_RANK } from './priority';
import { byPlanOrder, DAY_STARTS_AT, remainingMinutes } from './scheduler';

export interface SuggestionPlan {
  /** Tasks that fit before the boundary, in the order they were filled. */
  keep: Task[];
  /** Tasks that don't fit but still have slack: propose deferring to tomorrow. */
  defer: Task[];
  /** Tasks that neither fit today nor can wait (deadline would be missed). */
  conflicts: Task[];
  /** Minutes available between `now` and the day-end boundary. */
  availableMinutes: number;
  /** True when everything fits and there is nothing to suggest. */
  everythingFits: boolean;
}

/** Priority first (quadrant), then nearest deadline, then plan order. */
function byGreedyOrder(a: Task, b: Task): number {
  const rank = QUADRANT_RANK[a.quadrant] - QUADRANT_RANK[b.quadrant];
  if (rank !== 0) return rank;
  const da = a.doneByLatest ?? '9999';
  const db = b.doneByLatest ?? '9999';
  return da.localeCompare(db) || byPlanOrder(a, b);
}

function tomorrowStart(now: Date, dayStartsAt: string): Date {
  const [h, m] = dayStartsAt.split(':').map(Number);
  const t = new Date(now);
  t.setDate(t.getDate() + 1);
  t.setHours(h, m, 0, 0);
  return t;
}

/** A task has slack when it could still finish tomorrow before its deadline. */
function hasSlack(task: Task, now: Date, dayStartsAt: string): boolean {
  if (!task.doneByLatest) return true;
  const earliestTomorrowFinish = addMinutes(
    tomorrowStart(now, dayStartsAt),
    remainingMinutes(task),
  );
  return parseISO(task.doneByLatest).getTime() >= earliestTomorrowFinish.getTime();
}

function boundaryFor(now: Date, dayEndsAt: string): Date {
  const [h, m] = dayEndsAt.split(':').map(Number);
  const b = new Date(now);
  b.setHours(h, m, 0, 0);
  return b;
}

/**
 * Greedy fill of the remaining day:
 *
 * 1. Sort open tasks by priority, then nearest deadline.
 * 2. Fill the available time with the highest-priority tasks that fit
 *    (the active task always keeps its slot).
 * 3. Overflow with slack → propose deferring to tomorrow.
 * 4. Overflow without slack → unresolvable conflict for the user to decide.
 */
export function suggestPlan(
  tasks: Task[],
  now: Date,
  dayEndsAt: string,
  dayStartsAt: string = DAY_STARTS_AT,
): SuggestionPlan {
  const open = tasks.filter((t) => t.status === 'pending' || t.status === 'active');
  const availableMinutes = Math.max(differenceInMinutes(boundaryFor(now, dayEndsAt), now), 0);

  const keep: Task[] = [];
  const defer: Task[] = [];
  const conflicts: Task[] = [];
  let used = 0;

  // The active task is already underway; it is never proposed for deferral.
  for (const t of open.filter((t) => t.status === 'active')) {
    keep.push(t);
    used += remainingMinutes(t);
  }

  for (const t of open.filter((t) => t.status === 'pending').sort(byGreedyOrder)) {
    const need = remainingMinutes(t);
    if (used + need <= availableMinutes) {
      keep.push(t);
      used += need;
    } else if (hasSlack(t, now, dayStartsAt)) {
      defer.push(t);
    } else {
      conflicts.push(t);
    }
  }

  return {
    keep,
    defer,
    conflicts,
    availableMinutes,
    everythingFits: defer.length === 0 && conflicts.length === 0,
  };
}
