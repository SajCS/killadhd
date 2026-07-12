import { useTaskStore } from '../stores/taskStore';
import { useTimerStore } from '../stores/timerStore';
import { formatCountdown, QUADRANT_META } from './quadrant';

export function ActiveTaskPanel() {
  const tasks = useTaskStore((s) => s.tasks);
  const { phase, activeTaskId, remainingMs, completeActive, stop } = useTimerStore();
  const task = tasks.find((t) => t.id === activeTaskId);

  if (!task || phase === 'idle') {
    return (
      <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-6 text-center text-sm text-zinc-500">
        No active task — pick one from the list and hit Start.
      </div>
    );
  }

  const meta = QUADRANT_META[task.quadrant];
  const totalMs = (task.durationMinutes + task.extensionsMinutes) * 60_000;
  const progress = totalMs > 0 ? Math.min(1 - remainingMs / totalMs, 1) : 1;

  return (
    <div className="rounded-xl border border-zinc-700 bg-zinc-900 p-6">
      <div className="flex items-center gap-2">
        <span className={`h-2.5 w-2.5 rounded-full ${meta.dot}`} />
        <span className="text-xs uppercase tracking-wider text-zinc-500">{meta.label}</span>
      </div>
      <p className="mt-1 truncate text-lg font-medium text-zinc-100">{task.title}</p>

      <p className="mt-4 text-center font-mono text-6xl font-semibold tabular-nums text-zinc-50">
        {formatCountdown(remainingMs)}
      </p>

      <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-zinc-800">
        <div
          className={`h-full ${meta.dot} transition-[width] duration-1000 ease-linear`}
          style={{ width: `${progress * 100}%` }}
        />
      </div>

      <div className="mt-5 flex justify-center gap-2">
        <button
          onClick={() => void completeActive()}
          className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-medium text-emerald-950 transition hover:bg-emerald-400"
        >
          Done
        </button>
        <button
          onClick={() => void stop()}
          className="rounded-lg border border-zinc-700 px-4 py-2 text-sm text-zinc-300 transition hover:bg-zinc-800"
        >
          Pause
        </button>
      </div>
    </div>
  );
}
