import { describe, expect, it } from 'vitest';
import { formatISO, parseISO } from 'date-fns';
import type { Task } from '../types';
import { findDeadlineConflicts, planSchedule } from './scheduler';

const NOW = parseISO('2026-07-12T21:00:00');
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

const startOf = (tasks: Task[], id: string) => {
  const t = tasks.find((x) => x.id === id)!;
  return t.scheduledStart!;
};

describe('planSchedule end-of-day roll-over (§7.4)', () => {
  it('keeps tasks that fit before the boundary on today', () => {
    const a = makeTask({ id: 'a', durationMinutes: 60 }); // 21:00–22:00
    const b = makeTask({ id: 'b', durationMinutes: 60 }); // 22:00–23:00 (exactly at boundary)
    const out = planSchedule([a, b], NOW, DAY_END);

    expect(startOf(out, 'a')).toBe(formatISO(parseISO('2026-07-12T21:00:00')));
    expect(out.find((t) => t.id === 'b')!.scheduledEnd).toBe(
      formatISO(parseISO('2026-07-12T23:00:00')),
    );
  });

  it('a task whose end would cross the boundary rolls to the next morning', () => {
    const a = makeTask({ id: 'a', durationMinutes: 90 }); // 21:00–22:30
    const b = makeTask({ id: 'b', durationMinutes: 60 }); // would be 22:30–23:30 → rolls
    const out = planSchedule([a, b], NOW, DAY_END);

    expect(startOf(out, 'b')).toBe(formatISO(parseISO('2026-07-13T09:00:00')));
  });

  it('a task whose start reaches the boundary rolls over', () => {
    const a = makeTask({ id: 'a', durationMinutes: 120 }); // 21:00–23:00
    const b = makeTask({ id: 'b', durationMinutes: 30 }); // would start exactly 23:00 → rolls
    const out = planSchedule([a, b], NOW, DAY_END);

    expect(startOf(out, 'b')).toBe(formatISO(parseISO('2026-07-13T09:00:00')));
  });

  it('rolled tasks are ordered by priority then original order, ahead of later overflow', () => {
    const filler = makeTask({ id: 'filler', sortOrder: 1, durationMinutes: 110 }); // 21:00–22:50
    const low = makeTask({ id: 'low', quadrant: 'noturgent-notimportant', sortOrder: 2, durationMinutes: 30 });
    const high = makeTask({ id: 'high', quadrant: 'urgent-important', sortOrder: 3, durationMinutes: 30 });
    const out = planSchedule([filler, low, high], NOW, DAY_END);

    // Both roll; despite 'low' coming first in plan order, 'high' leads tomorrow.
    expect(startOf(out, 'high')).toBe(formatISO(parseISO('2026-07-13T09:00:00')));
    expect(startOf(out, 'low')).toBe(formatISO(parseISO('2026-07-13T09:30:00')));
  });

  it('cascades across multiple days when a day overflows again', () => {
    // 14h of work per day fits (09:00–23:00); give three 10h tasks from 21:00.
    const a = makeTask({ id: 'a', durationMinutes: 600 });
    const b = makeTask({ id: 'b', durationMinutes: 600 });
    const c = makeTask({ id: 'c', durationMinutes: 600 });
    const out = planSchedule([a, b, c], NOW, DAY_END);

    expect(startOf(out, 'a')).toBe(formatISO(parseISO('2026-07-13T09:00:00'))); // today can't hold 10h
    expect(startOf(out, 'b')).toBe(formatISO(parseISO('2026-07-14T09:00:00'))); // 19:00 start would cross 23:00
    expect(startOf(out, 'c')).toBe(formatISO(parseISO('2026-07-15T09:00:00')));
  });

  it('a task longer than a whole day is placed at the top of a day, not cascaded forever', () => {
    const huge = makeTask({ id: 'huge', durationMinutes: 24 * 60 });
    const out = planSchedule([huge], NOW, DAY_END);
    expect(startOf(out, 'huge')).toBe(formatISO(parseISO('2026-07-13T09:00:00')));
  });

  it('the active task never rolls over', () => {
    const active = makeTask({ id: 'active', status: 'active', durationMinutes: 300 }); // 21:00–02:00
    const out = planSchedule([active], NOW, DAY_END);
    expect(startOf(out, 'active')).toBe(formatISO(parseISO('2026-07-12T21:00:00')));
  });

  it('deferred tasks are planned from tomorrow', () => {
    const today = makeTask({ id: 'today', durationMinutes: 30 });
    const deferred = makeTask({ id: 'deferred', status: 'deferred', durationMinutes: 30 });
    const out = planSchedule([today, deferred], NOW, DAY_END);

    expect(startOf(out, 'today')).toBe(formatISO(parseISO('2026-07-12T21:00:00')));
    expect(startOf(out, 'deferred')).toBe(formatISO(parseISO('2026-07-13T09:00:00')));
  });

  it('handles an empty schedule', () => {
    expect(planSchedule([], NOW, DAY_END)).toEqual([]);
  });

  it('honours a custom dayStartsAt for rolled-over tasks (§2.4)', () => {
    const a = makeTask({ id: 'a', durationMinutes: 90 }); // 21:00–22:30
    const b = makeTask({ id: 'b', durationMinutes: 60 }); // rolls to tomorrow
    const out = planSchedule([a, b], NOW, DAY_END, '07:30');

    expect(startOf(out, 'b')).toBe(formatISO(parseISO('2026-07-13T07:30:00')));
  });
});

describe('findDeadlineConflicts (§7.3)', () => {
  it('flags a task scheduled to end past its deadline with the overrun', () => {
    const t = makeTask({
      id: 'late',
      scheduledStart: '2026-07-12T21:00:00Z',
      scheduledEnd: '2026-07-12T22:00:00Z',
      doneByLatest: '2026-07-12T21:30:00Z',
    });
    const conflicts = findDeadlineConflicts([t]);
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]).toMatchObject({ taskId: 'late', overrunMinutes: 30 });
  });

  it('ending exactly at the deadline is not a conflict (boundary case)', () => {
    const t = makeTask({
      scheduledEnd: '2026-07-12T22:00:00Z',
      doneByLatest: '2026-07-12T22:00:00Z',
    });
    expect(findDeadlineConflicts([t])).toHaveLength(0);
  });

  it('ignores completed tasks and tasks without deadline or schedule', () => {
    const done = makeTask({
      status: 'completed',
      scheduledEnd: '2026-07-12T22:00:00Z',
      doneByLatest: '2026-07-12T21:00:00Z',
    });
    const noDeadline = makeTask({ scheduledEnd: '2026-07-12T22:00:00Z' });
    const unscheduled = makeTask({ doneByLatest: '2026-07-12T21:00:00Z' });
    expect(findDeadlineConflicts([done, noDeadline, unscheduled])).toHaveLength(0);
  });
});
