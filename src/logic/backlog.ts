/**
 * Backlog procrastination guard (DESIGN_V2 §9): the backlog is useful, but
 * shouldn't become a place where tasks quietly rot. Pure helpers only —
 * the nudges they power stay supportive, never punishing.
 */
import { differenceInDays, parseISO } from 'date-fns';
import type { Task } from '../types';

/** Days a task may sit unscheduled before it's nudged. */
export const STALE_BACKLOG_DAYS = 2;

/** A backlog gets flagged as over-large past this size. */
export const BACKLOG_SOFT_CAP = 10;

export function isBacklog(task: Task): boolean {
  return (task.status === 'pending' || task.status === 'deferred') && !task.scheduledStart;
}

/** Days this task has sat in the backlog (created and never scheduled). */
export function backlogAgeDays(task: Task, now: Date): number {
  return differenceInDays(now, parseISO(task.createdAt));
}

/** Backlog tasks that have waited beyond the threshold, oldest first. */
export function staleBacklogTasks(
  tasks: Task[],
  now: Date,
  thresholdDays: number = STALE_BACKLOG_DAYS,
): Task[] {
  return tasks
    .filter((t) => isBacklog(t) && backlogAgeDays(t, now) >= thresholdDays)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}
