// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { useTaskStore } from './taskStore';
import { useTimerStore } from './timerStore';
import type { Task } from '../types';
import { DEFAULT_SETTINGS } from '../types';

const T0 = Date.parse('2026-07-12T09:00:00Z');
const MIN = 60_000;

let counter = 0;
function seedTask(overrides: Partial<Task> = {}): Task {
  counter += 1;
  return {
    id: `task-${counter}`,
    title: `Task ${counter}`,
    durationMinutes: 30,
    quadrant: 'urgent-important',
    status: 'pending',
    elapsedMinutes: 0,
    extensionsMinutes: 0,
    createdAt: new Date(T0 - 3_600_000 + counter).toISOString(),
    originalQuadrant: 'urgent-important',
    escalated: false,
    hasUnseenUpdate: false,
    allowOverlap: false,
    deadlineDerived: false,
    deferralCount: 0,
    sortOrder: counter,
    ...overrides,
  };
}

function task(id: string): Task {
  const found = useTaskStore.getState().tasks.find((t) => t.id === id);
  if (!found) throw new Error(`task ${id} missing`);
  return found;
}

beforeEach(() => {
  useTaskStore.setState({ tasks: [], settings: DEFAULT_SETTINGS, loaded: true });
  useTimerStore.setState({
    phase: 'idle',
    activeTaskId: null,
    endsAt: null,
    segmentStartedAt: null,
    remainingMs: 0,
  });
});

describe('enforcement loop (§7.1)', () => {
  it('start: pending → active with a full-duration allotment', async () => {
    const t = seedTask({ id: 'a', durationMinutes: 25 });
    useTaskStore.setState({ tasks: [t] });

    await useTimerStore.getState().start('a', T0);

    const timer = useTimerStore.getState();
    expect(timer.phase).toBe('running');
    expect(timer.activeTaskId).toBe('a');
    expect(timer.endsAt).toBe(T0 + 25 * MIN);
    expect(task('a').status).toBe('active');
  });

  it('tick before expiry only updates the countdown', async () => {
    useTaskStore.setState({ tasks: [seedTask({ id: 'a', durationMinutes: 10 })] });
    await useTimerStore.getState().start('a', T0);

    await useTimerStore.getState().tick(T0 + 4 * MIN);

    const timer = useTimerStore.getState();
    expect(timer.phase).toBe('running');
    expect(timer.remainingMs).toBe(6 * MIN);
  });

  it('tick at expiry → EXPIRED, elapsed banked', async () => {
    useTaskStore.setState({ tasks: [seedTask({ id: 'a', durationMinutes: 10 })] });
    await useTimerStore.getState().start('a', T0);

    await useTimerStore.getState().tick(T0 + 10 * MIN);

    expect(useTimerStore.getState().phase).toBe('expired');
    expect(useTimerStore.getState().remainingMs).toBe(0);
    expect(task('a').elapsedMinutes).toBeCloseTo(10);
  });

  it('extension returns to ACTIVE and re-expires (the re-prompt loop)', async () => {
    useTaskStore.setState({ tasks: [seedTask({ id: 'a', durationMinutes: 10 })] });
    const timer = useTimerStore.getState();
    await timer.start('a', T0);
    await timer.tick(T0 + 10 * MIN);

    await useTimerStore.getState().extend(5, T0 + 10 * MIN);
    expect(useTimerStore.getState().phase).toBe('running');
    expect(useTimerStore.getState().endsAt).toBe(T0 + 15 * MIN);
    expect(task('a').extensionsMinutes).toBe(5);

    await useTimerStore.getState().tick(T0 + 15 * MIN);
    expect(useTimerStore.getState().phase).toBe('expired');
    expect(task('a').elapsedMinutes).toBeCloseTo(15);
  });

  it('extension pushes subsequent scheduled tasks back (§7.2)', async () => {
    useTaskStore.setState({
      tasks: [
        seedTask({ id: 'a', durationMinutes: 10, sortOrder: 1 }),
        seedTask({
          id: 'b',
          durationMinutes: 20,
          sortOrder: 2,
          // Scheduled right after a — the extension will collide with it.
          scheduledStart: new Date(T0 + 10 * MIN).toISOString(),
          scheduledEnd: new Date(T0 + 30 * MIN).toISOString(),
        }),
      ],
    });
    await useTimerStore.getState().start('a', T0);
    const bStartBefore = task('b').scheduledStart!;

    await useTimerStore.getState().tick(T0 + 10 * MIN);
    await useTimerStore.getState().extend(15, T0 + 10 * MIN);

    const bStartAfter = Date.parse(task('b').scheduledStart!);
    // a's extension ends at +25min; b snaps to the NEXT 15-minute block
    // after that (+30min), i.e. 20 minutes later than its old +10min slot.
    expect(bStartAfter).toBe(Date.parse(bStartBefore) + 20 * MIN);
  });

  it('Done completes the task and records partial elapsed time', async () => {
    useTaskStore.setState({ tasks: [seedTask({ id: 'a', durationMinutes: 30 })] });
    await useTimerStore.getState().start('a', T0);

    await useTimerStore.getState().completeActive(T0 + 12 * MIN);

    expect(useTimerStore.getState().phase).toBe('idle');
    expect(task('a').status).toBe('completed');
    expect(task('a').completedAt).toBe(new Date(T0 + 12 * MIN).toISOString());
    expect(task('a').elapsedMinutes).toBeCloseTo(12);
  });

  it('no new task can start while a decision is pending', async () => {
    useTaskStore.setState({
      tasks: [seedTask({ id: 'a', durationMinutes: 5 }), seedTask({ id: 'b' })],
    });
    await useTimerStore.getState().start('a', T0);
    await useTimerStore.getState().tick(T0 + 5 * MIN);
    expect(useTimerStore.getState().phase).toBe('expired');

    await useTimerStore.getState().start('b', T0 + 6 * MIN);

    expect(useTimerStore.getState().activeTaskId).toBe('a');
    expect(task('b').status).toBe('pending');
  });

  it('extend is a no-op unless a decision is due', async () => {
    useTaskStore.setState({ tasks: [seedTask({ id: 'a', durationMinutes: 10 })] });
    await useTimerStore.getState().start('a', T0);

    await useTimerStore.getState().extend(5, T0 + MIN);

    expect(useTimerStore.getState().endsAt).toBe(T0 + 10 * MIN);
    expect(task('a').extensionsMinutes).toBe(0);
  });

  it('extensions accumulate across the re-prompt loop', async () => {
    useTaskStore.setState({ tasks: [seedTask({ id: 'a', durationMinutes: 10 })] });
    await useTimerStore.getState().start('a', T0);
    await useTimerStore.getState().tick(T0 + 10 * MIN);
    await useTimerStore.getState().extend(5, T0 + 10 * MIN);
    await useTimerStore.getState().tick(T0 + 15 * MIN);
    await useTimerStore.getState().extend(10, T0 + 15 * MIN);

    expect(task('a').extensionsMinutes).toBe(15);
    expect(useTimerStore.getState().endsAt).toBe(T0 + 25 * MIN);
  });
});
