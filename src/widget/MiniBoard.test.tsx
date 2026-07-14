// @vitest-environment jsdom
/**
 * Expanded widget mini view (DESIGN_V3 §2.3 / §8): add, mark done, and edit
 * through the SAME task store the main view uses — a compact rendering,
 * not a reimplementation. Web expand/collapse swaps the floating window
 * (Document PiP can't be script-resized); the native path resizes its own
 * Tauri window and is untouched by these web mechanics (§2.5).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useTaskStore } from '../stores/taskStore';
import type { Task } from '../types';
import { DEFAULT_SETTINGS, newTask } from '../types';
import { MiniBoard } from './MiniBoard';
import { useTrackerStore, WEB_SIZES } from './trackerStore';

afterEach(cleanup);

function seed(id: string, overrides: Partial<Task> = {}): Task {
  return {
    ...newTask({ title: `Task ${id}`, durationMinutes: 30, quadrant: 'urgent-important' }),
    id,
    ...overrides,
  };
}

const task = (id: string) => useTaskStore.getState().tasks.find((t) => t.id === id)!;

beforeEach(() => {
  vi.unstubAllGlobals();
  useTaskStore.setState({
    tasks: [],
    settings: DEFAULT_SETTINGS,
    loaded: true,
    undoStack: [],
  });
  useTrackerStore.setState({ open: false, expanded: false, webWindow: null });
});

describe('MiniBoard (shared widget content)', () => {
  it('quick-adds a task into the shared store', async () => {
    const user = userEvent.setup();
    render(<MiniBoard />);

    await user.type(screen.getByLabelText('Quick add task'), 'Widget-added task');
    await user.click(screen.getByText('Add'));

    const added = useTaskStore.getState().tasks[0];
    expect(added.title).toBe('Widget-added task');
    expect(added.doneByLatest).toBeTruthy(); // required deadline defaulted
  });

  it('marks a task done and notifies the other window', async () => {
    const user = userEvent.setup();
    const notify = vi.fn();
    useTaskStore.setState({ tasks: [seed('a')] });
    render(<MiniBoard notify={notify} />);

    await user.click(screen.getByLabelText('Mark Task a done'));

    expect(task('a').status).toBe('completed');
    expect(notify).toHaveBeenCalled();
  });

  it('edits title AND duration through the same store (§3.1 v4)', async () => {
    const user = userEvent.setup();
    useTaskStore.setState({ tasks: [seed('a')] });
    render(<MiniBoard />);

    await user.click(screen.getByText('Task a')); // opens the row editor
    const input = screen.getByLabelText('Edit Task a');
    await user.clear(input);
    await user.type(input, 'Renamed from widget');
    const minutes = screen.getByLabelText('Duration minutes');
    await user.clear(minutes);
    await user.type(minutes, '45');
    await user.click(screen.getByText('Save'));

    expect(task('a').title).toBe('Renamed from widget');
    expect(task('a').durationMinutes).toBe(45);
  });

  it('editing the start places the task through the scheduling rules (§3.1 v4)', async () => {
    const user = userEvent.setup();
    useTaskStore.setState({ tasks: [seed('a')] });
    render(<MiniBoard />);

    await user.click(screen.getByText('Task a'));
    fireEvent.change(screen.getByLabelText('Start of Task a'), {
      target: { value: '2026-07-15T10:00' },
    });
    await user.click(screen.getByText('Save'));

    const placed = task('a');
    expect(placed.scheduledStart).toBeTruthy();
    expect(new Date(placed.scheduledStart!).getHours()).toBe(10);
    expect(placed.scheduledEnd).toBeTruthy(); // end derived by the engine
  });
});

describe('web expand/collapse (window swap)', () => {
  function fakeWindow(): Window {
    return {
      closed: false,
      close: vi.fn(function (this: { closed: boolean }) {
        this.closed = true;
      }),
      addEventListener: vi.fn(),
    } as unknown as Window;
  }

  it('expanding reopens the floating window at the expanded size', async () => {
    const first = fakeWindow();
    const second = fakeWindow();
    const open = vi.fn().mockReturnValueOnce(first).mockReturnValueOnce(second);
    vi.stubGlobal('open', open);

    await useTrackerStore.getState().toggle();
    await useTrackerStore.getState().setExpanded(true);

    expect(first.close).toHaveBeenCalled();
    expect(open).toHaveBeenLastCalledWith(
      '',
      'killadhd-tracker',
      expect.stringContaining(`width=${WEB_SIZES.expanded.width}`),
    );
    expect(useTrackerStore.getState().expanded).toBe(true);
    expect(useTrackerStore.getState().webWindow).toBe(second);
  });

  it('collapsing swaps back to the compact size', async () => {
    const wins = [fakeWindow(), fakeWindow(), fakeWindow()];
    const open = vi.fn();
    wins.forEach((w) => open.mockReturnValueOnce(w));
    vi.stubGlobal('open', open);

    await useTrackerStore.getState().toggle();
    await useTrackerStore.getState().setExpanded(true);
    await useTrackerStore.getState().setExpanded(false);

    expect(open).toHaveBeenLastCalledWith(
      '',
      'killadhd-tracker',
      expect.stringContaining(`width=${WEB_SIZES.collapsed.width}`),
    );
    expect(useTrackerStore.getState().expanded).toBe(false);
  });
});
