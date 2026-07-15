// @vitest-environment jsdom
/**
 * Start now + confirm-before-move behaviour (DESIGN_CALENDAR.md §4.3/§4.4,
 * tested per §11): conflicts prompt, cancel aborts the whole action, confirm
 * applies the 15-minute-snapped moves and starts the timer.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { formatISO, parseISO } from 'date-fns';
import { useConfirmStore } from '../stores/confirmStore';
import { useTaskStore } from '../stores/taskStore';
import { useTimerStore } from '../stores/timerStore';
import type { Task } from '../types';
import { DEFAULT_SETTINGS, newTask } from '../types';
import { requestPlaceAt, requestStartNow } from './scheduleActions';

const iso = (s: string) => formatISO(parseISO(s));
const NOW = parseISO('2026-07-12T15:03:00');

function seed(id: string, overrides: Partial<Task> = {}): Task {
  return {
    ...newTask({ title: id, durationMinutes: 60, quadrant: 'noturgent-important' }),
    id,
    ...overrides,
  };
}

const task = (id: string) => useTaskStore.getState().tasks.find((t) => t.id === id)!;
const flush = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
  useTaskStore.setState({
    tasks: [],
    settings: DEFAULT_SETTINGS,
    loaded: true,
    undoStack: [],
  });
  useTimerStore.setState({
    phase: 'idle',
    activeTaskId: null,
    endsAt: null,
    segmentStartedAt: null,
    remainingMs: 0,
  });
  useConfirmStore.setState({ request: null });
});

describe('requestStartNow', () => {
  it('starts immediately when nothing conflicts', async () => {
    useTaskStore.setState({ tasks: [seed('a', { durationMinutes: 20 })] });

    requestStartNow('a', NOW);
    await flush();

    expect(useConfirmStore.getState().request).toBeNull();
    expect(useTimerStore.getState().phase).toBe('running');
    expect(task('a').status).toBe('active');
  });

  it('DEFAULT (prompt off): starting over a scheduled task overlaps silently — no prompt, no push', async () => {
    useTaskStore.setState({
      tasks: [
        seed('started', { durationMinutes: 20 }),
        seed('scheduled', {
          scheduledStart: iso('2026-07-12T15:00:00'),
          scheduledEnd: iso('2026-07-12T16:00:00'),
        }),
      ],
    });

    requestStartNow('started', NOW);
    await flush();

    expect(useConfirmStore.getState().request).toBeNull(); // no dialog
    expect(useTimerStore.getState().phase).toBe('running');
    expect(task('started').status).toBe('active');
    expect(task('scheduled').scheduledStart).toBe(iso('2026-07-12T15:00:00')); // NOT pushed
  });

  it('a conflict prompts for confirmation when the prompt setting is on', () => {
    useTaskStore.setState({
      settings: { ...DEFAULT_SETTINGS, conflictPromptEnabled: true },
      tasks: [
        seed('started', { durationMinutes: 20 }),
        seed('scheduled', {
          scheduledStart: iso('2026-07-12T15:00:00'),
          scheduledEnd: iso('2026-07-12T16:00:00'),
        }),
      ],
    });

    requestStartNow('started', NOW);

    const request = useConfirmStore.getState().request;
    expect(request).not.toBeNull();
    expect(request!.moves).toHaveLength(1);
    expect(request!.moves[0].toStart).toBe(iso('2026-07-12T15:30:00'));
    expect(useTimerStore.getState().phase).toBe('idle');
    expect(task('scheduled').scheduledStart).toBe(iso('2026-07-12T15:00:00'));
  });

  it('cancel aborts: Start now is not applied at all (prompt on)', async () => {
    useTaskStore.setState({
      settings: { ...DEFAULT_SETTINGS, conflictPromptEnabled: true },
      tasks: [
        seed('started', { durationMinutes: 20 }),
        seed('scheduled', {
          scheduledStart: iso('2026-07-12T15:00:00'),
          scheduledEnd: iso('2026-07-12T16:00:00'),
        }),
      ],
    });

    requestStartNow('started', NOW);
    await useConfirmStore.getState().resolve(false);

    expect(useTimerStore.getState().phase).toBe('idle');
    expect(task('started').status).toBe('pending');
    expect(task('scheduled').scheduledStart).toBe(iso('2026-07-12T15:00:00'));
  });

  it('confirm applies the snapped move and starts the timer (prompt on)', async () => {
    useTaskStore.setState({
      settings: { ...DEFAULT_SETTINGS, conflictPromptEnabled: true },
      tasks: [
        seed('started', { durationMinutes: 20 }),
        seed('scheduled', {
          scheduledStart: iso('2026-07-12T15:00:00'),
          scheduledEnd: iso('2026-07-12T16:00:00'),
        }),
      ],
    });

    requestStartNow('started', NOW);
    await useConfirmStore.getState().resolve(true);
    await flush();

    expect(useTimerStore.getState().phase).toBe('running');
    expect(task('started').status).toBe('active');
    expect(task('scheduled').scheduledStart).toBe(iso('2026-07-12T15:30:00'));
  });

  it('prompts to pause when another task is already running (§4.4)', async () => {
    useTaskStore.setState({ tasks: [seed('a'), seed('b')] });
    await useTimerStore.getState().start('a', NOW.getTime());

    requestStartNow('b', NOW);

    const request = useConfirmStore.getState().request;
    expect(request).not.toBeNull();
    expect(request!.title).toMatch(/already running/i);
    expect(useTimerStore.getState().activeTaskId).toBe('a');
  });
});

describe('requestPlaceAt', () => {
  it('applies without a prompt when the slot is free, and records undo', async () => {
    useTaskStore.setState({ tasks: [seed('a')] });

    requestPlaceAt('a', iso('2026-07-12T10:00:00'));
    await flush();

    expect(useConfirmStore.getState().request).toBeNull();
    expect(task('a').scheduledStart).toBe(iso('2026-07-12T10:00:00'));
    expect(useTaskStore.getState().undoStack.length).toBeGreaterThan(0);
  });

  it('cancel calls revert (calendar snap-back) and leaves state alone (prompt on)', async () => {
    useTaskStore.setState({
      settings: { ...DEFAULT_SETTINGS, conflictPromptEnabled: true },
      tasks: [
        seed('a'),
        seed('b', {
          scheduledStart: iso('2026-07-12T10:30:00'),
          scheduledEnd: iso('2026-07-12T11:30:00'),
        }),
      ],
    });

    let reverted = false;
    requestPlaceAt('a', iso('2026-07-12T10:00:00'), () => {
      reverted = true;
    });
    await useConfirmStore.getState().resolve(false);

    expect(reverted).toBe(true);
    expect(task('a').scheduledStart).toBeUndefined();
    expect(task('b').scheduledStart).toBe(iso('2026-07-12T10:30:00'));
  });
});
