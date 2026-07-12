/**
 * Deadline conflict surfacing (DESIGN.md §7.3): whenever the schedule puts a
 * task past its doneByLatest — after a push-back, an extension, or a manual
 * edit — this dialog names the tasks that can no longer make it and asks the
 * user to decide. Unlike the EnforcementDialog it can be acknowledged, but it
 * returns whenever the set of conflicts changes.
 */
import { useMemo, useState } from 'react';
import { useTaskStore } from '../stores/taskStore';
import { findDeadlineConflicts } from '../logic/scheduler';
import { formatMinutes } from './quadrant';

export function DeadlineConflictDialog() {
  const tasks = useTaskStore((s) => s.tasks);
  const deferTask = useTaskStore((s) => s.deferTask);
  const [acknowledged, setAcknowledged] = useState('');

  const conflicts = useMemo(() => findDeadlineConflicts(tasks), [tasks]);
  const signature = conflicts.map((c) => c.taskId).join('|');

  if (conflicts.length === 0 || signature === acknowledged) return null;

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-label="Deadline conflict"
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/70"
    >
      <div className="w-full max-w-md rounded-2xl border border-amber-500/50 bg-panel p-6 shadow-2xl">
        <p className="text-xs font-semibold uppercase tracking-widest text-amber-600 dark:text-amber-400">
          Deadline conflict
        </p>
        <h2 className="mt-1 text-lg font-semibold text-body">
          {conflicts.length === 1
            ? 'A task can no longer meet its deadline'
            : `${conflicts.length} tasks can no longer meet their deadlines`}
        </h2>

        <ul className="mt-3 space-y-2">
          {conflicts.map((c) => (
            <li
              key={c.taskId}
              className="flex items-center gap-3 rounded-lg border border-edge bg-field px-3 py-2"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm text-body">{c.title}</p>
                <p className="text-xs text-amber-700 dark:text-amber-600 dark:text-amber-400/90">
                  finishes {formatMinutes(c.overrunMinutes)} past its deadline
                </p>
              </div>
              <button
                onClick={() => void deferTask(c.taskId)}
                className="shrink-0 rounded-md border border-edge px-2.5 py-1 text-xs text-muted transition hover:bg-raised"
              >
                Defer to tomorrow
              </button>
            </li>
          ))}
        </ul>

        <p className="mt-3 text-xs text-faint">
          Reschedule, shorten, or reprioritise these tasks — or defer them and own the slip.
        </p>

        <button
          onClick={() => setAcknowledged(signature)}
          className="mt-4 w-full rounded-xl border border-edge py-2.5 text-sm font-medium text-body transition hover:bg-raised"
        >
          I'll deal with it
        </button>
      </div>
    </div>
  );
}
