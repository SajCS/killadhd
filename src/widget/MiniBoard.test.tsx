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
import { useConfirmStore } from '../stores/confirmStore';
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
  useTrackerStore.setState({ open: false, expanded: false, webWindow: null, webWindowKind: null });
  useConfirmStore.setState({ request: null });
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

describe('Start button (§3.3 v4)', () => {
  it('renders per pending task and calls the platform-injected onStart', async () => {
    const user = userEvent.setup();
    const onStart = vi.fn();
    useTaskStore.setState({ tasks: [seed('a')] });
    render(<MiniBoard onStart={onStart} />);

    await user.click(screen.getByLabelText('Start Task a'));

    expect(onStart).toHaveBeenCalledWith('a');
  });

  it('is absent when no onStart is injected (platform decides)', () => {
    useTaskStore.setState({ tasks: [seed('a')] });
    render(<MiniBoard />);
    expect(screen.queryByLabelText('Start Task a')).toBeNull();
  });
});

describe('drag-to-reorder (§3.2 v4)', () => {
  it('dropping onto a scheduled task takes its slot via the placement cascade', async () => {
    // The widget lists TODAY's tasks, so schedule b for later today.
    const slot = new Date();
    slot.setHours(22, 0, 0, 0);
    const slotEnd = new Date(slot.getTime() + 30 * 60_000);
    useTaskStore.setState({
      tasks: [
        seed('a'), // backlog task being dragged
        seed('b', {
          scheduledStart: slot.toISOString(),
          scheduledEnd: slotEnd.toISOString(),
        }),
      ],
    });
    render(<MiniBoard />);

    fireEvent.dragStart(screen.getByTestId('mini-row-a'));
    fireEvent.drop(screen.getByTestId('mini-row-b'));

    // The existing conflict dialog gates the move (Push / Overlap / Cancel).
    expect(useConfirmStore.getState().request).not.toBeNull();
    await useConfirmStore.getState().resolve(true); // Push

    // a took b's slot; b was pushed by the existing cascade.
    expect(new Date(task('a').scheduledStart!).getTime()).toBe(slot.getTime());
    expect(new Date(task('b').scheduledStart!).getTime()).toBeGreaterThan(slot.getTime());
  });

  it('dropping onto a backlog task reorders the plan (sortOrder)', async () => {
    const a = seed('a');
    const b = seed('b');
    const c = seed('c');
    a.sortOrder = 1;
    b.sortOrder = 2;
    c.sortOrder = 3;
    useTaskStore.setState({ tasks: [a, b, c] });
    render(<MiniBoard />);

    fireEvent.dragStart(screen.getByTestId('mini-row-c'));
    fireEvent.drop(screen.getByTestId('mini-row-a'));
    await new Promise((r) => setTimeout(r, 0));

    const order = [...useTaskStore.getState().tasks].sort((x, y) => x.sortOrder - y.sortOrder);
    expect(order.map((t) => t.id)).toEqual(['c', 'a', 'b']);

    // The RENDERED list must reflect the new order too (regression: the
    // list used to ignore sortOrder, so reordering looked like a no-op).
    const rendered = screen
      .getAllByTestId(/mini-row-/)
      .map((el) => el.getAttribute('data-testid'));
    expect(rendered).toEqual(['mini-row-c', 'mini-row-a', 'mini-row-b']);
  });

  it('dragstart primes dataTransfer so WebKit initiates the drag at all', () => {
    useTaskStore.setState({ tasks: [seed('a'), seed('b')] });
    render(<MiniBoard />);

    const setData = vi.fn();
    fireEvent.dragStart(screen.getByTestId('mini-row-a'), {
      dataTransfer: { setData, effectAllowed: '' },
    });

    expect(setData).toHaveBeenCalledWith('text/plain', 'a');
  });
});

describe('web expand/collapse keeps the window and its position (§8 v5)', () => {
  function fakeWindow(): Window {
    return {
      closed: false,
      screenX: 640,
      screenY: 128,
      close: vi.fn(function (this: { closed: boolean }) {
        this.closed = true;
      }),
      resizeTo: vi.fn(),
      addEventListener: vi.fn(),
    } as unknown as Window;
  }

  it('expanding resizes the SAME popout in place — never close/reopen', async () => {
    const win = fakeWindow();
    const open = vi.fn().mockReturnValue(win);
    vi.stubGlobal('open', open);

    await useTrackerStore.getState().toggle();
    await useTrackerStore.getState().setExpanded(true);
    await useTrackerStore.getState().setExpanded(false);

    expect(open).toHaveBeenCalledTimes(1); // the original open only
    expect(win.close).not.toHaveBeenCalled();
    expect(win.resizeTo).toHaveBeenNthCalledWith(
      1,
      WEB_SIZES.expanded.width,
      WEB_SIZES.expanded.height,
    );
    expect(win.resizeTo).toHaveBeenNthCalledWith(
      2,
      WEB_SIZES.collapsed.width,
      WEB_SIZES.collapsed.height,
    );
    expect(useTrackerStore.getState().webWindow).toBe(win);
  });

  it('closing remembers the position; reopening restores it', async () => {
    const map = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => void map.set(k, v),
      removeItem: (k: string) => void map.delete(k),
    } as Storage);
    const win = fakeWindow();
    const open = vi.fn().mockReturnValue(win);
    vi.stubGlobal('open', open);

    await useTrackerStore.getState().toggle(); // open
    await useTrackerStore.getState().toggle(); // close → remembers 640,128
    await useTrackerStore.getState().toggle(); // reopen

    expect(open).toHaveBeenLastCalledWith(
      '',
      'killadhd-tracker',
      expect.stringContaining('left=640,top=128'),
    );
  });
});
