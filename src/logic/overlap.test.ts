// @vitest-environment jsdom
/**
 * Overlap option (DESIGN_V3 §5 / §8): choosing Overlap keeps both tasks at
 * the same time (nothing pushed) and marks the anchor as intentionally
 * concurrent; default push behaviour is unchanged; deadlines still apply.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { formatISO, parseISO } from 'date-fns';
import { useConfirmStore } from '../stores/confirmStore';
import { useTaskStore } from '../stores/taskStore';
import type { Task } from '../types';
import { DEFAULT_SETTINGS, newTask } from '../types';
import { requestPlaceAt } from '../ui/scheduleActions';
import { findDeadlineConflicts, overlapPlacement, placeTaskAt } from './scheduler';

const WINDOW = { dayStartsAt: '08:00', dayEndsAt: '23:00' };
const iso = (s: string) => formatISO(parseISO(s));

function seed(id: string, overrides: Partial<Task> = {}): Task {
  return {
    ...newTask({ title: id, durationMinutes: 60, quadrant: 'noturgent-important' }),
    id,
    ...overrides,
  };
}

const task = (id: string) => useTaskStore.getState().tasks.find((t) => t.id === id)!;

beforeEach(() => {
  useTaskStore.setState({
    tasks: [],
    settings: DEFAULT_SETTINGS,
    loaded: true,
    undoStack: [],
  });
  useConfirmStore.setState({ request: null });
});

describe('overlapPlacement (pure)', () => {
  it('keeps every would-be-pushed task in place and flags the anchor', () => {
    const a = seed('a');
    const b = seed('b', {
      scheduledStart: iso('2026-07-14T10:00:00'),
      scheduledEnd: iso('2026-07-14T11:00:00'),
    });
    const cascaded = placeTaskAt([a, b], 'a', iso('2026-07-14T10:00:00'), WINDOW);
    expect(cascaded.moves).toHaveLength(1); // default push still computed

    const overlapped = overlapPlacement([a, b], cascaded, 'a');

    const outA = overlapped.tasks.find((t) => t.id === 'a')!;
    const outB = overlapped.tasks.find((t) => t.id === 'b')!;
    expect(outA.scheduledStart).toBe(iso('2026-07-14T10:00:00'));
    expect(outA.allowOverlap).toBe(true);
    expect(outB.scheduledStart).toBe(iso('2026-07-14T10:00:00')); // NOT pushed
    expect(overlapped.moves).toHaveLength(0);
  });

  it('deadline checks still apply to overlapping tasks', () => {
    const a = seed('a', { doneByLatest: iso('2026-07-14T10:30:00') });
    const b = seed('b', {
      scheduledStart: iso('2026-07-14T10:00:00'),
      scheduledEnd: iso('2026-07-14T11:00:00'),
    });
    const cascaded = placeTaskAt([a, b], 'a', iso('2026-07-14T10:00:00'), WINDOW);
    const overlapped = overlapPlacement([a, b], cascaded, 'a');
    // a runs 10:00–11:00 but is due 10:30 — overlap doesn't exempt it.
    expect(findDeadlineConflicts(overlapped.tasks).map((c) => c.taskId)).toContain('a');
  });
});

describe('conflict dialog Overlap flow', () => {
  it('offers Overlap on a push conflict; choosing it applies without moving others', async () => {
    useTaskStore.setState({
      tasks: [
        seed('moved'),
        seed('sitting', {
          scheduledStart: iso('2026-07-14T10:00:00'),
          scheduledEnd: iso('2026-07-14T11:00:00'),
        }),
      ],
    });

    requestPlaceAt('moved', iso('2026-07-14T10:00:00'));
    const request = useConfirmStore.getState().request;
    expect(request?.onOverlap).toBeTruthy();

    await useConfirmStore.getState().resolveOverlap();

    expect(task('moved').scheduledStart).toBe(iso('2026-07-14T10:00:00'));
    expect(task('moved').allowOverlap).toBe(true);
    expect(task('sitting').scheduledStart).toBe(iso('2026-07-14T10:00:00'));
  });

  it('default push is unchanged when the user confirms instead', async () => {
    useTaskStore.setState({
      tasks: [
        seed('moved'),
        seed('sitting', {
          scheduledStart: iso('2026-07-14T10:00:00'),
          scheduledEnd: iso('2026-07-14T11:00:00'),
        }),
      ],
    });

    requestPlaceAt('moved', iso('2026-07-14T10:00:00'));
    await useConfirmStore.getState().resolve(true);

    expect(task('sitting').scheduledStart).toBe(iso('2026-07-14T11:00:00')); // pushed
    expect(task('moved').allowOverlap).toBe(false);
  });

  it('no Overlap option when only a deadline warning (no moves)', () => {
    useTaskStore.setState({
      tasks: [seed('a', { doneByLatest: iso('2026-07-14T10:30:00') })],
    });

    requestPlaceAt('a', iso('2026-07-14T10:15:00')); // free slot, but misses deadline
    const request = useConfirmStore.getState().request;
    expect(request).not.toBeNull();
    expect(request?.onOverlap).toBeUndefined();
  });
});
