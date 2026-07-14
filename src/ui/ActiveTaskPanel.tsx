import { useConfirmStore } from '../stores/confirmStore';
import { useTaskStore } from '../stores/taskStore';
import { useTimerStore } from '../stores/timerStore';
import { formatCountdown, QUADRANT_META } from './quadrant';

export function ActiveTaskPanel() {
  const tasks = useTaskStore((s) => s.tasks);
  const { phase, activeTaskId, remainingMs, completeActive, stop } = useTimerStore();
  const task = tasks.find((t) => t.id === activeTaskId);

  if (!task || phase === 'idle') {
    return (
      <div className="rounded-xl border border-edge bg-panel p-6 text-center text-sm text-faint">
        No active task — pick one from the list and hit Start.
      </div>
    );
  }

  const meta = QUADRANT_META[task.quadrant];
  const totalMs = (task.durationMinutes + task.extensionsMinutes) * 60_000;
  const progress = totalMs > 0 ? Math.min(1 - remainingMs / totalMs, 1) : 1;

  return (
    <div className="rounded-xl border border-edge bg-panel p-6">
      <div className="flex items-center gap-2">
        <span className={`h-2.5 w-2.5 rounded-full ${meta.dot}`} />
        <span className="text-xs uppercase tracking-wider text-faint">{meta.label}</span>
      </div>
      <p className="mt-1 truncate text-lg font-medium text-body">{task.title}</p>

      <p className="mt-4 text-center font-mono text-6xl font-semibold tabular-nums text-body">
        {formatCountdown(remainingMs)}
      </p>

      <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-raised">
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
          className="rounded-lg border border-edge px-4 py-2 text-sm text-muted transition hover:bg-raised"
        >
          Pause
        </button>
        <button
          onClick={() =>
            useConfirmStore.getState().ask({
              title: 'Reset the timer?',
              body: 'Elapsed time and extensions for this session are cleared. The task itself is kept.',
              moves: [],
              deadlineConflicts: [],
              confirmLabel: 'Reset timer',
              onConfirm: () => useTimerStore.getState().resetActive(),
            })
          }
          title="Back to the full duration — asks first (§5 v5)"
          className="rounded-lg border border-edge px-4 py-2 text-sm text-muted transition hover:bg-raised"
        >
          Reset
        </button>
      </div>
    </div>
  );
}
