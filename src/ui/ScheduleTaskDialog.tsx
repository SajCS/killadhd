/**
 * Schedule action (DESIGN_V3 §3): a small dialog to place an existing task —
 * set the start, and the end via duration or by typing an end time. Placing
 * goes through the normal rules (cascade + confirm-before-move).
 */
import { useState } from 'react';
import { create } from 'zustand';
import { addMinutes, differenceInMinutes, format } from 'date-fns';
import { snapToNextSlot } from '../logic/time';
import { useTaskStore } from '../stores/taskStore';
import { DurationInput } from './DurationInput';
import { requestPlaceAt } from './scheduleActions';

interface ScheduleDialogState {
  taskId: string | null;
  open(taskId: string): void;
  close(): void;
}

export const useScheduleDialog = create<ScheduleDialogState>((set) => ({
  taskId: null,
  open: (taskId) => set({ taskId }),
  close: () => set({ taskId: null }),
}));

export function ScheduleTaskDialog() {
  const taskId = useScheduleDialog((s) => s.taskId);
  const task = useTaskStore((s) => s.tasks.find((t) => t.id === taskId));
  if (!task) return null;
  return <ScheduleForm key={task.id} taskId={task.id} />;
}

function ScheduleForm({ taskId }: { taskId: string }) {
  const close = useScheduleDialog((s) => s.close);
  const task = useTaskStore((s) => s.tasks.find((t) => t.id === taskId))!;
  const updateTask = useTaskStore((s) => s.updateTask);

  const [start, setStart] = useState(() =>
    format(
      task.scheduledStart ? new Date(task.scheduledStart) : snapToNextSlot(new Date()),
      "yyyy-MM-dd'T'HH:mm",
    ),
  );
  const [duration, setDuration] = useState(task.durationMinutes);

  const startDate = start ? new Date(start) : null;
  const end = startDate ? addMinutes(startDate, duration) : null;

  async function save() {
    if (!startDate) return;
    if (duration !== task.durationMinutes) {
      await updateTask(task.id, { durationMinutes: duration });
    }
    close();
    requestPlaceAt(task.id, startDate.toISOString());
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Schedule: ${task.title}`}
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/70"
      onClick={close}
    >
      <form
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
        className="w-full max-w-md space-y-3 rounded-2xl border border-edge bg-panel p-6 shadow-2xl"
      >
        <h2 className="text-lg font-semibold text-body">Schedule “{task.title}”</h2>

        <label className="flex items-center gap-3 text-xs text-faint">
          <span className="w-16 shrink-0">starts</span>
          <input
            type="datetime-local"
            aria-label="Start time"
            value={start}
            onChange={(e) => setStart(e.target.value)}
            autoFocus
            className="rounded-lg border border-edge bg-field px-2 py-1.5 text-sm text-body outline-none focus:border-edge-strong"
          />
        </label>

        <div className="flex items-center gap-3">
          <span className="w-16 shrink-0 text-xs text-faint">duration</span>
          <DurationInput value={duration} onChange={setDuration} />
        </div>

        <label className="flex items-center gap-3 text-xs text-faint">
          <span className="w-16 shrink-0">ends</span>
          <input
            type="datetime-local"
            aria-label="End time"
            value={end ? format(end, "yyyy-MM-dd'T'HH:mm") : ''}
            onChange={(e) => {
              if (!e.target.value || !startDate) return;
              const minutes = differenceInMinutes(new Date(e.target.value), startDate);
              if (minutes > 0) setDuration(minutes); // exact — §4
            }}
            className="rounded-lg border border-edge bg-field px-2 py-1.5 text-sm text-body outline-none focus:border-edge-strong"
          />
          <span>= start + duration</span>
        </label>

        <div className="flex gap-2 pt-1">
          <button
            type="button"
            onClick={close}
            className="flex-1 rounded-xl border border-edge py-2 text-sm text-muted transition hover:bg-raised"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!startDate}
            className="flex-1 rounded-xl bg-primary py-2 text-sm font-medium text-primary-contrast transition hover:opacity-90 disabled:opacity-40"
          >
            Place on calendar
          </button>
        </div>
      </form>
    </div>
  );
}
