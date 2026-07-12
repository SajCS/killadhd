// @vitest-environment jsdom
/**
 * Smoke tests: the calendar renders scheduled tasks as events, keeps the
 * backlog list for unscheduled ones, and exposes the day-window controls.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { formatISO, parseISO } from 'date-fns';
import { useTaskStore } from '../stores/taskStore';
import type { Task } from '../types';
import { DEFAULT_SETTINGS, newTask } from '../types';
import { CalendarView } from './CalendarView';

afterEach(cleanup);

const iso = (s: string) => formatISO(parseISO(s));

function seed(id: string, overrides: Partial<Task> = {}): Task {
  return {
    ...newTask({ title: id, durationMinutes: 30, quadrant: 'urgent-important' }),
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
});

describe('CalendarView', () => {
  it('renders scheduled tasks on the grid and unscheduled ones in the backlog', () => {
    const today = new Date();
    const dayIso = formatISO(today, { representation: 'date' });
    useTaskStore.setState({
      tasks: [
        seed('on-grid', {
          title: 'On the grid',
          scheduledStart: iso(`${dayIso}T10:00:00`),
          scheduledEnd: iso(`${dayIso}T10:30:00`),
        }),
        seed('backlogged', { title: 'Still unscheduled' }),
      ],
    });

    render(<CalendarView />);

    expect(screen.getByText('On the grid')).toBeTruthy();
    expect(screen.getByText('Still unscheduled')).toBeTruthy();
    expect(screen.getByText(/backlog — drag onto the calendar \(1\)/i)).toBeTruthy();
  });

  it('shows the friendly empty state when nothing is unscheduled', () => {
    render(<CalendarView />);
    expect(screen.getByText(/nothing unscheduled/i)).toBeTruthy();
  });

  it('exposes editable day-window inputs in the calendar itself (§5.4)', () => {
    render(<CalendarView />);
    const inputs = screen
      .getAllByTitle(/(start|end) of your day/i)
      .map((el) => (el as HTMLInputElement).value);
    expect(inputs).toContain(DEFAULT_SETTINGS.dayStartsAt);
    expect(inputs).toContain(DEFAULT_SETTINGS.dayEndsAt);
  });
});
