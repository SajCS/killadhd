/**
 * Deadline-follows-move (DESIGN_V5 §4): a day-DERIVED deadline moves with the
 * task to the new day's end; an EXPLICIT (user-set) deadline is left alone so
 * the existing deadline-conflict dialog can surface any violation.
 */
import { describe, expect, it } from 'vitest';
import { formatISO, parseISO } from 'date-fns';
import type { Task } from '../types';
import type { DayWindow } from './scheduler';
import { findDeadlineConflicts, placeTaskAt } from './scheduler';

const WINDOW: DayWindow = { dayStartsAt: '08:00', dayEndsAt: '23:00' };
const iso = (s: string) => formatISO(parseISO(s));

let counter = 0;
function makeTask(overrides: Partial<Task> = {}): Task {
  counter += 1;
  return {
    id: overrides.id ?? `task-${counter}`,
    title: overrides.id ?? `Task ${counter}`,
    durationMinutes: 60,
    quadrant: 'noturgent-important',
    status: 'pending',
    elapsedMinutes: 0,
    extensionsMinutes: 0,
    createdAt: `2026-07-12T06:00:00.${String(counter).padStart(3, '0')}Z`,
    originalQuadrant: 'noturgent-important',
    escalated: false,
    hasUnseenUpdate: false,
    allowOverlap: false,
    deadlineDerived: false,
    deferralCount: 0,
    sortOrder: counter,
    ...overrides,
  };
}

const deadlineOf = (tasks: Task[], id: string) =>
  tasks.find((t) => t.id === id)!.doneByLatest;

describe('day-derived deadline follows the task', () => {
  it('moves to the new day end when placed on a different day', () => {
    const t = makeTask({
      id: 't',
      deadlineDerived: true,
      scheduledStart: iso('2026-07-12T10:00:00'),
      scheduledEnd: iso('2026-07-12T11:00:00'),
      doneByLatest: iso('2026-07-12T23:00:00'), // Sun end-of-day
    });

    const { tasks } = placeTaskAt([t], 't', iso('2026-07-14T09:00:00'), WINDOW);
    // Moved to Tue → deadline becomes Tue 23:00.
    expect(deadlineOf(tasks, 't')).toBe(iso('2026-07-14T23:00:00'));
  });

  it('is unchanged when the task stays on the same day', () => {
    const t = makeTask({
      id: 't',
      deadlineDerived: true,
      scheduledStart: iso('2026-07-12T10:00:00'),
      scheduledEnd: iso('2026-07-12T11:00:00'),
      doneByLatest: iso('2026-07-12T23:00:00'),
    });

    const { tasks } = placeTaskAt([t], 't', iso('2026-07-12T14:00:00'), WINDOW);
    expect(deadlineOf(tasks, 't')).toBe(iso('2026-07-12T23:00:00'));
  });

  it('follows a backlog task onto its first scheduled day', () => {
    // Unscheduled: derived deadline was defaulted to today (the 12th).
    const t = makeTask({
      id: 't',
      deadlineDerived: true,
      doneByLatest: iso('2026-07-12T23:00:00'),
    });

    const { tasks } = placeTaskAt([t], 't', iso('2026-07-15T09:00:00'), WINDOW);
    expect(deadlineOf(tasks, 't')).toBe(iso('2026-07-15T23:00:00'));
  });
});

describe('explicit deadline is protected', () => {
  it('is NOT moved, and a cross-day move that violates it is flagged', () => {
    const t = makeTask({
      id: 't',
      deadlineDerived: false, // user-set
      scheduledStart: iso('2026-07-12T10:00:00'),
      scheduledEnd: iso('2026-07-12T11:00:00'),
      doneByLatest: iso('2026-07-12T17:00:00'), // hard Sun 5pm
    });

    const { tasks } = placeTaskAt([t], 't', iso('2026-07-14T09:00:00'), WINDOW);
    // Deadline untouched...
    expect(deadlineOf(tasks, 't')).toBe(iso('2026-07-12T17:00:00'));
    // ...and now the schedule (Tue) blows past it → conflict surfaces.
    expect(findDeadlineConflicts(tasks).map((c) => c.taskId)).toContain('t');
  });
});
