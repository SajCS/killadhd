/**
 * Session-scoped undo (DESIGN_V2 §5): every schedule change since the
 * calendar was opened can be undone, one step at a time, back to that
 * checkpoint. A wrong drag can shuffle a whole day — this walks it back.
 */
import { useTaskStore } from '../stores/taskStore';

export function UndoBar() {
  const undoDepth = useTaskStore((s) => s.undoStack.length);
  const undoLastReschedule = useTaskStore((s) => s.undoLastReschedule);
  if (undoDepth === 0) return null;

  return (
    <div className="flex items-center justify-between rounded-lg border border-edge bg-panel px-3 py-2 text-sm">
      <span className="text-muted">
        {undoDepth === 1 ? 'Schedule changed.' : `${undoDepth} schedule changes this session.`}
      </span>
      <button
        onClick={() => void undoLastReschedule()}
        className="rounded-md border border-edge px-2.5 py-1 text-xs font-medium text-body transition hover:bg-raised"
      >
        Undo last change
      </button>
    </div>
  );
}
