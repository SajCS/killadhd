/**
 * The expanded widget's "mini main view" (DESIGN_V3 §2.3): add tasks, mark
 * them done, and edit titles — the same taskStore the main view uses, in a
 * compact rendering. Shared by BOTH widget platforms; only the window
 * plumbing around it differs (web portal vs native webview).
 *
 * Starting from the widget (DESIGN_V4 §3.3) is platform-injected via
 * `onStart`: the web widget starts in-context (same JS world as the main
 * tab); the NATIVE widget delegates to the main window over an event so
 * the enforcement timer only ever runs there.
 */
import { useRef, useState } from 'react';
import { format, isSameDay, parseISO } from 'date-fns';
import { defaultDeadline } from '../logic/deadline';
import { byPlanOrder } from '../logic/scheduler';
import { useTaskStore } from '../stores/taskStore';
import type { Quadrant, Task } from '../types';
import { DurationInput } from '../ui/DurationInput';
import { formatMinutes, QUADRANT_META, QUADRANTS } from '../ui/quadrant';
import { useConfirmStore } from '../stores/confirmStore';
import { requestPlaceAt, requestResize, requestUnschedule } from '../ui/scheduleActions';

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
    // Scheduled first by time; unscheduled tie-break by plan order so a
    // sortOrder renumber (drag-reorder) is actually reflected on screen.
    .sort(
      (a, b) =>
        (a.scheduledStart ?? '9999').localeCompare(b.scheduledStart ?? '9999') ||
        byPlanOrder(a, b),
    );
}

/**
 * One task row. Expands into a compact editor (DESIGN_V4 §3.1) covering
 * title, duration, and start — the same store actions and scheduling rules
 * as the main view (resize/placement cascades, confirm dialogs included).
 */
interface DragHandlers {
  onDragStart(taskId: string): void;
  onDropOn(taskId: string): void;
}

