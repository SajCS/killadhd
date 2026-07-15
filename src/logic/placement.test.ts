/**
 * Explicit placement + conflict cascade (DESIGN_CALENDAR.md §4).
 */
import { describe, expect, it } from 'vitest';
import { formatISO, parseISO } from 'date-fns';
import type { Task } from '../types';
import type { DayWindow } from './scheduler';
import { placeTaskAt, resizeTaskTo, startNowPlacement } from './scheduler';

const WINDOW: DayWindow = { dayStartsAt: '08:00', dayEndsAt: '23:00' };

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

/** Scheduled pending task helper: local times on 2026-07-12. */
function at(id: string, start: string, end: string, overrides: Partial<Task> = {}): Task {
  return makeTask({
    id,
    scheduledStart: formatISO(parseISO(`2026-07-12T${start}:00`)),
    scheduledEnd: formatISO(parseISO(`2026-07-12T${end}:00`)),
    ...overrides,
  });
}

const startOf = (tasks: Task[], id: string) => tasks.find((t) => t.id === id)!.scheduledStart!;
const endOf = (tasks: Task[], id: string) => tasks.find((t) => t.id === id)!.scheduledEnd!;
const iso = (s: string) => formatISO(parseISO(s));

describe('startNowPlacement (§4.4) — the worked example', () => {
  it('3:03pm + 20 min pushes a 3:00pm task to 3:30pm (next 15-min block)', () => {
    const started = makeTask({ id: 'started', durationMinutes: 20 });
    const scheduled = at('scheduled', '15:00', '16:00');
    const now = parseISO('2026-07-12T15:03:00');

    const { tasks, moves } = startNowPlacement([started, scheduled], 'started', now, WINDOW);

    // The started task genuinely starts now — 15:03, not rounded.
    expect(startOf(tasks, 'started')).toBe(iso('2026-07-12T15:03:00'));
    expect(endOf(tasks, 'started')).toBe(iso('2026-07-12T15:23:00'));
    // The displaced task snaps to the NEXT 15-minute block after 15:23.
    expect(startOf(tasks, 'scheduled')).toBe(iso('2026-07-12T15:30:00'));

    expect(moves).toHaveLength(1);
    expect(moves[0]).toMatchObject({
      taskId: 'scheduled',
      toStart: iso('2026-07-12T15:30:00'),
    });
  });

  it('clears stray seconds from now', () => {
    const t = makeTask({ id: 't', durationMinutes: 20 });
    const { tasks } = startNowPlacement([t], 't', parseISO('2026-07-12T15:03:42'), WINDOW);
    expect(startOf(tasks, 't')).toBe(iso('2026-07-12T15:03:00'));
  });

  it('does not move tasks it does not overlap', () => {
    const started = makeTask({ id: 'started', durationMinutes: 20 });
    const later = at('later', '16:00', '17:00');
    const { tasks, moves } = startNowPlacement(
      [started, later],
      'started',
      parseISO('2026-07-12T15:03:00'),
      WINDOW,
    );
    expect(startOf(tasks, 'later')).toBe(iso('2026-07-12T16:00:00'));
    expect(moves).toHaveLength(0);
  });
});

