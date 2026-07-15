// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { EnforcementDialog } from './EnforcementDialog';
import { useTaskStore } from '../stores/taskStore';
import { useTimerStore } from '../stores/timerStore';
import type { Task } from '../types';
import { DEFAULT_SETTINGS } from '../types';

const T0 = Date.parse('2026-07-12T09:00:00Z');

function expiredState(): void {
  const task: Task = {
    id: 'a',
    title: 'Write the report',
    durationMinutes: 10,
    quadrant: 'urgent-important',
    status: 'active',
    elapsedMinutes: 10,
    extensionsMinutes: 0,
    createdAt: new Date(T0).toISOString(),
    originalQuadrant: 'urgent-important',
    escalated: false,
    hasUnseenUpdate: false,
    allowOverlap: false,
    deadlineDerived: false,
    deferralCount: 0,
    sortOrder: 1,
  };
  useTaskStore.setState({ tasks: [task], settings: DEFAULT_SETTINGS, loaded: true });
  useTimerStore.setState({
    phase: 'expired',
    activeTaskId: 'a',
    endsAt: T0 + 10 * 60_000,
    segmentStartedAt: null,
    remainingMs: 0,
  });
}

beforeEach(() => {
  cleanup();
  expiredState();
});

describe('EnforcementDialog', () => {
  it('appears when the timer has expired', () => {
    render(<EnforcementDialog />);
    expect(screen.getByRole('alertdialog')).toBeTruthy();
    expect(screen.getByText('Write the report')).toBeTruthy();
  });

  it('offers no dismissal: no close control, Escape and backdrop do nothing', async () => {
    const user = userEvent.setup();
    render(<EnforcementDialog />);

    expect(screen.queryByRole('button', { name: /close|cancel|dismiss/i })).toBeNull();

    await user.keyboard('{Escape}');
    expect(screen.getByRole('alertdialog')).toBeTruthy();

    await user.click(screen.getByRole('alertdialog'));
    expect(screen.getByRole('alertdialog')).toBeTruthy();
    expect(useTimerStore.getState().phase).toBe('expired');
  });

  it('"Done" completes the task and closes the dialog', async () => {
    const user = userEvent.setup();
    render(<EnforcementDialog />);

    await user.click(screen.getByRole('button', { name: /done/i }));

    expect(useTimerStore.getState().phase).toBe('idle');
    expect(useTaskStore.getState().tasks[0].status).toBe('completed');
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('an extension button grants time, returns to running, and closes the dialog', async () => {
    const user = userEvent.setup();
    render(<EnforcementDialog />);

    await user.click(screen.getByRole('button', { name: '+5 min' }));

    expect(useTimerStore.getState().phase).toBe('running');
    expect(useTaskStore.getState().tasks[0].extensionsMinutes).toBe(5);
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('re-prompts on the next expiry after an extension', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<EnforcementDialog />);

    await user.click(screen.getByRole('button', { name: '+10 min' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();

    await useTimerStore.getState().tick(useTimerStore.getState().endsAt!);
    rerender(<EnforcementDialog />);

    expect(screen.getByRole('alertdialog')).toBeTruthy();
  });

  it('accepts a custom extension amount', async () => {
    const user = userEvent.setup();
    render(<EnforcementDialog />);

    await user.type(screen.getByPlaceholderText('Custom minutes'), '7');
    await user.click(screen.getByRole('button', { name: 'Add' }));

    expect(useTimerStore.getState().phase).toBe('running');
    expect(useTaskStore.getState().tasks[0].extensionsMinutes).toBe(7);
  });

  it('rejects an empty or invalid custom amount', async () => {
    const user = userEvent.setup();
    render(<EnforcementDialog />);

    await user.click(screen.getByRole('button', { name: 'Add' }));

    expect(useTimerStore.getState().phase).toBe('expired');
    expect(screen.getByRole('alertdialog')).toBeTruthy();
  });
});
