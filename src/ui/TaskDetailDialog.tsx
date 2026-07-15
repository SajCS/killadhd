/**
 * Task detail / edit card (DESIGN_V2 §3): the one component behind clicking
 * a task in the list OR the calendar. Read view shows every field plus any
 * escalation note; the top-right pencil switches to edit mode. Edits flow
 * through the same store/scheduling rules as everything else (duration →
 * resize cascade, start → placement cascade, both with confirm-before-move),
 * so the list and calendar stay in sync automatically.
 */
import { useEffect, useState } from 'react';
import { format, parseISO } from 'date-fns';
import { defaultDeadline, requiresDeadline } from '../logic/deadline';
import { useDetailStore } from '../stores/detailStore';
import { useTaskStore } from '../stores/taskStore';
import type { Quadrant, Task } from '../types';
import { DurationInput } from './DurationInput';
import { formatMinutes, QUADRANT_META, QUADRANTS } from './quadrant';
import { requestPlaceAt, requestResize, requestStartNow, requestUnschedule } from './scheduleActions';
import { useScheduleDialog } from './ScheduleTaskDialog';

const fmt = (iso: string) => format(parseISO(iso), 'EEE d MMM, HH:mm');
/** ISO → value for <input type="datetime-local"> (local, minute precision). */
const toLocalInput = (iso?: string) => (iso ? format(parseISO(iso), "yyyy-MM-dd'T'HH:mm") : '');

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline gap-3 py-1.5">
      <span className="w-24 shrink-0 text-xs uppercase tracking-wider text-faint">{label}</span>
      <span className="min-w-0 flex-1 text-sm text-body">{children}</span>
    </div>
  );
}

function DetailView({ task }: { task: Task }) {
  const meta = QUADRANT_META[task.quadrant];
  return (
    <div className="mt-3 divide-y divide-edge/60">
      <Row label="Priority">
        <span className={`rounded-full border px-2 py-0.5 text-xs ${meta.badge}`}>{meta.label}</span>
        {task.escalated && (
          <span className="ml-2 text-xs text-red-600 dark:text-red-400">
            escalated from “{QUADRANT_META[task.originalQuadrant].label}” — deadline approaching
          </span>
        )}
      </Row>
      <Row label="Duration">
        {formatMinutes(task.durationMinutes)}
        {task.extensionsMinutes > 0 && ` (+${formatMinutes(task.extensionsMinutes)} extra)`}
        {task.elapsedMinutes > 0 && (
          <span className="text-muted"> · {formatMinutes(task.elapsedMinutes)} spent</span>
        )}
      </Row>
      <Row label="Start">
        {task.scheduledStart ? fmt(task.scheduledStart) : <span className="text-faint">unscheduled (backlog)</span>}
      </Row>
      <Row label="End">
        {task.scheduledEnd ? (
          <>
            {fmt(task.scheduledEnd)} <span className="text-faint">(start + duration)</span>
          </>
        ) : (
          <span className="text-faint">—</span>
        )}
      </Row>
      <Row label="Deadline">
        {task.doneByLatest ? fmt(task.doneByLatest) : <span className="text-faint">none</span>}
      </Row>
      <Row label="Status">{task.status}</Row>
      {task.notes && <Row label="Notes">{task.notes}</Row>}
    </div>
  );
}

