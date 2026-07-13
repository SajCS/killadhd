/**
 * Confirm-before-move (DESIGN_CALENDAR.md §4.3, §9.2): every conflict-driven
 * reschedule names the affected tasks and their concrete new times, and
 * offers Confirm / Cancel. Cancel aborts the whole action. Cascades are
 * summarised ("3 tasks will shift; last ends 4:40pm") above the list.
 */
import { format, isSameDay, parseISO } from 'date-fns';
import { useConfirmStore } from '../stores/confirmStore';
import { formatMinutes } from './quadrant';

function fmtTime(iso: string, relativeTo: Date): string {
  const d = parseISO(iso);
  return isSameDay(d, relativeTo) ? format(d, 'h:mmaaa') : format(d, 'EEE h:mmaaa');
}

export function ConfirmMoveDialog() {
  const request = useConfirmStore((s) => s.request);
  const resolve = useConfirmStore((s) => s.resolve);
  const resolveOverlap = useConfirmStore((s) => s.resolveOverlap);
  if (!request) return null;

  const now = new Date();
  const { moves, deadlineConflicts } = request;
  const lastEnd = moves.length > 0 ? moves[moves.length - 1].toEnd : null;

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-label={request.title}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70"
    >
      <div className="w-full max-w-md rounded-2xl border border-edge bg-panel p-6 shadow-2xl">
        <p className="text-xs font-semibold uppercase tracking-widest text-faint">
          Confirm schedule change
        </p>
        <h2 className="mt-1 text-lg font-semibold text-body">{request.title}</h2>
        {request.body && <p className="mt-1 text-sm text-muted">{request.body}</p>}

        {moves.length > 1 && lastEnd && (
          <p className="mt-2 text-sm text-muted">
            {moves.length} tasks will shift; the last now ends {fmtTime(lastEnd, now)}.
          </p>
        )}

        {moves.length > 0 && (
          <ul className="mt-3 space-y-1.5">
            {moves.map((m) => (
              <li
                key={m.taskId}
                className="flex items-center gap-2 rounded-lg border border-edge bg-field px-3 py-2 text-sm"
              >
                <span className="min-w-0 flex-1 truncate text-body">{m.title}</span>
                <span className="shrink-0 text-muted">
                  {fmtTime(m.fromStart, now)} → moves to {fmtTime(m.toStart, now)}
                </span>
              </li>
            ))}
          </ul>
        )}

        {deadlineConflicts.length > 0 && (
          <div className="mt-3 rounded-lg border border-amber-500/50 bg-amber-500/10 px-3 py-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-amber-500">
              Deadline warning
            </p>
            <ul className="mt-1 space-y-0.5 text-sm text-amber-600 dark:text-amber-400">
              {deadlineConflicts.map((c) => (
                <li key={c.taskId}>
                  “{c.title}” would finish {formatMinutes(c.overrunMinutes)} past its deadline.
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="mt-5 flex gap-2">
          <button
            onClick={() => void resolve(false)}
            className="flex-1 rounded-xl border border-edge py-2.5 text-sm font-medium text-muted transition hover:bg-raised"
          >
            Cancel
          </button>
          {request.onOverlap && (
            <button
              onClick={() => void resolveOverlap()}
              title="Keep both tasks at the same time — nothing gets pushed (§5)"
              className="flex-1 rounded-xl border border-edge py-2.5 text-sm font-medium text-body transition hover:bg-raised"
            >
              Overlap
            </button>
          )}
          <button
            onClick={() => void resolve(true)}
            autoFocus
            className="flex-1 rounded-xl bg-primary py-2.5 text-sm font-medium text-primary-contrast transition hover:opacity-90"
          >
            {request.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