function MiniRow({
  task,
  notify,
  drag,
  onStart,
}: {
  task: Task;
  notify: MutationNotifier;
  drag: DragHandlers;
  onStart?: (taskId: string) => void;
}) {
  const updateTask = useTaskStore((s) => s.updateTask);
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(task.title);
  const [quadrant, setQuadrant] = useState<Quadrant>(task.quadrant);
  const [duration, setDuration] = useState(task.durationMinutes);
  const [start, setStart] = useState(
    task.scheduledStart ? format(parseISO(task.scheduledStart), "yyyy-MM-dd'T'HH:mm") : '',
  );

  function openEditor() {
    setTitle(task.title);
    setQuadrant(task.quadrant);
    setDuration(task.durationMinutes);
    setStart(
      task.scheduledStart ? format(parseISO(task.scheduledStart), "yyyy-MM-dd'T'HH:mm") : '',
    );
    setEditing(true);
  }

  async function save() {
    const trimmed = title.trim();
    if (trimmed && trimmed !== task.title) {
      await updateTask(task.id, { title: trimmed });
    }
    if (quadrant !== task.quadrant) {
      // Same rule as the main edit card (§9 v5): a manual priority choice
      // becomes the new baseline and re-runs escalation checks.
      await updateTask(task.id, {
        quadrant,
        originalQuadrant: quadrant,
        escalated: false,
      });
      await useTaskStore.getState().runEscalation();
    }

    // Duration/timing changes flow through the same scheduling rules as the
    // main view (§3.1): resize cascade when scheduled, plain update when not.
    const newDuration = Math.max(Math.round(duration), 1);
    const oldStart = task.scheduledStart
      ? format(parseISO(task.scheduledStart), "yyyy-MM-dd'T'HH:mm")
      : '';
    if (!task.scheduledStart || !start) {
      if (newDuration !== task.durationMinutes) {
        await updateTask(task.id, { durationMinutes: newDuration });
      }
    } else if (start === oldStart && newDuration !== task.durationMinutes) {
      requestResize(task.id, newDuration);
    }
    if (start !== oldStart) {
      if (newDuration !== task.durationMinutes) {
        await updateTask(task.id, { durationMinutes: newDuration });
      }
      if (start) requestPlaceAt(task.id, new Date(start).toISOString());
      else requestUnschedule(task.id);
    }

    notify();
    setEditing(false);
  }

  if (editing) {
    return (
      <li className="space-y-1.5 rounded-md border border-zinc-600 bg-zinc-800/80 px-2 py-2">
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          aria-label={`Edit ${task.title}`}
          className="w-full rounded border border-zinc-600 bg-zinc-900 px-1.5 py-0.5 text-xs text-zinc-100 outline-none"
        />
        <div className="flex flex-wrap gap-1" role="group" aria-label={`Priority of ${task.title}`}>
          {QUADRANTS.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => setQuadrant(q)}
              title={QUADRANT_META[q].help}
              className={`rounded-full border px-1.5 py-0.5 text-[10px] transition ${QUADRANT_META[q].badge} ${
                quadrant === q ? 'ring-1 ring-zinc-300' : 'opacity-60 hover:opacity-100'
              }`}
            >
              {QUADRANT_META[q].label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1.5 text-[10px] text-zinc-500">
          <DurationInput value={duration} onChange={setDuration} />
        </div>
        <div className="flex items-center gap-1.5 text-[10px] text-zinc-500">
          start
          <input
            type="datetime-local"
            aria-label={`Start of ${task.title}`}
            value={start}
            onChange={(e) => setStart(e.target.value)}
            className="rounded border border-zinc-600 bg-zinc-900 px-1 py-0.5 text-[11px] text-zinc-100 outline-none [color-scheme:dark]"
          />
          {start && (
            <button onClick={() => setStart('')} className="underline decoration-dotted hover:text-zinc-200">
              clear
            </button>
          )}
        </div>
        <div className="flex gap-1.5">
          <button
            onClick={() => setEditing(false)}
            className="flex-1 rounded border border-zinc-700 py-1 text-[11px] text-zinc-400 hover:bg-zinc-700"
          >
            Cancel
          </button>
          <button
            onClick={() => void save()}
            className="flex-1 rounded bg-zinc-100 py-1 text-[11px] font-medium text-zinc-900"
          >
            Save
          </button>
        </div>
      </li>
    );
  }

  return (
    <li
      draggable
      onDragStart={(e) => {
        // WebKit (the native widget's engine) won't start an HTML5 drag
        // unless dragstart sets data — the id itself travels via the ref.
        if (e.dataTransfer) {
          e.dataTransfer.setData('text/plain', task.id);
          e.dataTransfer.effectAllowed = 'move';
        }
        drag.onDragStart(task.id);
      }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        drag.onDropOn(task.id);
      }}
      data-testid={`mini-row-${task.id}`}
      title="Drag to reorder"
      className="flex cursor-grab items-center gap-2 rounded-md border border-zinc-700/60 bg-zinc-800/60 px-2 py-1.5 active:cursor-grabbing"
    >
      <span aria-hidden className="shrink-0 text-[9px] leading-none text-zinc-600">⋮⋮</span>
      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${QUADRANT_META[task.quadrant].dot}`} />
      <button
        onClick={openEditor}
        title="Edit title, duration, and start"
        aria-label={`Edit ${task.title}`}
        className="min-w-0 flex-1 truncate text-left text-xs text-zinc-100 hover:text-white"
      >
        {task.title}
        {task.status === 'active' && <span className="ml-1 text-emerald-400">●</span>}
      </button>
      <span className="shrink-0 text-[10px] text-zinc-500">
        {formatMinutes(task.durationMinutes)}
        {task.scheduledStart && ` · ${format(parseISO(task.scheduledStart), 'HH:mm')}`}
      </span>
      {task.status === 'pending' && onStart && (
        <button
          onClick={() => onStart(task.id)}
          aria-label={`Start ${task.title}`}
          title="Start now — begins the timer (conflicts are confirmed first)"
          className="shrink-0 rounded border border-zinc-700 px-1.5 text-xs text-zinc-400 hover:bg-zinc-700 hover:text-zinc-100"
        >
          ▶
        </button>
      )}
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
      <button
        onClick={() =>
          useConfirmStore.getState().ask({
            title: `Delete “${task.title}”?`,
            body: 'This removes the task everywhere. It cannot be undone.',
            moves: [],
            deadlineConflicts: [],
            confirmLabel: 'Delete',
            async onConfirm() {
              await useTaskStore.getState().removeTask(task.id);
              notify();
            },
          })
        }
        aria-label={`Delete ${task.title}`}
        title="Delete task (asks first)"
        className="shrink-0 rounded border border-zinc-700 px-1.5 text-xs text-zinc-500 hover:bg-zinc-700 hover:text-red-400"
      >
        🗑
      </button>
    </li>
  );
}

export function MiniBoard({
  notify = () => {},
  onStart,
}: {
  notify?: MutationNotifier;
  onStart?: (taskId: string) => void;
}) {
  const tasks = useTaskStore((s) => s.tasks);
  const addTask = useTaskStore((s) => s.addTask);
  const dayEndsAt = useTaskStore((s) => s.settings.dayEndsAt);
  const [title, setTitle] = useState('');
  const draggedId = useRef<string | null>(null);

  const open = todayOpen(tasks);

  // Drag-to-reorder (DESIGN_V4 §3.2) — no new scheduling logic:
  //  - dropping on a SCHEDULED task takes its start slot via the existing
  //    placement cascade (deadlines, push-back, busy blocks, and the
  //    Push / Overlap / Cancel dialog all apply);
  //  - dropping on a backlog task just reorders the plan (sortOrder).
  const drag: DragHandlers = {
    onDragStart(taskId) {
      draggedId.current = taskId;
    },
    onDropOn(targetId) {
      const sourceId = draggedId.current;
      draggedId.current = null;
      if (!sourceId || sourceId === targetId) return;
      const all = useTaskStore.getState().tasks;
      const target = all.find((t) => t.id === targetId);
      if (!target) return;

      if (target.scheduledStart) {
        requestPlaceAt(sourceId, target.scheduledStart);
      } else {
        // Renumber the visible list with the source moved before the target.
        const order = todayOpen(all).filter((t) => t.id !== sourceId);
        const at = order.findIndex((t) => t.id === targetId);
        const source = all.find((t) => t.id === sourceId);
        if (!source || at < 0) return;
        order.splice(at, 0, source);
        const renumbered = all.map((t) => {
          const index = order.findIndex((o) => o.id === t.id);
          return index >= 0 && t.sortOrder !== index + 1 ? { ...t, sortOrder: index + 1 } : t;
        });
        void useTaskStore.getState().applyTasks(renumbered);
      }
      notify();
    },
  };

  async function add() {
    const trimmed = title.trim();
    if (!trimmed) return;
    await addTask({
      title: trimmed,
      durationMinutes: 30,
      quadrant: 'urgent-important',
      // Quick-add always defaults the deadline → it's day-derived (§4 v5).
      doneByLatest: defaultDeadline(undefined, dayEndsAt, new Date()),
      deadlineDerived: true,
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
            <MiniRow key={t.id} task={t} notify={notify} drag={drag} onStart={onStart} />
          ))}
        </ul>
      )}
    </div>
  );
}
