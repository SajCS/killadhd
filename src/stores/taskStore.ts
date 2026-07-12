/**
 * Task + settings store. Owns the task list, persists every mutation through
 * the db layer, and delegates all scheduling maths to the pure logic modules.
 */
import { create } from 'zustand';
import { getDb } from '../db/database';
import { planDay, reschedule } from '../logic/scheduler';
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
  /** Re-lay out today's plan starting from now. */
  replan(now?: Date): Promise<void>;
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
    const after = planDay(before, now);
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
