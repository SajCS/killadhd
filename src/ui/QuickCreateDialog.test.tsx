// @vitest-environment jsdom
/**
 * Empty-slot create (DESIGN_V2 §4.2 / §13): the dialog opens pre-filled
 * with the clicked start, duration defaults to one slot and is adjustable,
 * the end is derived, and saving places the task at that time.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { formatISO, parseISO } from 'date-fns';
import { SLOT_MINUTES } from '../logic/time';
import { useTaskStore } from '../stores/taskStore';
import { DEFAULT_SETTINGS } from '../types';
import { QuickCreateDialog } from './QuickCreateDialog';

afterEach(cleanup);

const START = formatISO(parseISO('2026-07-14T13:00:00'));

beforeEach(() => {
  useTaskStore.setState({
    tasks: [],
    settings: DEFAULT_SETTINGS,
    loaded: true,
    undoStack: [],
  });
});

describe('QuickCreateDialog', () => {
  it('pre-fills the clicked start and defaults duration to one slot', () => {
    render(<QuickCreateDialog startIso={START} onClose={() => {}} />);

    const start = screen.getByLabelText(/starts/i) as HTMLInputElement;
    expect(start.value).toBe('2026-07-14T13:00');
    expect((screen.getByLabelText('Duration minutes') as HTMLInputElement).value).toBe(
      String(SLOT_MINUTES),
    );
    expect((screen.getByLabelText('End time') as HTMLInputElement).value).toBe('2026-07-14T13:15');
  });

  it('the derived end follows a duration change, and a typed end sets the duration (§7.3)', async () => {
    const user = userEvent.setup();
    render(<QuickCreateDialog startIso={START} onClose={() => {}} />);

    const minutes = screen.getByLabelText('Duration minutes');
    await user.clear(minutes);
    await user.type(minutes, '45');
    await user.tab();
    expect((screen.getByLabelText('End time') as HTMLInputElement).value).toBe('2026-07-14T13:45');

    // Typing an end works too: duration follows (start + duration = end).
    const end = screen.getByLabelText('End time') as HTMLInputElement;
    fireEvent.change(end, { target: { value: '2026-07-14T14:30' } });
    expect((screen.getByLabelText('Duration minutes') as HTMLInputElement).value).toBe('30');
    expect((screen.getByLabelText('Duration hours') as HTMLInputElement).value).toBe('1');
  });

  it('saving creates the task and schedules it at the chosen slot', async () => {
    const user = userEvent.setup();
    let closed = false;
    render(<QuickCreateDialog startIso={START} onClose={() => (closed = true)} />);

    await user.type(screen.getByLabelText('Task title'), 'Slot task');
    await user.click(screen.getByText('Add & schedule'));

    const task = useTaskStore.getState().tasks[0];
    expect(task.title).toBe('Slot task');
    expect(task.scheduledStart).toBe(formatISO(parseISO('2026-07-14T13:00:00')));
    expect(task.scheduledEnd).toBe(formatISO(parseISO('2026-07-14T13:15:00')));
    expect(closed).toBe(true);
  });
});
