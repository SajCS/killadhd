/**
 * Task + settings store. Owns the task list, persists every mutation through
 * the db layer, and delegates all scheduling maths to the pure logic modules.
 *
 * Scheduling model (Phase 2.5, DESIGN_CALENDAR.md): tasks without a start
 * live in the backlog; explicit placements (drag, create-with-time, Start
 * now) flow through the pure placement engine and are applied here via
 * `applyPlacement`, which also records a one-level undo (§9.8).
 */
import { create } from 'zustand';
import { activeBusyBlocks } from '../calendarSync/googleBusy';
import { getDb } from '../db/database';
import { escalate } from '../logic/priority';
import { planSchedule, reschedule } from '../logic/scheduler';
import type { DayWindow, PlacementResult } from '../logic/scheduler';
import type { Quadrant, Settings, Task } from '../types';
import { DEFAULT_SETTINGS, newTask } from '../types';

export interface TaskDraft {
  title: string;
  notes?: string;
  durationMinutes: number;
  quadrant: Quadrant;
  doneByLatest?: string;
  /** True when doneByLatest was defaulted from the day, not user-picked. */
  deadlineDerived?: boolean;
}

interface TaskState {
  tasks: Task[];
  settings: Settings;
  loaded: boolean;
  /**
   * Session-scoped undo stack (DESIGN_V2 §5): one snapshot per schedule
   * change since the last checkpoint (set when the calendar is entered).
   * Undo pops one change at a time, back to the checkpoint.
   */
  undoStack: Task[][];

  hydrate(): Promise<void>;
  addTask(draft: TaskDraft): Promise<Task>;
  updateTask(id: string, patch: Partial<Task>): Promise<void>;
  removeTask(id: string): Promise<void>;
  /** Apply push-back after an extension and persist the shifted schedule. */
  pushBack(fromTaskId: string, deltaMinutes: number): Promise<void>;
  /** Re-lay out the plan from now, rolling overflow past day-end to tomorrow. */
  replan(now?: Date): Promise<void>;
  /**
   * Apply a computed placement (drag / Start now / resize / create-with-time).
   * Confirmation for conflict-driven moves happens BEFORE calling this.
   */
  applyPlacement(result: PlacementResult, opts?: { undoable?: boolean }): Promise<void>;
  /** Undo the most recent schedule change (repeatable back to the checkpoint). */
  undoLastReschedule(): Promise<void>;
  /** Start a fresh undo session (called on entering the calendar view, §5). */
  checkpointUndo(): void;
  /** Take a task off the board: push to tomorrow's backlog (counts towards escalation). */
  deferTask(id: string): Promise<void>;
  /**
   * "I had a spare moment and just did it" (DESIGN_V3 §3): complete a task
   * immediately, no timer session. The active task still goes through the
   * timer's Done so its elapsed time is banked.
   */
  completeNow(id: string): Promise<void>;
  /** Run the §7.5 escalation pass (called periodically and on focus). */
  runEscalation(now?: Date): Promise<void>;
  saveSettings(patch: Partial<Settings>): Promise<void>;
  /** Replace the whole task list (used by Phase 2+ pure-logic passes). */
  applyTasks(tasks: Task[]): Promise<void>;
}

/**
 * The daily active window from settings, for the placement engine —
 * including any synced external busy time (DESIGN_V3 §1.4), so pushed
 * tasks and suggestions automatically avoid meetings.
 */
export function dayWindowOf(settings: Settings): DayWindow {
  return {
    dayStartsAt: settings.dayStartsAt,
    dayEndsAt: settings.dayEndsAt,
    busyBlocks: activeBusyBlocks(),
  };
}

async function persistChanged(before: Task[], after: Task[]): Promise<void> {
  const db = await getDb();
  const prev = new Map(before.map((t) => [t.id, t]));
  await Promise.all(
    after.filter((t) => prev.get(t.id) !== t).map((t) => db.upsertTask(t)),
  );
}

export const useTaskStore = create<TaskState>((set, get) => ({
  tasks: [],
  settings: DEFAULT_SETTINGS,
  loaded: false,
  undoStack: [],

  async hydrate() {
    const db = await getDb();
    const [tasks, settings] = await Promise.all([db.loadTasks(), db.loadSettings()]);
    set({ tasks, settings, loaded: true });
    await get().runEscalation();
  },

  async addTask(draft) {
    const { tasks } = get();
    const maxOrder = tasks.reduce((m, t) => Math.max(m, t.sortOrder), 0);
    const task = newTask({ ...draft, sortOrder: maxOrder + 1 });
    set({ tasks: [...tasks, task] });
    const db = await getDb();
    await db.upsertTask(task);
    return task;
  },

  async updateTask(id, patch) {
    const before = get().tasks;
    const after = before.map((t) => (t.id === id ? { ...t, ...patch } : t));
    set({ tasks: after });
    await persistChanged(before, after);
  },

  async removeTask(id) {
    set({ tasks: get().tasks.filter((t) => t.id !== id) });
    const db = await getDb();
    await db.deleteTask(id);
  },

  async pushBack(fromTaskId, deltaMinutes) {
    const before = get().tasks;
    const after = reschedule(before, fromTaskId, deltaMinutes);
    set({ tasks: after });
    await persistChanged(before, after);
  },

  async replan(now = new Date()) {
    const before = get().tasks;
    const { dayEndsAt, dayStartsAt } = get().settings;
    const after = planSchedule(before, now, dayEndsAt, dayStartsAt);
    set({ tasks: after });
    await persistChanged(before, after);
  },

  async applyPlacement(result, opts = {}) {
    const before = get().tasks;
    set({
      tasks: result.tasks,
      undoStack:
        opts.undoable === false
          ? get().undoStack
          : [...get().undoStack.slice(-49), before], // cap the session stack
    });
    await persistChanged(before, result.tasks);
  },

  async undoLastReschedule() {
    const stack = get().undoStack;
    const snapshot = stack[stack.length - 1];
    if (!snapshot) return;
    const before = get().tasks;
    // Tasks created/deleted since the snapshot keep their current state.
    const restored = before.map((t) => snapshot.find((s) => s.id === t.id) ?? t);
    set({ tasks: restored, undoStack: stack.slice(0, -1) });
    await persistChanged(before, restored);
  },

  checkpointUndo() {
    set({ undoStack: [] });
  },

  async completeNow(id) {
    const task = get().tasks.find((t) => t.id === id);
    if (!task || task.status === 'completed' || task.status === 'active') return;
    await get().updateTask(id, {
      status: 'completed',
      completedAt: new Date().toISOString(),
    });
  },

  async deferTask(id) {
    const task = get().tasks.find((t) => t.id === id);
    if (!task || task.status === 'completed' || task.status === 'active') return;
    await get().updateTask(id, {
      status: 'deferred',
      deferralCount: task.deferralCount + 1,
      scheduledStart: undefined,
      scheduledEnd: undefined,
    });
    await get().runEscalation();
  },

  async runEscalation(now = new Date()) {
    const before = get().tasks;
    const after = escalate(before, now);
    set({ tasks: after });
    await persistChanged(before, after);
  },

  async saveSettings(patch) {
    const settings = { ...get().settings, ...patch };
    set({ settings });
    const db = await getDb();
    await db.saveSettings(settings);
  },

  async applyTasks(tasks) {
    const before = get().tasks;
    set({ tasks });
    await persistChanged(before, tasks);
  },
}));
