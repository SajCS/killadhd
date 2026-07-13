// @vitest-environment jsdom
/**
 * Timer restore after app restart (DESIGN_CALENDAR.md §9.4): remaining time
 * comes back from the persisted snapshot; time elapsed while closed counts
 * as elapsed; an in-absentia expiry surfaces the decision immediately.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { useTaskStore } from './taskStore';
import { useTimerStore } from './timerStore';
import { clearTimerSnapshot, loadTimerSnapshot, saveTimerSnapshot } from './timerPersist';
import type { Task } from '../types';
import { DEFAULT_SETTINGS, newTask } from '../types';

const T0 = Date.parse('2026-07-12T09:00:00Z');
const MIN = 60_000;

function seed(id: string, overrides: Partial<Task> = {}): Task {
  return {
    ...newTask({ title: id, durationMinutes: 30, quadrant: 'urgent-important' }),
    id,
    ...overrides,
  };
}

const task = (id: string) => useTaskStore.getState().tasks.find((t) => t.id === id)!;

beforeEach(() => {
  clearTimerSnapshot();
  useTaskStore.setState({
    tasks: [],
    settings: DEFAULT_SETTINGS,
    loaded: true,
    undoSnapshot: null,
  });
  useTimerStore.setState({
    phase: 'idle',
    activeTaskId: null,
    endsAt: null,
    segmentStartedAt: null,
    remainingMs: 0,
  });
});

describe('timer restore (§9.4)', () => {
  it('start persists a snapshot; complete clears it', async () => {
    useTaskStore.setState({ tasks: [seed('a')] });
    await useTimerStore.getState().start('a', T0);
    expect(loadTimerSnapshot()).toMatchObject({ activeTaskId: 'a', endsAt: T0 + 30 * MIN });

    await useTimerStore.getState().completeActive(T0 + 10 * MIN);
    expect(loadTimerSnapshot()).toBeNull();
  });

  it('restores a still-running timer with the closed time counted down', async () => {
    useTaskStore.setState({ tasks: [seed('a', { status: 'active' })] });
    saveTimerSnapshot({ activeTaskId: 'a', endsAt: T0 + 30 * MIN, segmentStartedAt: T0 });

    await useTimerStore.getState().restore(T0 + 12 * MIN);

    const timer = useTimerStore.getState();
    expect(timer.phase).toBe('running');
    expect(timer.activeTaskId).toBe('a');
    expect(timer.remainingMs).toBe(18 * MIN);
    // The original segment start survives so elapsed accounting stays whole.
    expect(timer.segmentStartedAt).toBe(T0);
  });

  it('a timer that ran out while closed restores as EXPIRED with elapsed banked', async () => {
    useTaskStore.setState({ tasks: [seed('a', { status: 'active' })] });
    saveTimerSnapshot({ activeTaskId: 'a', endsAt: T0 + 30 * MIN, segmentStartedAt: T0 });

    await useTimerStore.getState().restore(T0 + 45 * MIN);

    expect(useTimerStore.getState().phase).toBe('expired');
    expect(task('a').elapsedMinutes).toBeCloseTo(30);
  });

  it('a stale active task without a snapshot is returned to pending', async () => {
    useTaskStore.setState({ tasks: [seed('a', { status: 'active' })] });

    await useTimerStore.getState().restore(T0);

    expect(useTimerStore.getState().phase).toBe('idle');
    expect(task('a').status).toBe('pending');
  });
});
