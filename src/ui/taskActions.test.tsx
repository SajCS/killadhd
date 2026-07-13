// @vitest-environment jsdom
/**
 * New task actions (DESIGN_V3 §3 / §8): Done completes immediately with no
 * timer; the Schedule dialog places an existing task at a chosen start with
 * end via duration or a typed end.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { formatISO, parseISO } from 'date-fns';
import { useTaskStore } from '../stores/taskStore';
import { useTimerStore } from '../stores/timerStore';
import type { Task } from '../types';
import { DEFAULT_SETTINGS, newTask } from '../types';
import { ScheduleTaskDialog, useScheduleDialog } from './ScheduleTaskDialog';

afterEach(cleanup);

const iso = (s: string) => formatISO(parseISO(s));

function seed(id: string, overrides: Partial<Task> = {}): Task {
  return {
    ...newTask({ title: `Task ${id}`, durationMinutes: 29, quadrant: 'urgent-important' }),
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
  useScheduleDialog.setState({ taskId: null });
});

describe('completeNow (Done, §3)', () => {
  it('completes a pending task immediately, without any timer session', async () => {
    useTaskStore.setState({ tasks: [seed('a')] });

    await useTaskStore.getState().completeNow('a');

    expect(task('a').status).toBe('completed');
    expect(task('a').completedAt).toBeTruthy();
    expect(useTimerStore.getState().phase).toBe('idle'); // no timer involved
  });

  it('never touches the active task (the timer owns its completion)', async () => {
    useTaskStore.setState({ tasks: [seed('a', { status: 'active' })] });
    await useTaskStore.getState().completeNow('a');
    expect(task('a').status).toBe('active');
  });
});

describe('ScheduleTaskDialog (Schedule, §3)', () => {
  it('places the task at the chosen start; end derived from the exact duration', async () => {
    const user = userEvent.setup();
    useTaskStore.setState({ tasks: [seed('a')] });
    useScheduleDialog.getState().open('a');
    render(<ScheduleTaskDialog />);

    fireEvent.change(screen.getByLabelText('Start time'), {
      target: { value: '2026-07-14T10:00' },
    });
    await user.click(screen.getByText('Place on calendar'));

    expect(task('a').scheduledStart).toBe(iso('2026-07-14T10:00:00'));
    expect(task('a').scheduledEnd).toBe(iso('2026-07-14T10:29:00')); // 29 min exact
  });

  it('typing an end sets the duration exactly (§4)', async () => {
    const user = userEvent.setup();
    useTaskStore.setState({ tasks: [seed('a')] });
    useScheduleDialog.getState().open('a');
    render(<ScheduleTaskDialog />);

    fireEvent.change(screen.getByLabelText('Start time'), {
      target: { value: '2026-07-14T10:00' },
    });
    fireEvent.change(screen.getByLabelText('End time'), {
      target: { value: '2026-07-14T10:37' },
    });
    await user.click(screen.getByText('Place on calendar'));

    expect(task('a').durationMinutes).toBe(37);
    expect(task('a').scheduledEnd).toBe(iso('2026-07-14T10:37:00'));
  });
});