function EditView({ task, done }: { task: Task; done(): void }) {
  const updateTask = useTaskStore((s) => s.updateTask);
  const [title, setTitle] = useState(task.title);
  const [notes, setNotes] = useState(task.notes ?? '');
  const [duration, setDuration] = useState(task.durationMinutes);
  const [quadrant, setQuadrant] = useState<Quadrant>(task.quadrant);
  const [start, setStart] = useState(toLocalInput(task.scheduledStart));
  const [deadline, setDeadline] = useState(toLocalInput(task.doneByLatest));

  async function save() {
    // §7.1: non-Whenever tasks keep a deadline; a cleared one re-defaults
    // to the end of the task's day.
    const deadlineChanged = deadline !== toLocalInput(task.doneByLatest);
    const doneByLatest = deadline
      ? new Date(deadline).toISOString()
      : requiresDeadline(quadrant)
        ? defaultDeadline(
            start ? new Date(start).toISOString() : undefined,
            useTaskStore.getState().settings.dayEndsAt,
            new Date(),
          )
        : undefined;
    // Deadline origin (§4 v5): typing an explicit value makes it user-set;
    // clearing it re-defaults (derived); leaving it untouched keeps the
    // task's existing origin so a mere edit doesn't reclassify it.
    const deadlineDerived = deadline
      ? deadlineChanged
        ? false
        : task.deadlineDerived
      : requiresDeadline(quadrant);
    const patch: Partial<Task> = {
      title: title.trim() || task.title,
      notes: notes.trim() || undefined,
      doneByLatest,
      deadlineDerived,
    };
    if (quadrant !== task.quadrant) {
      // A manual priority choice becomes the new baseline (clears escalation).
      patch.quadrant = quadrant;
      patch.originalQuadrant = quadrant;
      patch.escalated = false;
    }
    const newDuration = Math.max(Math.round(duration), 1); // exact as entered (§4)
    if (!task.scheduledStart || !start) patch.durationMinutes = newDuration;
    await updateTask(task.id, patch);

    // Scheduling changes go through the rules (§3): duration → resize
    // cascade; start → placement cascade; cleared start → backlog.
    if (task.scheduledStart && start && newDuration !== task.durationMinutes) {
      requestResize(task.id, newDuration);
    }
    const oldStart = toLocalInput(task.scheduledStart);
    if (start !== oldStart) {
      if (start) requestPlaceAt(task.id, new Date(start).toISOString());
      else requestUnschedule(task.id);
    }
    done();
  }

  const fieldClass =
    'w-full rounded-lg border border-edge bg-field px-3 py-2 text-sm text-body outline-none focus:border-edge-strong';

  return (
    <div className="mt-3 space-y-3">
      <input value={title} onChange={(e) => setTitle(e.target.value)} aria-label="Title" className={fieldClass} />
      <div className="flex flex-wrap gap-1.5">
        {QUADRANTS.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => setQuadrant(q)}
            title={QUADRANT_META[q].help}
            className={`rounded-full border px-2.5 py-1 text-xs transition ${QUADRANT_META[q].badge} ${
              quadrant === q ? 'ring-2 ring-edge-strong' : 'opacity-60 hover:opacity-100'
            }`}
          >
            {QUADRANT_META[q].label}
          </button>
        ))}
      </div>
      <div className="flex items-center gap-3">
        <span className="w-20 shrink-0 text-xs text-faint">duration</span>
        <DurationInput value={duration} onChange={setDuration} />
      </div>
      <label className="flex items-center gap-3 text-xs text-faint">
        <span className="w-20 shrink-0">start</span>
        <input
          type="datetime-local"
          value={start}
          onChange={(e) => setStart(e.target.value)}
          className="rounded-lg border border-edge bg-field px-2 py-1.5 text-sm text-body outline-none focus:border-edge-strong"
        />
        {start && (
          <button type="button" onClick={() => setStart('')} className="underline decoration-dotted hover:text-body">
            clear (→ backlog)
          </button>
        )}
      </label>
      <label className="flex items-center gap-3 text-xs text-faint">
        <span className="w-20 shrink-0">deadline</span>
        <input
          type="datetime-local"
          value={deadline}
          onChange={(e) => setDeadline(e.target.value)}
          className="rounded-lg border border-edge bg-field px-2 py-1.5 text-sm text-body outline-none focus:border-edge-strong"
        />
      </label>
      <textarea
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        placeholder="Notes"
        aria-label="Notes"
        rows={2}
        className={fieldClass}
      />
      <div className="flex gap-2">
        <button
          onClick={done}
          className="flex-1 rounded-xl border border-edge py-2 text-sm text-muted transition hover:bg-raised"
        >
          Cancel
        </button>
        <button
          onClick={() => void save()}
          className="flex-1 rounded-xl bg-primary py-2 text-sm font-medium text-primary-contrast transition hover:opacity-90"
        >
          Save
        </button>
      </div>
    </div>
  );
}

