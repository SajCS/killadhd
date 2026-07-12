/**
 * Task + settings store. Owns the task list, persists every mutation through
 * the db layer, and delegates all scheduling maths to the pure logic modules.
 */
import { create } from 'zustand';
import { getDb } from '../db/database';
import { escalate } from '../logic/priority';
import { planSchedule, reschedule } from '../logic/scheduler';
import type { Quadrant, Settings, Task } from '../types';
import { DEFAULT_SETTINGS, newTask } from '../types';

export interface TaskDraft {
  title: string;
  notes?: string;
  durationMinutes: number;
  quadrant: Quadrant;
  doneByLatest?: string;
}

interface TaskState {
  tasks: Task[];
  settings: Settings;
  loaded: boolean;

  hydrate(): Promise<void>;
  addTask(draft: TaskDraft): Promise<Task>;
  updateTask(id: string, patch: Partial<Task>): Promise<void>;
  removeTask(id: string): Promise<void>;
  /** Apply push-back after an extension and persist the shifted schedule. */
  pushBack(fromTaskId: string, deltaMinutes: number): Promise<void>;
  /** Re-lay out the plan from now, rolling overflow past day-end to tomorrow. */
  replan(now?: Date): Promise<void>;
  /** Push a task to tomorrow explicitly (counts towards escalation). */
  deferTask(id: string): Promise<void>;
  /** Run the §7.5 escalation pass (called periodically and on focus). */
  runEscalation(now?: Date): Promise<void>;
  saveSettings(patch: Partial<Settings>): Promise<void>;
  /** Replace the whole task list (used by Phase 2+ pure-logic passes). */
  applyTasks(tasks: Task[]): Promise<void>;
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

  async hydrate() {
    const db = await getDb();
    const [tasks, settings] = await Promise.all([db.loadTasks(), db.loadSettings()]);
    set({ tasks, settings, loaded: true });
    await get().runEscalation();
    await get().replan();
  },

  async addTask(draft) {
    const { tasks } = get();
    const maxOrder = tasks.reduce((m, t) => Math.max(m, t.sortOrder), 0);
    const task = newTask({ ...draft, sortOrder: maxOrder + 1 });
    set({ tasks: [...tasks, task] });
    const db = await getDb();
    await db.upsertTask(task);
    await get().replan();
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

  async deferTask(id) {
    const task = get().tasks.find((t) => t.id === id);
    if (!task || task.status === 'completed' || task.status === 'active') return;
    await get().updateTask(id, {
      status: 'deferred',
      deferralCount: task.deferralCount + 1,
    });
    await get().runEscalation();
    await get().replan();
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
