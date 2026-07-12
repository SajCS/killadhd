/**
 * Pure priority logic (DESIGN.md §7.5): auto-escalation as deadlines
 * approach. Escalation only ever moves a task up in urgency — never down.
 */
import { differenceInMinutes, parseISO } from 'date-fns';
import type { Quadrant, Task } from '../types';

/** Doing order of the Eisenhower quadrants (lower = higher priority). */
export const QUADRANT_RANK: Record<Quadrant, number> = {
  'urgent-important': 0,
  'noturgent-important': 1,
  'urgent-notimportant': 2,
  'noturgent-notimportant': 3,
};

export const ESCALATION_WINDOW_HOURS = 24;

/** A task pushed to a later day this many times counts as "repeatedly deferred". */
export const REPEATED_DEFERRAL_THRESHOLD = 2;

/**
 * Escalation rule table (DESIGN.md §7.5):
 *
 * | Current quadrant        | Trigger                              | New quadrant        |
 * |-------------------------|--------------------------------------|---------------------|
 * | noturgent-important     | deadline ≤ 24h OR repeatedly deferred| urgent-important    |
 * | noturgent-notimportant  | deadline ≤ 24h                       | urgent-notimportant |
 * | (others)                | —                                    | unchanged           |
 */
function escalationTarget(task: Task, deadlineSoon: boolean, repeatedlyDeferred: boolean): Quadrant | null {
  switch (task.quadrant) {
    case 'noturgent-important':
      return deadlineSoon || repeatedlyDeferred ? 'urgent-important' : null;
    case 'noturgent-notimportant':
      return deadlineSoon ? 'urgent-notimportant' : null;
    default:
      return null;
  }
}

function isDeadlineSoon(task: Task, now: Date): boolean {
  if (!task.doneByLatest) return false;
  // A deadline exactly 24h away (or already past) counts as soon.
  return differenceInMinutes(parseISO(task.doneByLatest), now) <= ESCALATION_WINDOW_HOURS * 60;
}

/**
 * Apply the escalation pass to every open task. Returns a new array; tasks
 * that don't change are returned by reference so callers can diff cheaply.
 */
export function escalate(tasks: Task[], now: Date): Task[] {
  return tasks.map((task) => {
    if (task.status === 'completed') return task;

    const target = escalationTarget(
      task,
      isDeadlineSoon(task, now),
      task.deferralCount >= REPEATED_DEFERRAL_THRESHOLD,
    );
    if (target === null) return task;

    // Never de-escalate (rank must strictly improve).
    if (QUADRANT_RANK[target] >= QUADRANT_RANK[task.quadrant]) return task;

    return { ...task, quadrant: target, escalated: true };
  });
}