export function TaskDetailDialog() {
  const taskId = useDetailStore((s) => s.taskId);
  const editing = useDetailStore((s) => s.editing);
  const setEditing = useDetailStore((s) => s.setEditing);
  const close = useDetailStore((s) => s.close);
  const task = useTaskStore((s) => s.tasks.find((t) => t.id === taskId));
  const removeTask = useTaskStore((s) => s.removeTask);

  // Close on Escape.
  useEffect(() => {
    if (!taskId) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [taskId, close]);

  // Opening the card acknowledges the "what changed" indicator (§7.4): the
  // explanation below stays visible; the badge clears.
  const updateTask = useTaskStore((s) => s.updateTask);
  useEffect(() => {
    if (task?.hasUnseenUpdate) void updateTask(task.id, { hasUnseenUpdate: false });
  }, [task?.id, task?.hasUnseenUpdate, updateTask]);

  if (!task) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Task: ${task.title}`}
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/70"
      onClick={close}
    >
      <div
        className="max-h-[85vh] w-full max-w-md overflow-y-auto rounded-2xl border border-edge bg-panel p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-2">
          <h2 className="min-w-0 flex-1 text-lg font-semibold text-body">{task.title}</h2>
          {!editing && task.status !== 'completed' && (
            <button
              onClick={() => setEditing(true)}
              aria-label="Edit task"
              title="Edit this task"
              className="shrink-0 rounded-md border border-edge px-2 py-1 text-sm transition hover:bg-raised"
            >
              ✏️
            </button>
          )}
          <button
            onClick={close}
            aria-label="Close"
            className="shrink-0 rounded-md px-2 py-1 text-sm text-faint transition hover:text-body"
          >
            ✕
          </button>
        </div>

        {task.lastUpdateReason && !editing && (
          <p className="mt-2 rounded-lg border border-blue-500/40 bg-blue-500/10 px-3 py-2 text-xs text-blue-700 dark:text-blue-300">
            {task.lastUpdateReason}
          </p>
        )}

        {editing ? (
          <EditView key={task.id} task={task} done={() => setEditing(false)} />
        ) : (
          <>
            <DetailView task={task} />
            <div className="mt-4 flex flex-wrap gap-2">
              {task.status === 'pending' && (
                <button
                  onClick={() => {
                    close();
                    requestStartNow(task.id);
                  }}
                  className="rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-contrast transition hover:opacity-90"
                >
                  Start now
                </button>
              )}
              {task.status !== 'completed' && task.status !== 'active' && (
                <button
                  onClick={() => {
                    close();
                    useScheduleDialog.getState().open(task.id);
                  }}
                  className="rounded-lg border border-edge px-3 py-1.5 text-xs text-muted transition hover:bg-raised"
                  title="Pick a start time; end via duration or typed end"
                >
                  Schedule…
                </button>
              )}
              {task.status !== 'completed' && task.status !== 'active' && (
                <button
                  onClick={() => {
                    close();
                    void useTaskStore.getState().completeNow(task.id);
                  }}
                  className="rounded-lg border border-edge px-3 py-1.5 text-xs text-muted transition hover:bg-raised"
                  title="Already did it? Record the completion — no timer needed"
                >
                  Mark done ✓
                </button>
              )}
              {task.status === 'pending' && task.scheduledStart && (
                <button
                  onClick={() => requestUnschedule(task.id)}
                  className="rounded-lg border border-edge px-3 py-1.5 text-xs text-muted transition hover:bg-raised"
                >
                  Send to backlog
                </button>
              )}
              <button
                onClick={() => {
                  close();
                  void removeTask(task.id);
                }}
                disabled={task.status === 'active'}
                className="ml-auto rounded-lg px-3 py-1.5 text-xs text-faint transition hover:text-red-600 disabled:opacity-30 dark:hover:text-red-400"
              >
                Delete
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
