/**
 * Undo for reschedules (DESIGN_CALENDAR.md §9.8): a wrong drag can shuffle a
 * whole day, so the last placement is always one click from being restored.
 */
import { useTaskStore } from '../stores/taskStore';

export function UndoBar() {
  const undoSnapshot = useTaskStore((s) => s.undoSnapshot);
  const undoLastReschedule = useTaskStore((s) => s.undoLastReschedule);
  if (!undoSnapshot) return null;

  return (
    <div className="flex items-center justify-between rounded-lg border border-edge bg-panel px-3 py-2 text-sm">
      <span className="text-muted">Schedule changed.</span>
      <button
        onClick={() => void undoLastReschedule()}
        className="rounded-md border border-edge px-2.5 py-1 text-xs font-medium text-body transition hover:bg-raised"
      >
        Undo last change
      </button>
    </div>
  );
}
