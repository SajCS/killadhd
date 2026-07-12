/**
 * The heart of the app (DESIGN.md §7.1): when the timer expires this dialog
 * demands a decision — Done, or more time. It cannot be dismissed: no close
 * button, no backdrop click, no Escape. Extensions push the rest of the day
 * back and the dialog returns on the next expiry.
 */
import { useState } from 'react';
import { useTaskStore } from '../stores/taskStore';
import { useTimerStore } from '../stores/timerStore';
import { formatMinutes } from './quadrant';

export function EnforcementDialog() {
  const { phase, activeTaskId, extend, completeActive } = useTimerStore();
  const tasks = useTaskStore((s) => s.tasks);
  const defaultExtensions = useTaskStore((s) => s.settings.defaultExtensions);
  const [custom, setCustom] = useState('');

  const task = tasks.find((t) => t.id === activeTaskId);
  if (phase !== 'expired' || !task) return null;

  const customMinutes = Number(custom);
  const customValid = Number.isFinite(customMinutes) && customMinutes >= 1;

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-label="Time is up"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80"
    >
      <div className="w-full max-w-md rounded-2xl border border-red-500/50 bg-zinc-900 p-6 shadow-2xl">
        <p className="text-xs font-semibold uppercase tracking-widest text-red-400">Time's up</p>
        <h2 className="mt-1 text-xl font-semibold text-zinc-50">{task.title}</h2>
        <p className="mt-1 text-sm text-zinc-400">
          {formatMinutes(task.elapsedMinutes)} spent
          {task.extensionsMinutes > 0 &&
            ` (including ${formatMinutes(task.extensionsMinutes)} extra)`}
          . Done, or do you need more time?
        </p>

        <button
          onClick={() => void completeActive()}
          className="mt-5 w-full rounded-xl bg-emerald-500 py-3 text-base font-semibold text-emerald-950 transition hover:bg-emerald-400"
        >
          Done ✓
        </button>

        <div className="mt-3 grid grid-cols-3 gap-2">
          {defaultExtensions.map((m) => (
            <button
              key={m}
              onClick={() => void extend(m)}
              className="rounded-xl border border-zinc-700 py-2.5 text-sm font-medium text-zinc-200 transition hover:bg-zinc-800"
            >
              +{m} min
            </button>
          ))}
        </div>

        <form
          className="mt-2 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!customValid) return;
            setCustom('');
            void extend(Math.round(customMinutes));
          }}
        >
          <input
            type="number"
            min={1}
            max={600}
            value={custom}
            onChange={(e) => setCustom(e.target.value)}
            placeholder="Custom minutes"
            className="min-w-0 flex-1 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm outline-none focus:border-zinc-500"
          />
          <button
            type="submit"
            disabled={!customValid}
            className="rounded-xl border border-zinc-700 px-4 py-2 text-sm text-zinc-200 transition hover:bg-zinc-800 disabled:opacity-40"
          >
            Add
          </button>
        </form>

        <p className="mt-4 text-center text-xs text-zinc-600">
          Adding time pushes the rest of your day back.
        </p>
      </div>
    </div>
  );
}
