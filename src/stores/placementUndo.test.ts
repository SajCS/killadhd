// @vitest-environment jsdom
/**
 * Session-scoped multi-undo (DESIGN_V2 §5): every placement since the
 * calendar-entry checkpoint pushes a snapshot; Undo pops them one at a
 * time back to the checkpoint. Non-undoable placements don't grow the
 * stack, and checkpointUndo starts a fresh session.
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

async function place(id: string, at: string, undoable = true) {
  const placement = placeTaskAt(useTaskStore.getState().tasks, id, iso(at), WINDOW);
  await useTaskStore.getState().applyPlacement(placement, { undoable });
}

beforeEach(() => {
  useTaskStore.setState({
    tasks: [],
    settings: DEFAULT_SETTINGS,
    loaded: true,
    undoStack: [],
  });
});

describe('session-scoped undo stack', () => {
  it('multiple changes undo one by one, back to the checkpoint', async () => {
    useTaskStore.setState({ tasks: [seed('a'), seed('b')] });
    useTaskStore.getState().checkpointUndo();

    await place('a', '2026-07-12T10:00:00');
    await place('b', '2026-07-12T12:00:00');
    await place('a', '2026-07-12T14:00:00');
    expect(useTaskStore.getState().undoStack).toHaveLength(3);

    await useTaskStore.getState().undoLastReschedule();
    expect(task('a').scheduledStart).toBe(iso('2026-07-12T10:00:00')); // 3rd change undone

    await useTaskStore.getState().undoLastReschedule();
    expect(task('b').scheduledStart).toBeUndefined(); // 2nd change undone

    await useTaskStore.getState().undoLastReschedule();
    expect(task('a').scheduledStart).toBeUndefined(); // back to the checkpoint

    // Nothing left to undo.
    expect(useTaskStore.getState().undoStack).toHaveLength(0);
    await useTaskStore.getState().undoLastReschedule();
    expect(task('a').scheduledStart).toBeUndefined();
  });

  it('undo restores tasks a cascade pushed, not just the moved one', async () => {
    useTaskStore.setState({
      tasks: [seed('a'), seed('b', '2026-07-12T10:00:00', '2026-07-12T11:00:00')],
    });

    await place('a', '2026-07-12T10:00:00'); // pushes b to 11:00
    expect(task('b').scheduledStart).toBe(iso('2026-07-12T11:00:00'));

    await useTaskStore.getState().undoLastReschedule();
    expect(task('a').scheduledStart).toBeUndefined();
    expect(task('b').scheduledStart).toBe(iso('2026-07-12T10:00:00'));
  });

  it('non-undoable placements do not grow the stack', async () => {
    useTaskStore.setState({ tasks: [seed('a')] });
    await place('a', '2026-07-12T10:00:00', false);
    expect(useTaskStore.getState().undoStack).toHaveLength(0);
  });

  it('checkpointUndo starts a fresh session', async () => {
    useTaskStore.setState({ tasks: [seed('a')] });
    await place('a', '2026-07-12T10:00:00');
    expect(useTaskStore.getState().undoStack).toHaveLength(1);

    useTaskStore.getState().checkpointUndo();
    expect(useTaskStore.getState().undoStack).toHaveLength(0);
    // The change made before the checkpoint is no longer undoable.
    await useTaskStore.getState().undoLastReschedule();
    expect(task('a').scheduledStart).toBe(iso('2026-07-12T10:00:00'));
  });

  it('dayWindowOf reads the settings window (plus any synced busy time)', () => {
    expect(dayWindowOf({ ...DEFAULT_SETTINGS, dayStartsAt: '07:00', dayEndsAt: '22:00' })).toEqual(
      { dayStartsAt: '07:00', dayEndsAt: '22:00', busyBlocks: [] },
    );
  });
});