describe('placeTaskAt (drag / create-with-time)', () => {
  it('derives the end from start + duration (§2.1)', () => {
    const t = makeTask({ id: 't', durationMinutes: 45 });
    const { tasks } = placeTaskAt([t], 't', iso('2026-07-12T10:00:00'), WINDOW);
    expect(startOf(tasks, 't')).toBe(iso('2026-07-12T10:00:00'));
    expect(endOf(tasks, 't')).toBe(iso('2026-07-12T10:45:00'));
  });

  it('snaps an off-grid start forward onto the grid', () => {
    const t = makeTask({ id: 't' });
    const { tasks } = placeTaskAt([t], 't', iso('2026-07-12T10:02:00'), WINDOW);
    expect(startOf(tasks, 't')).toBe(iso('2026-07-12T10:15:00'));
  });

  it('cascades: pushed tasks land on later ones and push them too', () => {
    const moved = makeTask({ id: 'moved', durationMinutes: 60 });
    const b = at('b', '10:30', '11:00', { durationMinutes: 30 });
    const c = at('c', '11:10', '11:40', { durationMinutes: 30 });

    const { tasks, moves } = placeTaskAt(
      [moved, b, c],
      'moved',
      iso('2026-07-12T10:00:00'),
      WINDOW,
    );

    // moved occupies 10:00–11:00 → b to 11:00; b now ends 11:30 → c to 11:30.
    expect(startOf(tasks, 'b')).toBe(iso('2026-07-12T11:00:00'));
    expect(startOf(tasks, 'c')).toBe(iso('2026-07-12T11:30:00'));
    expect(moves.map((m) => m.taskId)).toEqual(['b', 'c']);
  });

  it('moving into a free earlier slot pulls nothing (§4.2) and keeps gaps', () => {
    const moved = at('moved', '14:00', '15:00');
    const earlier = at('earlier', '09:00', '10:00');
    const later = at('later', '16:00', '17:00');

    const { tasks, moves } = placeTaskAt(
      [moved, earlier, later],
      'moved',
      iso('2026-07-12T11:00:00'),
      WINDOW,
    );

    expect(startOf(tasks, 'moved')).toBe(iso('2026-07-12T11:00:00'));
    expect(startOf(tasks, 'earlier')).toBe(iso('2026-07-12T09:00:00'));
    expect(startOf(tasks, 'later')).toBe(iso('2026-07-12T16:00:00'));
    expect(moves).toHaveLength(0);
  });

  it('never moves the active task — the chain flows past it', () => {
    const moved = makeTask({ id: 'moved', durationMinutes: 60 });
    const active = at('active', '10:30', '11:30', { status: 'active' });
    const behind = at('behind', '10:45', '11:15', { durationMinutes: 30 });

    const { tasks } = placeTaskAt([moved, active, behind], 'moved', iso('2026-07-12T10:00:00'), WINDOW);

    expect(startOf(tasks, 'active')).toBe(iso('2026-07-12T10:30:00'));
    // behind can't sit inside moved (10:00–11:00) or active (10:30–11:30).
    expect(startOf(tasks, 'behind')).toBe(iso('2026-07-12T11:30:00'));
  });

  it('ignores completed and unscheduled tasks', () => {
    const moved = makeTask({ id: 'moved' });
    const done = at('done', '10:00', '11:00', { status: 'completed' });
    const backlog = makeTask({ id: 'backlog' });

    const { tasks, moves } = placeTaskAt(
      [moved, done, backlog],
      'moved',
      iso('2026-07-12T10:00:00'),
      WINDOW,
    );
    expect(startOf(tasks, 'done')).toBe(iso('2026-07-12T10:00:00'));
    expect(tasks.find((t) => t.id === 'backlog')!.scheduledStart).toBeUndefined();
    expect(moves).toHaveLength(0);
  });

  it('a pushed block crossing dayEndsAt rolls to the next day window (§4.5)', () => {
    const moved = makeTask({ id: 'moved', durationMinutes: 60 });
    const victim = at('victim', '22:15', '22:45', { durationMinutes: 30 });

    const { tasks } = placeTaskAt([moved, victim], 'moved', iso('2026-07-12T22:00:00'), WINDOW);

    // Pushed to 23:00 would cross the 23:00 boundary → next day at 08:00.
    expect(startOf(tasks, 'victim')).toBe(iso('2026-07-13T08:00:00'));
  });

  it('roll-over frees today: unrelated later tasks stay put', () => {
    const moved = makeTask({ id: 'moved', durationMinutes: 120 });
    const victim = at('victim', '21:30', '22:30');
    const unrelatedTomorrow = makeTask({
      id: 'tmrw',
      scheduledStart: iso('2026-07-13T09:00:00'),
      scheduledEnd: iso('2026-07-13T10:00:00'),
    });

    const { tasks } = placeTaskAt(
      [moved, victim, unrelatedTomorrow],
      'moved',
      iso('2026-07-12T21:00:00'),
      WINDOW,
    );

    // victim pushed to 23:00 → crosses boundary → tomorrow 08:00–09:00,
    // which fits before tomorrow's 09:00 task; the latter must not move.
    expect(startOf(tasks, 'victim')).toBe(iso('2026-07-13T08:00:00'));
    expect(startOf(tasks, 'tmrw')).toBe(iso('2026-07-13T09:00:00'));
  });
});

describe('resizeTaskTo (§5.1)', () => {
  it('re-derives the end and pushes newly overlapped tasks', () => {
    const grown = at('grown', '10:00', '10:30', { durationMinutes: 30 });
    const next = at('next', '10:30', '11:00', { durationMinutes: 30 });

    const { tasks, moves } = resizeTaskTo([grown, next], 'grown', 60, WINDOW);

    expect(endOf(tasks, 'grown')).toBe(iso('2026-07-12T11:00:00'));
    expect(tasks.find((t) => t.id === 'grown')!.durationMinutes).toBe(60);
    expect(startOf(tasks, 'next')).toBe(iso('2026-07-12T11:00:00'));
    expect(moves).toHaveLength(1);
  });

  it('shrinking pushes nothing', () => {
    const shrunk = at('shrunk', '10:00', '11:00');
    const next = at('next', '11:00', '12:00');
    const { tasks, moves } = resizeTaskTo([shrunk, next], 'shrunk', 30, WINDOW);
    expect(endOf(tasks, 'shrunk')).toBe(iso('2026-07-12T10:30:00'));
    expect(startOf(tasks, 'next')).toBe(iso('2026-07-12T11:00:00'));
    expect(moves).toHaveLength(0);
  });
});
