// @vitest-environment jsdom
/**
 * Task detail/edit card (DESIGN_V2 §3 / §13): opens from the shared store
 * (used by both list and calendar), shows the fields, and the pencil-icon
 * edit persists through the one task store both views read.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { formatISO, parseISO } from 'date-fns';
import { useDetailStore } from '../stores/detailStore';
import { useTaskStore } from '../stores/taskStore';
import type { Task } from '../types';
import { DEFAULT_SETTINGS, newTask } from '../types';
import { TaskDetailDialog } from './TaskDetailDialog';

afterEach(cleanup);

const iso = (s: string) => formatISO(parseISO(s));

function seed(id: string, overrides: Partial<Task> = {}): Task {
  return {
    ...newTask({ title: 'Write the report', durationMinutes: 30, quadrant: 'urgent-important' }),
    id,
    ...overrides,
  };
}

beforeEach(() => {
  useTaskStore.setState({
    tasks: [],
    settings: DEFAULT_SETTINGS,
    loaded: true,
    undoSnapshot: null,
  });
  useDetailStore.setState({ taskId: null, editing: false });
});

describe('TaskDetailDialog', () => {
  it('renders nothing until a task is opened', () => {
    render(<TaskDetailDialog />);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('shows the task fields, including the derived end and deadline', () => {
    useTaskStore.setState({
      tasks: [
        seed('t1', {
          scheduledStart: iso('2026-07-13T10:00:00'),
          scheduledEnd: iso('2026-07-13T10:30:00'),
          doneByLatest: iso('2026-07-13T17:00:00'),
          notes: 'the important one',
        }),
      ],
    });
    useDetailStore.getState().open('t1');

    render(<TaskDetailDialog />);

    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getByText('Write the report')).toBeTruthy();
    expect(screen.getByText('Do First')).toBeTruthy();
    expect(screen.getByText(/start \+ duration/i)).toBeTruthy();
    expect(screen.getByText('the important one')).toBeTruthy();
  });

  it('shows the escalation note for escalated tasks', () => {
    useTaskStore.setState({
      tasks: [seed('t1', { escalated: true, originalQuadrant: 'noturgent-important' })],
    });
    useDetailStore.getState().open('t1');

    render(<TaskDetailDialog />);

    expect(screen.getByText(/escalated from “Schedule”/i)).toBeTruthy();
  });

  it('the pencil switches to edit mode and saving persists to the store', async () => {
    const user = userEvent.setup();
    useTaskStore.setState({ tasks: [seed('t1')] });
    useDetailStore.getState().open('t1');
    render(<TaskDetailDialog />);

    await user.click(screen.getByLabelText('Edit task'));
    const title = screen.getByLabelText('Title') as HTMLInputElement;
    await user.clear(title);
    await user.type(title, 'Write the WHOLE report');
    await user.click(screen.getByText('Save'));

    const task = useTaskStore.getState().tasks[0];
    expect(task.title).toBe('Write the WHOLE report');
  });

  it('choosing a new priority clears escalation (new baseline)', async () => {
    const user = userEvent.setup();
    useTaskStore.setState({
      tasks: [seed('t1', { escalated: true, originalQuadrant: 'noturgent-important' })],
    });
    useDetailStore.getState().openForEdit('t1');
    render(<TaskDetailDialog />);

    await user.click(screen.getByText('Whenever'));
    await user.click(screen.getByText('Save'));

    const task = useTaskStore.getState().tasks[0];
    expect(task.quadrant).toBe('noturgent-notimportant');
    expect(task.originalQuadrant).toBe('noturgent-notimportant');
    expect(task.escalated).toBe(false);
  });
});
