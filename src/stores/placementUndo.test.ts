// @vitest-environment jsdom
/**
 * Undo for reschedules (DESIGN_CALENDAR.md §9.8): applying a placement
 * records a snapshot; undoLastReschedule restores the previous schedule.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { formatISO, parseISO } from 'date-fns';
import { placeTaskAt } from '../logic/scheduler';
import type { Task } from '../types';
import { DEFAULT_SETTINGS, newTask } from '../types';
import { dayWindowOf, useTaskStore } from './taskStore';

const WINDOW = { dayStartsAt: '08:00', dayEndsAt: '23:00' };
const iso = (s: string) => formatISO(parseISO(s));

function seed(id: string, start?: string, end?: string): Task {
  return {
    ...newTask({ title: id, durationMinutes: 60, quadrant: 'noturgent-important' }),
    id,
    scheduledStart: start ? iso(start) : undefined,
    scheduledEnd: end ? iso(end) : undefined,
  };
}

const task = (id: string) => useTaskStore.getState().tasks.find((t) => t.id === id)!;

beforeEach(() => {
  useTaskStore.setState({
    tasks: [],
    settings: DEFAULT_SETTINGS,
    loaded: true,
    undoSnapshot: null,
  });
});

describe('applyPlacement + undoLastReschedule', () => {
  it('undo restores the schedule as it was before the placement', async () => {
    const a = seed('a');
    const b = seed('b', '2026-07-12T10:00:00', '2026-07-12T11:00:00');
    useTaskStore.setState({ tasks: [a, b] });

    const placement = placeTaskAt([a, b], 'a', iso('2026-07-12T10:00:00'), WINDOW);
    await useTaskStore.getState().applyPlacement(placement);

    expect(task('a').scheduledStart).toBe(iso('2026-07-12T10:00:00'));
    expect(task('b').scheduledStart).toBe(iso('2026-07-12T11:00:00')); // pushed

    await useTaskStore.getState().undoLastReschedule();

    expect(task('a').scheduledStart).toBeUndefined();
    expect(task('b').scheduledStart).toBe(iso('2026-07-12T10:00:00'));
    expect(useTaskStore.getState().undoSnapshot).toBeNull();
  });

  it('non-undoable placements keep the previous snapshot intact', async () => {
    const a = seed('a');
    useTaskStore.setState({ tasks: [a] });

    const first = placeTaskAt([a], 'a', iso('2026-07-12T10:00:00'), WINDOW);
    await useTaskStore.getState().applyPlacement(first);

    const second = placeTaskAt(
      useTaskStore.getState().tasks,
      'a',
      iso('2026-07-12T12:00:00'),
      WINDOW,
    );
    await useTaskStore.getState().applyPlacement(second, { undoable: false });

    // Undo goes all the way back to before the FIRST (undoable) placement.
    await useTaskStore.getState().undoLastReschedule();
    expect(task('a').scheduledStart).toBeUndefined();
  });

  it('dayWindowOf reads the settings window', () => {
    expect(dayWindowOf({ ...DEFAULT_SETTINGS, dayStartsAt: '07:00', dayEndsAt: '22:00' })).toEqual(
      { dayStartsAt: '07:00', dayEndsAt: '22:00' },
    );
  });
});
