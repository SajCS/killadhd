/**
 * The expanded widget's "mini main view" (DESIGN_V3 §2.3): add tasks, mark
 * them done, and edit titles — the same taskStore the main view uses, in a
 * compact rendering. Shared by BOTH widget platforms; only the window
 * plumbing around it differs (web portal vs native webview).
 *
 * Deliberately excludes Start-now: the enforcement timer lives in the main
 * window, and the widget must never spawn a second one.
 */
import { useState } from 'react';
import { isSameDay, parseISO } from 'date-fns';
import { defaultDeadline, requiresDeadline } from '../logic/deadline';
import { useTaskStore } from '../stores/taskStore';
import type { Task } from '../types';
import { formatMinutes, QUADRANT_META } from '../ui/quadrant';

/** Ping the other window (native) that tasks changed; no-op on web. */
export type MutationNotifier = () => void;

function todayOpen(tasks: Task[]): Task[] {
  const now = new Date();
  return tasks
    .filter(
      (t) =>
        (t.status === 'pending' || t.status === 'active') &&
        (!t.scheduledStart || isSameDay(parseISO(t.scheduledStart), now)),
    )
    .sort((a, b) => (a.scheduledStart ?? '9999').localeCompare(b.scheduledStart ?? '9999'));
}

function MiniRow({ task, notify }: { task: Task; notify: MutationNotifier }) {
  const updateTask = useTaskStore((s) => s.updateTask);
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(task.title);

  async function saveTitle() {
    const trimmed = title.trim();
    if (trimmed && trimmed !== task.title) {
      await updateTask(task.id, { title: trimmed });
      notify();
    }
    setEditing(false);
  }

  return (
    <li className="flex items-center gap-2 rounded-md border border-zinc-700/60 bg-zinc-800/60 px-2 py-1.5">
      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${QUADRANT_META[task.quadrant].dot}`} />
      {editing ? (
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={() => void saveTitle()}
          onKeyDown={(e) => e.key === 'Enter' && void saveTitle()}
          autoFocus
          aria-label={`Edit ${task.title}`}
          className="min-w-0 flex-1 rounded border border-zinc-600 bg-zinc-900 px-1 py-0.5 text-xs text-zinc-100 outline-none"
        />
      ) : (
        <button
          onClick={() => setEditing(true)}
          title="Edit title"
          className="min-w-0 flex-1 truncate text-left text-xs text-zinc-100 hover:text-white"
        >
          {task.title}
          {task.status === 'active' && <span className="ml-1 text-emerald-400">●</span>}
        </button>
      )}
      <span className="shrink-0 text-[10px] text-zinc-500">
        {formatMinutes(task.durationMinutes)}
      </span>
      {task.status === 'pending' && (
        <button
          onClick={() => {
            void useTaskStore
              .getState()
              .completeNow(task.id)
              .then(notify);
          }}
          aria-label={`Mark ${task.title} done`}
          title="Mark done"
          className="shrink-0 rounded border border-zinc-700 px-1.5 text-xs text-zinc-400 hover:bg-zinc-700 hover:text-emerald-400"
        >
          ✓
        </button>
      )}
    </li>
  );
}

export function MiniBoard({ notify = () => {} }: { notify?: MutationNotifier }) {
  const tasks = useTaskStore((s) => s.tasks);
  const addTask = useTaskStore((s) => s.addTask);
  const dayEndsAt = useTaskStore((s) => s.settings.dayEndsAt);
  const [title, setTitle] = useState('');

  const open = todayOpen(tasks);

  async function add() {
    const trimmed = title.trim();
    if (!trimmed) return;
    await addTask({
      title: trimmed,
      durationMinutes: 30,
      quadrant: 'urgent-important',
      doneByLatest: requiresDeadline('urgent-important')
        ? defaultDeadline(undefined, dayEndsAt, new Date())
        : undefined,
    });
    setTitle('');
    notify();
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void add();
        }}
        className="flex gap-1.5"
      >
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Quick add (30m, Do First)…"
          aria-label="Quick add task"
          className="min-w-0 flex-1 rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1 text-xs text-zinc-100 outline-none focus:border-zinc-500"
        />
        <button
          type="submit"
          disabled={!title.trim()}
          className="shrink-0 rounded-md bg-zinc-100 px-2 py-1 text-xs font-medium text-zinc-900 disabled:opacity-40"
        >
          Add
        </button>
      </form>

      {open.length === 0 ? (
        <p className="py-2 text-center text-xs text-zinc-500">Nothing open today.</p>
      ) : (
        <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto">
          {open.map((t) => (
            <MiniRow key={t.id} task={t} notify={notify} />
          ))}
        </ul>
      )}
    </div>
  );
}
