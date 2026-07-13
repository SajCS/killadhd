import { format, isSameDay, parseISO } from 'date-fns';
import { useTaskStore } from '../stores/taskStore';
import { useTimerStore } from '../stores/timerStore';
import { byPlanOrder } from '../logic/scheduler';
import type { Task } from '../types';
import { useDetailStore } from '../stores/detailStore';
import { formatMinutes, QUADRANT_META } from './quadrant';
import { requestStartNow } from './scheduleActions';
import { useScheduleDialog } from './ScheduleTaskDialog';

function scheduleLabel(task: Task): string | null {
  if (!task.scheduledStart || !task.scheduledEnd) return null;
  const start = parseISO(task.scheduledStart);
  const day = isSameDay(start, new Date()) ? '' : `${format(start, 'EEE')} `;
  return `${day}${format(start, 'HH:mm')}–${format(parseISO(task.scheduledEnd), 'HH:mm')}`;
}

function isToday(task: Task): boolean {
  if (task.status === 'active') return true;
  if (!task.scheduledStart) return task.status === 'pending';
  return isSameDay(parseISO(task.scheduledStart), new Date());
}

function TaskItem({ task }: { task: Task }) {
  const removeTask = useTaskStore((s) => s.removeTask);
  const deferTask = useTaskStore((s) => s.deferTask);
  const completeNow = useTaskStore((s) => s.completeNow);
  const phase = useTimerStore((s) => s.phase);
  const meta = QUADRANT_META[task.quadrant];
  const isActive = task.status === 'active';
  const schedule = scheduleLabel(task);

  return (
    <li
      className={`flex items-center gap-3 rounded-lg border px-3 py-2.5 ${
        isActive ? 'border-edge-strong bg-raised' : 'border-edge bg-panel'
      }`}
    >
      <span
        className={`h-2.5 w-2.5 shrink-0 rounded-full ${meta.dot}`}
        title={`${meta.label} — ${meta.help}`}
      />
      <div
        role="button"
        tabIndex={0}
        aria-label={`Open details for ${task.title}`}
        onClick={() => useDetailStore.getState().open(task.id)}
        onKeyDown={(e) => e.key === 'Enter' && useDetailStore.getState().open(task.id)}
        className="min-w-0 flex-1 cursor-pointer rounded outline-none focus-visible:ring-1 focus-visible:ring-edge-strong"
      >
        <p className="truncate text-sm text-body">
          {task.title}
          {task.hasUnseenUpdate && (
            <span
              className="ml-2 inline-block h-2 w-2 animate-pulse rounded-full bg-blue-500 align-middle"
              title={task.lastUpdateReason ?? 'This task changed — open it to see what happened'}
              aria-label="Task updated"
            />
          )}
          {task.escalated && (
            <span
              className="ml-2 rounded bg-red-500/20 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-red-600 dark:text-red-400"
              title={`Escalated from “${QUADRANT_META[task.originalQuadrant].label}” — deadline approaching`}
            >
              escalated
            </span>
          )}
        </p>
        <p className="text-xs text-faint">
          {formatMinutes(task.durationMinutes)}
          {task.extensionsMinutes > 0 && ` +${formatMinutes(task.extensionsMinutes)}`}
          {schedule && <span className="ml-2">{schedule}</span>}
          {task.doneByLatest && (
            <span className="ml-2 text-muted">
              deadline {format(parseISO(task.doneByLatest), 'EEE HH:mm')}
            </span>
          )}
        </p>
      </div>
      {!isActive && (
        <>
          <button
            onClick={() => requestStartNow(task.id)}
            disabled={phase === 'expired'}
            title="Start this task now — anything it overlaps is pushed back (you'll be asked first)"
            className="rounded-md bg-primary px-2.5 py-1 text-xs font-medium text-primary-contrast transition hover:opacity-90 disabled:opacity-40"
          >
            Start now
          </button>
          {task.status === 'pending' && (
            <>
              <button
                onClick={() => useScheduleDialog.getState().open(task.id)}
                className="rounded-md border border-edge px-2 py-1 text-xs text-muted transition hover:bg-raised"
                title="Schedule — pick a start time (end via duration or typed end)"
              >
                Schedule
              </button>
              <button
                onClick={() => void completeNow(task.id)}
                className="rounded-md border border-edge px-2 py-1 text-xs text-muted transition hover:bg-raised"
                title="Already did it? Mark it done — no timer needed"
                aria-label={`Mark ${task.title} done`}
              >
                ✓
              </button>
              <button
                onClick={() => void deferTask(task.id)}
                className="rounded-md border border-edge px-2 py-1 text-xs text-muted transition hover:bg-raised"
                title="Push to tomorrow"
              >
                Defer
              </button>
            </>
          )}
        </>
      )}
      <button
        onClick={() => void removeTask(task.id)}
        disabled={isActive}
        className="rounded-md px-2 py-1 text-xs text-faint transition hover:text-red-600 dark:hover:text-red-400 disabled:opacity-30"
        aria-label={`Delete ${task.title}`}
      >
        ✕
      </button>
    </li>
  );
}

const byScheduleThenPlan = (a: Task, b: Task) =>
  (a.scheduledStart ?? '9999').localeCompare(b.scheduledStart ?? '9999') || byPlanOrder(a, b);

export function TaskList() {
  const tasks = useTaskStore((s) => s.tasks);
  const open = tasks.filter(
    (t) => t.status === 'pending' || t.status === 'active' || t.status === 'deferred',
  );
  const today = open.filter((t) => t.status !== 'deferred' && isToday(t)).sort(byScheduleThenPlan);
  const later = open.filter((t) => t.status === 'deferred' || !isToday(t)).sort(byScheduleThenPlan);
  const done = tasks.filter((t) => t.status === 'completed');

  return (
    <div className="space-y-4">
      <section>
        <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-faint">
          Today ({today.length})
        </h2>
        {today.length === 0 ? (
          <p className="rounded-lg border border-dashed border-edge px-3 py-6 text-center text-sm text-faint">
            Nothing planned. Add a task above.
          </p>
        ) : (
          <ul className="space-y-1.5">
            {today.map((t) => (
              <TaskItem key={t.id} task={t} />
            ))}
          </ul>
        )}
      </section>

      {later.length > 0 && (
        <section>
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-faint">
            Later ({later.length})
          </h2>
          <ul className="space-y-1.5">
            {later.map((t) => (
              <TaskItem key={t.id} task={t} />
            ))}
          </ul>
        </section>
      )}

      {done.length > 0 && (
        <section>
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-faint">
            Done ({done.length})
          </h2>
          <ul className="space-y-1.5">
            {done.map((t) => (
              <li key={t.id} className="flex items-center gap-3 rounded-lg border border-edge px-3 py-2 opacity-50">
                <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${QUADRANT_META[t.quadrant].dot}`} />
                <p className="flex-1 truncate text-sm text-muted line-through">{t.title}</p>
                <span className="text-xs text-faint">
                  {formatMinutes(t.elapsedMinutes)} spent
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
