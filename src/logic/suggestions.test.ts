import { describe, expect, it } from 'vitest';
import { parseISO } from 'date-fns';
import type { Task } from '../types';
import { suggestPlan } from './suggestions';

const NOW = parseISO('2026-07-12T20:00:00'); // 3h before the 23:00 boundary
const DAY_END = '23:00';

let counter = 0;
function makeTask(overrides: Partial<Task> = {}): Task {
  counter += 1;
  return {
    id: overrides.id ?? `task-${counter}`,
    title: `Task ${counter}`,
    durationMinutes: 60,
    quadrant: 'noturgent-important',
    status: 'pending',
    elapsedMinutes: 0,
    extensionsMinutes: 0,
    createdAt: `2026-07-12T09:00:00.${String(counter).padStart(3, '0')}Z`,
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

const ids = (tasks: Task[]) => tasks.map((t) => t.id);

describe('suggestPlan (greedy, §7.6)', () => {
  it('proposes nothing when everything fits', () => {
    const plan = suggestPlan(
      [makeTask({ durationMinutes: 90 }), makeTask({ durationMinutes: 90 })],
      NOW,
      DAY_END,
    );
    expect(plan.everythingFits).toBe(true);
    expect(plan.defer).toHaveLength(0);
    expect(plan.conflicts).toHaveLength(0);
    expect(plan.availableMinutes).toBe(180);
  });

  it('fills with highest priority first and proposes deferring the rest', () => {
    const q1 = makeTask({ id: 'q1', quadrant: 'urgent-important', durationMinutes: 120 });
    const q2 = makeTask({ id: 'q2', quadrant: 'noturgent-important', durationMinutes: 120 });
    const q4 = makeTask({ id: 'q4', quadrant: 'noturgent-notimportant', durationMinutes: 60 });

    const plan = suggestPlan([q4, q2, q1], NOW, DAY_END);

    expect(ids(plan.keep)).toEqual(['q1', 'q4']); // q1 (120) + q4 (60) = 180
    expect(ids(plan.defer)).toEqual(['q2']);
    expect(plan.everythingFits).toBe(false);
  });

  it('breaks priority ties by nearest deadline', () => {
    const later = makeTask({ id: 'later', durationMinutes: 120, doneByLatest: '2026-07-15T12:00:00' });
    const sooner = makeTask({ id: 'sooner', durationMinutes: 120, doneByLatest: '2026-07-14T12:00:00' });

    const plan = suggestPlan([later, sooner], NOW, DAY_END);

    expect(ids(plan.keep)).toEqual(['sooner']);
    expect(ids(plan.defer)).toEqual(['later']);
  });

  it('flags overflow with a deadline today as an unresolvable conflict', () => {
    const filler = makeTask({ id: 'filler', quadrant: 'urgent-important', durationMinutes: 180 });
    const dueToday = makeTask({ id: 'due-today', durationMinutes: 60, doneByLatest: '2026-07-12T22:30:00' });

    const plan = suggestPlan([filler, dueToday], NOW, DAY_END);

    expect(ids(plan.keep)).toEqual(['filler']);
    expect(ids(plan.conflicts)).toEqual(['due-today']);
    expect(plan.defer).toHaveLength(0);
  });

  it('deadline slack boundary: finishing tomorrow exactly at the deadline still counts', () => {
    const filler = makeTask({ id: 'filler', quadrant: 'urgent-important', durationMinutes: 180 });
    // Tomorrow 09:00 + 60min = 10:00 — deadline exactly 10:00 → slack.
    const cutsItFine = makeTask({ id: 'fine', durationMinutes: 60, doneByLatest: '2026-07-13T10:00:00' });
    // Deadline 09:59 → cannot make it tomorrow either → conflict.
    const misses = makeTask({ id: 'misses', durationMinutes: 60, doneByLatest: '2026-07-13T09:59:00' });

    const plan = suggestPlan([filler, cutsItFine, misses], NOW, DAY_END);

    expect(ids(plan.defer)).toEqual(['fine']);
    expect(ids(plan.conflicts)).toEqual(['misses']);
  });

  it('the active task is always kept, and its remaining time counts against the budget', () => {
    const active = makeTask({
      id: 'active',
      status: 'active',
      quadrant: 'noturgent-notimportant',
      durationMinutes: 120,
      elapsedMinutes: 0,
    });
    const pendingHigh = makeTask({ id: 'high', quadrant: 'urgent-important', durationMinutes: 120 });

    const plan = suggestPlan([active, pendingHigh], NOW, DAY_END);

    expect(ids(plan.keep)).toEqual(['active']);
    expect(ids(plan.defer)).toEqual(['high']);
  });

  it('returns zero available time after the boundary instead of negative', () => {
    const lateNow = parseISO('2026-07-12T23:30:00');
    const plan = suggestPlan([makeTask({ durationMinutes: 30 })], lateNow, DAY_END);
    expect(plan.availableMinutes).toBe(0);
    expect(plan.keep).toHaveLength(0);
    expect(plan.defer).toHaveLength(1);
  });

  it('handles an empty task list', () => {
    const plan = suggestPlan([], NOW, DAY_END);
    expect(plan.everythingFits).toBe(true);
    expect(plan.keep).toEqual([]);
  });
});
