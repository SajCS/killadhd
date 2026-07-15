import { describe, expect, it } from 'vitest';
import { formatISO, parseISO } from 'date-fns';
import type { Task } from '../types';
import { planDay, remainingMinutes, reschedule } from './scheduler';

let counter = 0;
function makeTask(overrides: Partial<Task> = {}): Task {
  counter += 1;
  return {
    id: overrides.id ?? `task-${counter}`,
    title: overrides.title ?? `Task ${counter}`,
    durationMinutes: 30,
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

const iso = (s: string) => formatISO(parseISO(s));

describe('remainingMinutes', () => {
  it('is duration plus extensions minus elapsed', () => {
    const t = makeTask({ durationMinutes: 30, extensionsMinutes: 10, elapsedMinutes: 25 });
    expect(remainingMinutes(t)).toBe(15);
  });

  it('never goes negative', () => {
    const t = makeTask({ durationMinutes: 10, elapsedMinutes: 45 });
    expect(remainingMinutes(t)).toBe(0);
  });
});

describe('reschedule (push-back, §7.2)', () => {
  it('shifts subsequent scheduled tasks by delta', () => {
    const a = makeTask({
      id: 'a',
      scheduledStart: iso('2026-07-12T10:00:00Z'),
      scheduledEnd: iso('2026-07-12T10:30:00Z'),
    });
    const b = makeTask({
      id: 'b',
      scheduledStart: iso('2026-07-12T10:30:00Z'),
      scheduledEnd: iso('2026-07-12T11:00:00Z'),
    });
    const c = makeTask({
      id: 'c',
      scheduledStart: iso('2026-07-12T11:00:00Z'),
      scheduledEnd: iso('2026-07-12T11:30:00Z'),
    });

    const out = reschedule([a, b, c], 'a', 15);

    expect(out.find((t) => t.id === 'a')!.scheduledStart).toBe(iso('2026-07-12T10:00:00Z'));
    expect(out.find((t) => t.id === 'b')!.scheduledStart).toBe(iso('2026-07-12T10:45:00Z'));
    expect(out.find((t) => t.id === 'b')!.scheduledEnd).toBe(iso('2026-07-12T11:15:00Z'));
    expect(out.find((t) => t.id === 'c')!.scheduledStart).toBe(iso('2026-07-12T11:15:00Z'));
  });

  it('does not touch earlier tasks, completed tasks, or unscheduled tasks', () => {
    const earlier = makeTask({
      id: 'earlier',
      scheduledStart: iso('2026-07-12T09:00:00Z'),
      scheduledEnd: iso('2026-07-12T09:30:00Z'),
    });
    const from = makeTask({
      id: 'from',
      scheduledStart: iso('2026-07-12T10:00:00Z'),
      scheduledEnd: iso('2026-07-12T10:30:00Z'),
    });
    const done = makeTask({
      id: 'done',
      status: 'completed',
      scheduledStart: iso('2026-07-12T11:00:00Z'),
      scheduledEnd: iso('2026-07-12T11:30:00Z'),
    });
    const unscheduled = makeTask({ id: 'unscheduled' });

    const out = reschedule([earlier, from, done, unscheduled], 'from', 20);

    expect(out.find((t) => t.id === 'earlier')).toEqual(earlier);
    expect(out.find((t) => t.id === 'done')).toEqual(done);
    expect(out.find((t) => t.id === 'unscheduled')).toEqual(unscheduled);
    expect(out.find((t) => t.id === 'from')!.scheduledStart).toBe(from.scheduledStart);
  });

  it('breaks scheduledStart ties by plan order', () => {
    const start = iso('2026-07-12T10:00:00Z');
    const from = makeTask({ id: 'from', sortOrder: 1, scheduledStart: start, scheduledEnd: start });
    const tied = makeTask({ id: 'tied', sortOrder: 2, scheduledStart: start, scheduledEnd: start });

    const out = reschedule([from, tied], 'from', 5);
    expect(out.find((t) => t.id === 'tied')!.scheduledStart).toBe(iso('2026-07-12T10:05:00Z'));
  });

  it('returns input unchanged for zero delta or unknown task', () => {
    const a = makeTask({ id: 'a', scheduledStart: iso('2026-07-12T10:00:00Z') });
    expect(reschedule([a], 'a', 0)).toEqual([a]);
    expect(reschedule([a], 'nope', 10)).toEqual([a]);
  });

  it('handles an empty schedule', () => {
    expect(reschedule([], 'x', 10)).toEqual([]);
  });
});

describe('planDay', () => {
  it('lays out pending/active tasks back-to-back from now', () => {
    const now = parseISO('2026-07-12T09:00:00Z');
    const a = makeTask({ id: 'a', sortOrder: 1, durationMinutes: 30 });
    const b = makeTask({ id: 'b', sortOrder: 2, durationMinutes: 45 });

    const out = planDay([b, a], now);
    const pa = out.find((t) => t.id === 'a')!;
    const pb = out.find((t) => t.id === 'b')!;

    expect(pa.scheduledStart).toBe(iso('2026-07-12T09:00:00Z'));
    expect(pa.scheduledEnd).toBe(iso('2026-07-12T09:30:00Z'));
    expect(pb.scheduledStart).toBe(iso('2026-07-12T09:30:00Z'));
    expect(pb.scheduledEnd).toBe(iso('2026-07-12T10:15:00Z'));
  });

  it('uses remaining time (duration + extensions - elapsed) for the active task', () => {
    const now = parseISO('2026-07-12T09:00:00Z');
    const active = makeTask({
      id: 'active',
      sortOrder: 1,
      status: 'active',
      durationMinutes: 30,
      extensionsMinutes: 10,
      elapsedMinutes: 30,
    });
    const next = makeTask({ id: 'next', sortOrder: 2, durationMinutes: 20 });

    const out = planDay([active, next], now);
    expect(out.find((t) => t.id === 'active')!.scheduledEnd).toBe(iso('2026-07-12T09:10:00Z'));
    expect(out.find((t) => t.id === 'next')!.scheduledStart).toBe(iso('2026-07-12T09:10:00Z'));
  });

  it('skips completed and deferred tasks', () => {
    const now = parseISO('2026-07-12T09:00:00Z');
    const done = makeTask({ id: 'done', sortOrder: 1, status: 'completed' });
    const deferred = makeTask({ id: 'deferred', sortOrder: 2, status: 'deferred' });
    const pending = makeTask({ id: 'pending', sortOrder: 3 });

    const out = planDay([done, deferred, pending], now);
    expect(out.find((t) => t.id === 'done')!.scheduledStart).toBeUndefined();
    expect(out.find((t) => t.id === 'deferred')!.scheduledStart).toBeUndefined();
    expect(out.find((t) => t.id === 'pending')!.scheduledStart).toBe(iso('2026-07-12T09:00:00Z'));
  });

  it('handles an empty list', () => {
    expect(planDay([], new Date())).toEqual([]);
  });
});
