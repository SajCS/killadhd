/**
 * Smart free-slot suggestions (DESIGN_V2 §8 / §13): gaps sized to the task,
 * sliced into 15-min-aligned options, respecting the day window and "now".
 */
import { describe, expect, it } from 'vitest';
import { formatISO, parseISO } from 'date-fns';
import type { Task } from '../types';
import { newTask } from '../types';
import { freeSlots } from './freeSlots';

const WINDOW = { dayStartsAt: '08:00', dayEndsAt: '23:00' };
const DAY = parseISO('2026-07-14T00:00:00');

function scheduled(id: string, start: string, end: string): Task {
  return {
    ...newTask({ title: id, durationMinutes: 60, quadrant: 'noturgent-important' }),
    id,
    scheduledStart: formatISO(parseISO(`2026-07-14T${start}:00`)),
    scheduledEnd: formatISO(parseISO(`2026-07-14T${end}:00`)),
  };
}

const times = (slots: { start: Date; end: Date }[]) =>
  slots.map((s) => `${formatISO(s.start).slice(11, 16)}-${formatISO(s.end).slice(11, 16)}`);

describe('freeSlots', () => {
  it('slices a free 1–2pm hour into 1:00–1:30 and 1:30–2:00 for a 30-min task (the worked example)', () => {
    // Busy everywhere except 13:00–14:00.
    const tasks = [scheduled('am', '08:00', '13:00'), scheduled('pm', '14:00', '23:00')];
    const slots = freeSlots(tasks, DAY, 30, WINDOW);
    expect(times(slots)).toEqual(['13:00-13:30', '13:30-14:00']);
  });

  it('offers a 9:30–10:00 gap exactly for a 30-min task', () => {
    const tasks = [scheduled('a', '08:00', '09:30'), scheduled('b', '10:00', '23:00')];
    const slots = freeSlots(tasks, DAY, 30, WINDOW);
    expect(times(slots)).toEqual(['09:30-10:00']);
  });

  it('skips gaps smaller than the task', () => {
    const tasks = [scheduled('a', '08:00', '09:30'), scheduled('b', '10:00', '23:00')];
    const slots = freeSlots(tasks, DAY, 45, WINDOW);
    expect(slots).toEqual([]);
  });

  it('an empty day offers window-start options', () => {
    const slots = freeSlots([], DAY, 60, WINDOW, { maxTotal: 2 });
    expect(times(slots)).toEqual(['08:00-09:00', '09:00-10:00']);
  });

  it('on today, options never start before now (snapped to the grid)', () => {
    const now = parseISO('2026-07-14T10:07:00');
    const slots = freeSlots([], DAY, 30, WINDOW, { now, maxTotal: 1 });
    expect(times(slots)).toEqual(['10:15-10:45']);
  });

  it('overlapping busy blocks are merged', () => {
    const tasks = [
      scheduled('a', '08:00', '12:00'),
      scheduled('b', '11:00', '13:00'),
      scheduled('c', '13:30', '23:00'),
    ];
    const slots = freeSlots(tasks, DAY, 30, WINDOW);
    expect(times(slots)).toEqual(['13:00-13:30']);
  });

  it('unscheduled and completed tasks do not block slots', () => {
    const backlog = newTask({ title: 'x', durationMinutes: 60, quadrant: 'urgent-important' });
    const done: Task = { ...scheduled('d', '09:00', '10:00'), status: 'completed' };
    const slots = freeSlots([backlog, done], DAY, 30, WINDOW, { maxTotal: 1 });
    expect(times(slots)).toEqual(['08:00-08:30']);
  });

  it('caps options per gap and overall', () => {
    const slots = freeSlots([], DAY, 15, WINDOW, { maxPerGap: 2, maxTotal: 2 });
    expect(slots).toHaveLength(2);
  });

  it('a 29-min task keeps its exact length; offered starts stay 15-min aligned (§4 v3)', () => {
    const slots = freeSlots([], DAY, 29, WINDOW, { maxTotal: 3 });
    // 08:00–08:29, then next grid start after 08:29 → 08:30, etc.
    expect(times(slots)).toEqual(['08:00-08:29', '08:30-08:59', '09:00-09:29']);
  });
});
