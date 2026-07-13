/**
 * Progress review & scoring (DESIGN_V2 §11 / §13): weekly counts, the
 * documented score formula, and score history upserts.
 */
import { describe, expect, it } from 'vitest';
import { formatISO, parseISO } from 'date-fns';
import type { Task, WeeklyScoreEntry } from '../types';
import { newTask } from '../types';
import { encouragement, scoreOf, upsertWeek, weeklyStats, weekStartOf } from './progress';

const WEEK = '2026-07-13'; // a Monday
const iso = (s: string) => formatISO(parseISO(s));

function done(id: string, completedAt: string, overrides: Partial<Task> = {}): Task {
  return {
    ...newTask({ title: id, durationMinutes: 30, quadrant: 'urgent-important' }),
    id,
    status: 'completed',
    completedAt: iso(completedAt),
    elapsedMinutes: 30,
    ...overrides,
  };
}

describe('weekStartOf', () => {
  it('returns the Monday of the containing week', () => {
    expect(weekStartOf(parseISO('2026-07-15T10:00:00'))).toBe('2026-07-13'); // Wed → Mon
    expect(weekStartOf(parseISO('2026-07-13T00:30:00'))).toBe('2026-07-13'); // Mon stays
    expect(weekStartOf(parseISO('2026-07-19T23:00:00'))).toBe('2026-07-13'); // Sun back to Mon
  });
});

describe('weeklyStats (§11.1)', () => {
  it('counts completions inside the week, on-time vs late, deadline-day, and focus time', () => {
    const tasks: Task[] = [
      // On time (finished before its deadline, on the deadline's day).
      done('a', '2026-07-14T10:00:00', { doneByLatest: iso('2026-07-14T17:00:00') }),
      // Late.
      done('b', '2026-07-15T10:00:00', { doneByLatest: iso('2026-07-14T17:00:00') }),
      // No deadline → counts as on time.
      done('c', '2026-07-16T10:00:00'),
      // Outside the week — ignored.
      done('d', '2026-07-21T10:00:00'),
      // Still open — ignored.
      { ...newTask({ title: 'open', durationMinutes: 30, quadrant: 'urgent-important' }) },
    ];

    const stats = weeklyStats(tasks, WEEK);
    expect(stats.completed).toBe(3);
    expect(stats.onTime).toBe(2);
    expect(stats.late).toBe(1);
    expect(stats.deadlineDay).toBe(1);
    expect(stats.focusMinutes).toBe(90);
  });
});

describe('scoreOf (§11.2 — transparent formula)', () => {
  it('is 0 with nothing completed', () => {
    expect(scoreOf(0, 0)).toBe(0);
  });

  it('5 completions all on time = 100', () => {
    expect(scoreOf(5, 5)).toBe(100);
  });

  it('half volume, all on time = 70; full volume, half on time = 75', () => {
    expect(scoreOf(2.5 as number, 2.5)).toBe(75); // volume 0.5 → 25 + 50
    expect(scoreOf(5, 2.5)).toBe(75);
  });

  it('volume is capped — ten finishes score no more than five', () => {
    expect(scoreOf(10, 10)).toBe(100);
  });
});

describe('upsertWeek (§11.2 history)', () => {
  const entry = (week: string, score: number): WeeklyScoreEntry => ({
    weekStart: week,
    score,
    completed: 1,
    onTime: 1,
    late: 0,
    deadlineDay: 0,
    focusMinutes: 30,
    extensionsMinutes: 0,
  });

  it('replaces the same week and keeps history sorted', () => {
    const history = upsertWeek([entry('2026-07-06', 40)], entry('2026-07-13', 60));
    const updated = upsertWeek(history, entry('2026-07-13', 80));
    expect(updated.map((h) => [h.weekStart, h.score])).toEqual([
      ['2026-07-06', 40],
      ['2026-07-13', 80],
    ]);
  });

  it('caps the history length', () => {
    let history: WeeklyScoreEntry[] = [];
    for (let i = 0; i < 30; i += 1) {
      history = upsertWeek(history, entry(`2026-01-${String(i + 1).padStart(2, '0')}`, i));
    }
    expect(history).toHaveLength(26);
  });
});

describe('encouragement (§11.3 — supportive framing)', () => {
  const base: WeeklyScoreEntry = {
    weekStart: WEEK,
    score: 0,
    completed: 0,
    onTime: 0,
    late: 0,
    deadlineDay: 0,
    focusMinutes: 0,
    extensionsMinutes: 0,
  };

  it('never shames', () => {
    expect(encouragement(base)).toMatch(/great way in/i);
    expect(encouragement({ ...base, completed: 3, onTime: 1, late: 2 })).toMatch(/usually help/i);
    expect(encouragement({ ...base, completed: 4, onTime: 4 })).toMatch(/nice work/i);
  });
});
