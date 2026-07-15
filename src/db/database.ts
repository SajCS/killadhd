/**
 * Persistence layer. Inside Tauri this is SQLite via tauri-plugin-sql;
 * in a plain browser (vite dev without the shell, tests) it falls back to
 * localStorage so the app stays runnable.
 */
import { isTauri } from '@tauri-apps/api/core';
import type { Quadrant, Settings, Task, TaskStatus } from '../types';
import { DEFAULT_SETTINGS } from '../types';

interface TaskRow {
  id: string;
  title: string;
  notes: string | null;
  duration_minutes: number;
  quadrant: string;
  scheduled_start: string | null;
  scheduled_end: string | null;
  done_by_latest: string | null;
  status: string;
  elapsed_minutes: number;
  extensions_minutes: number;
  created_at: string;
  completed_at: string | null;
  original_quadrant: string;
  escalated: number;
  deferral_count: number;
  sort_order: number;
  has_unseen_update: number;
  last_update_reason: string | null;
  allow_overlap: number;
  deadline_derived: number;
}

function rowToTask(row: TaskRow): Task {
  return {
    id: row.id,
    title: row.title,
    notes: row.notes ?? undefined,
    durationMinutes: row.duration_minutes,
    quadrant: row.quadrant as Quadrant,
    scheduledStart: row.scheduled_start ?? undefined,
    scheduledEnd: row.scheduled_end ?? undefined,
    doneByLatest: row.done_by_latest ?? undefined,
    status: row.status as TaskStatus,
    elapsedMinutes: row.elapsed_minutes,
    extensionsMinutes: row.extensions_minutes,
    createdAt: row.created_at,
    completedAt: row.completed_at ?? undefined,
    originalQuadrant: row.original_quadrant as Quadrant,
    escalated: row.escalated !== 0,
    deferralCount: row.deferral_count,
    sortOrder: row.sort_order,
    hasUnseenUpdate: row.has_unseen_update !== 0,
    lastUpdateReason: row.last_update_reason ?? undefined,
    allowOverlap: row.allow_overlap !== 0,
    deadlineDerived: row.deadline_derived !== 0,
  };
}

interface Backend {
  loadTasks(): Promise<Task[]>;
  upsertTask(task: Task): Promise<void>;
  deleteTask(id: string): Promise<void>;
  loadSettings(): Promise<Settings>;
  saveSettings(settings: Settings): Promise<void>;
}

async function sqliteBackend(): Promise<Backend> {
  const { default: Database } = await import('@tauri-apps/plugin-sql');
  const db = await Database.load('sqlite:killadhd.db');

  return {
    async loadTasks() {
      const rows = await db.select<TaskRow[]>(
        'SELECT * FROM tasks ORDER BY sort_order, created_at',
      );
      return rows.map(rowToTask);
    },

    async upsertTask(t: Task) {
      await db.execute(
        `INSERT INTO tasks (
           id, title, notes, duration_minutes, quadrant,
           scheduled_start, scheduled_end, done_by_latest,
           status, elapsed_minutes, extensions_minutes,
           created_at, completed_at, original_quadrant, escalated,
           deferral_count, sort_order, has_unseen_update, last_update_reason,
           allow_overlap, deadline_derived
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21)
         ON CONFLICT(id) DO UPDATE SET
           title=$2, notes=$3, duration_minutes=$4, quadrant=$5,
           scheduled_start=$6, scheduled_end=$7, done_by_latest=$8,
           status=$9, elapsed_minutes=$10, extensions_minutes=$11,
           created_at=$12, completed_at=$13, original_quadrant=$14,
           escalated=$15, deferral_count=$16, sort_order=$17,
           has_unseen_update=$18, last_update_reason=$19, allow_overlap=$20,
           deadline_derived=$21`,
        [
          t.id,
          t.title,
          t.notes ?? null,
          t.durationMinutes,
          t.quadrant,
          t.scheduledStart ?? null,
          t.scheduledEnd ?? null,
          t.doneByLatest ?? null,
          t.status,
          t.elapsedMinutes,
          t.extensionsMinutes,
          t.createdAt,
          t.completedAt ?? null,
          t.originalQuadrant,
          t.escalated ? 1 : 0,
          t.deferralCount,
          t.sortOrder,
          t.hasUnseenUpdate ? 1 : 0,
          t.lastUpdateReason ?? null,
          t.allowOverlap ? 1 : 0,
          t.deadlineDerived ? 1 : 0,
        ],
      );
    },

    async deleteTask(id: string) {
      await db.execute('DELETE FROM tasks WHERE id = $1', [id]);
    },

    async loadSettings() {
      const rows = await db.select<{ key: string; value: string }[]>(
        "SELECT value FROM settings WHERE key = 'settings'",
      );
      if (rows.length === 0) return { ...DEFAULT_SETTINGS };
      return { ...DEFAULT_SETTINGS, ...(JSON.parse(rows[0].value) as Partial<Settings>) };
    },

    async saveSettings(settings: Settings) {
      await db.execute(
        `INSERT INTO settings (key, value) VALUES ('settings', $1)
         ON CONFLICT(key) DO UPDATE SET value=$1`,
        [JSON.stringify(settings)],
      );
    },
  };
}

/** Last-resort backend (tests, environments without Web Storage). */
function memoryBackend(): Backend {
  const tasks = new Map<string, Task>();
  let settings: Settings = { ...DEFAULT_SETTINGS };
  return {
    async loadTasks() {
      return [...tasks.values()].sort(
        (a, b) => a.sortOrder - b.sortOrder || a.createdAt.localeCompare(b.createdAt),
      );
    },
    async upsertTask(task: Task) {
      tasks.set(task.id, task);
    },
    async deleteTask(id: string) {
      tasks.delete(id);
    },
    async loadSettings() {
      return settings;
    },
    async saveSettings(next: Settings) {
      settings = next;
    },
  };
}

const LS_TASKS = 'killadhd.tasks';
const LS_SETTINGS = 'killadhd.settings';

function localStorageBackend(): Backend {
  const readTasks = (): Task[] =>
    JSON.parse(localStorage.getItem(LS_TASKS) ?? '[]') as Task[];
  const writeTasks = (tasks: Task[]) =>
    localStorage.setItem(LS_TASKS, JSON.stringify(tasks));

  return {
    async loadTasks() {
      return readTasks().sort(
        (a, b) => a.sortOrder - b.sortOrder || a.createdAt.localeCompare(b.createdAt),
      );
    },
    async upsertTask(task: Task) {
      const tasks = readTasks();
      const i = tasks.findIndex((t) => t.id === task.id);
      if (i >= 0) tasks[i] = task;
      else tasks.push(task);
      writeTasks(tasks);
    },
    async deleteTask(id: string) {
      writeTasks(readTasks().filter((t) => t.id !== id));
    },
    async loadSettings() {
      const raw = localStorage.getItem(LS_SETTINGS);
      return raw
        ? { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<Settings>) }
        : { ...DEFAULT_SETTINGS };
    },
    async saveSettings(settings: Settings) {
      localStorage.setItem(LS_SETTINGS, JSON.stringify(settings));
    },
  };
}

function hasLocalStorage(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage !== null;
  } catch {
    return false;
  }
}

let backendPromise: Promise<Backend> | undefined;

export function getDb(): Promise<Backend> {
  backendPromise ??= isTauri()
    ? sqliteBackend()
    : Promise.resolve(hasLocalStorage() ? localStorageBackend() : memoryBackend());
  return backendPromise;
}
