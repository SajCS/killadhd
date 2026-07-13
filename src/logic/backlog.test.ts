/**
 * Backlog guard (DESIGN_V2 §9): stale detection is age-based, applies only
 * to genuinely unscheduled open tasks, and lists oldest first.
 */
import { describe, expect, it } from 'vitest';
import { formatISO, parseISO, subDays } from 'date-fns';
import type { Task } from '../types';
import { newTask } from '../types';
import { backlogAgeDays, isBacklog, staleBacklogTasks } from './backlog';

const NOW = parseISO('2026-07-13T12:00:00');

function make(id: string, ageDays: number, overrides: Partial<Task> = {}): Task {
  return {
    ...newTask({ title: id, durationMinutes: 30, quadrant: 'noturgent-important' }),
    id,
    createdAt: formatISO(subDays(NOW, ageDays)),
    ...overrides,
  };
}

describe('backlog guard', () => {
  it('flags unscheduled tasks past the threshold, oldest first', () => {
    const fresh = make('fresh', 1);
    const stale = make('stale', 3);
    const ancient = make('ancient', 7);
    expect(staleBacklogTasks([fresh, stale, ancient], NOW).map((t) => t.id)).toEqual([
      'ancient',
      'stale',
    ]);
  });

  it('scheduled and completed tasks are never backlog', () => {
    const scheduled = make('s', 5, {
      scheduledStart: formatISO(NOW),
      scheduledEnd: formatISO(NOW),
    });
    const done = make('d', 5, { status: 'completed' });
    expect(isBacklog(scheduled)).toBe(false);
    expect(isBacklog(done)).toBe(false);
    expect(staleBacklogTasks([scheduled, done], NOW)).toEqual([]);
  });

  it('deferred-without-schedule counts as backlog', () => {
    const deferred = make('def', 4, { status: 'deferred' });
    expect(staleBacklogTasks([deferred], NOW).map((t) => t.id)).toEqual(['def']);
  });

  it('backlogAgeDays counts whole days since creation', () => {
    expect(backlogAgeDays(make('x', 3), NOW)).toBe(3);
    expect(backlogAgeDays(make('y', 0), NOW)).toBe(0);
  });
});
