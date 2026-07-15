/**
 * Orchestration for every scheduling input surface (DESIGN_CALENDAR.md §4):
 * list buttons, the creation form, and the calendar all call these. Each
 * flow computes a placement with the pure engine, and — when it would move
 * other tasks or newly break a deadline — asks for confirmation before
 * anything is applied. Cancel aborts the whole action (§4.3).
 */
import {
  findDeadlineConflicts,
  overlapPlacement,
  placeTaskAt,
  resizeTaskTo,
  startNowPlacement,
} from '../logic/scheduler';
import type { DeadlineConflict, PlacementResult } from '../logic/scheduler';
import { useConfirmStore } from '../stores/confirmStore';
import { dayWindowOf, useTaskStore } from '../stores/taskStore';
import { useTimerStore } from '../stores/timerStore';

/** Deadline conflicts the placement would introduce (ignoring existing ones). */
function newDeadlineConflicts(result: PlacementResult): DeadlineConflict[] {
  const existing = new Set(
    findDeadlineConflicts(useTaskStore.getState().tasks).map((c) => c.taskId),
  );
  return findDeadlineConflicts(result.tasks).filter((c) => !existing.has(c.taskId));
}

/**
 * DESIGN_V4 §1.2: warn when the acted-on task would sit on Google busy
 * time. KillADHD can only move its own tasks, never the Google event, so
 * the dialog offers Confirm (do it anyway) / Cancel (pick another time).
 */
function busyOverlapWarning(result: PlacementResult, taskId: string): string | undefined {
  const anchor = result.tasks.find((t) => t.id === taskId);
  if (!anchor?.scheduledStart || !anchor.scheduledEnd) return undefined;
  const { busyBlocks = [] } = dayWindowOf(useTaskStore.getState().settings);
  // Compare as instants — Google sends UTC "Z" strings, the app stores
  // local-offset ISO; lexicographic comparison would lie across formats.
  const start = new Date(anchor.scheduledStart).getTime();
  const end = new Date(anchor.scheduledEnd).getTime();
  const overlapsBusy = busyBlocks.some(
    (b) => start < new Date(b.end).getTime() && end > new Date(b.start).getTime(),
  );
  return overlapsBusy
    ? 'This time is blocked by a Google Calendar event ("Busy"). KillADHD can’t move the Google event — confirm to schedule over it anyway, or cancel and pick another time.'
    : undefined;
}

/**
 * Apply a placement, prompting only when needed.
 *
 * Overlap-by-default (DESIGN_V5 §10): tasks may freely overlap like a normal
 * calendar. When `Settings.conflictPromptEnabled` is false (the default), a
 * placement that would push other tasks instead lets them coexist SILENTLY —
 * no Push/Overlap/Cancel prompt. When the setting is enabled, the original
 * conflict dialog returns. Deadlines are enforced independently either way:
 * the global DeadlineConflictDialog surfaces any explicit-deadline violation
 * after the placement lands, so overlap never lets a deadline slip silently.
 */
function applyWithConfirm(
  result: PlacementResult,
  title: string,
  confirmLabel: string,
  apply: () => Promise<void>,
  revert?: () => void,
  applyOverlap?: () => Promise<void>,
  anchorTaskId?: string,
): void {
  const deadlineConflicts = newDeadlineConflicts(result);
  const busyWarning = anchorTaskId ? busyOverlapWarning(result, anchorTaskId) : undefined;
  const promptOnOverlap = useTaskStore.getState().settings.conflictPromptEnabled;
  const hasMoves = result.moves.length > 0;

  // A Google busy overlap always confirms — a distinct, sync-only notice
  // (KillADHD can't move the meeting). Kept independent of the overlap
  // setting, and it's inert while calendar sync is off.
  if (busyWarning) {
    useConfirmStore.getState().ask({
      title: 'This slot is blocked time',
      body: busyWarning,
      moves: result.moves,
      deadlineConflicts,
      confirmLabel,
      onConfirm: apply,
      onCancel: revert,
      onOverlap: hasMoves ? applyOverlap : undefined,
    });
    return;
  }

  // Overlap prompt ENABLED (§10 v5): the pre-v5 Push/Overlap/Cancel dialog.
  if (hasMoves && promptOnOverlap) {
    useConfirmStore.getState().ask({
      title,
      moves: result.moves,
      deadlineConflicts,
      confirmLabel,
      onConfirm: apply,
      onCancel: revert,
      onOverlap: applyOverlap,
    });
    return;
  }

  // Default: apply straight away — overlapping placements coexist silently
  // (apply the overlap variant so nothing is pushed). Any explicit-deadline
  // violation is surfaced afterwards by the global DeadlineConflictDialog,
  // which is independent of this setting (§10 v5).
  void (hasMoves ? (applyOverlap ?? apply) : apply)();
}

/**
 * Start now (§4.4). Prompts to hand over if another task is running, then
 * confirms any conflict-driven pushes before starting the timer.
 */
export function requestStartNow(taskId: string, now = new Date()): void {
  const timer = useTimerStore.getState();
  const { tasks } = useTaskStore.getState();

  if (timer.phase === 'expired') return; // the enforcement dialog owns the screen

  if (timer.phase === 'running' && timer.activeTaskId && timer.activeTaskId !== taskId) {
    const current = tasks.find((t) => t.id === timer.activeTaskId);
    useConfirmStore.getState().ask({
      title: 'Another task is already running',
      body: `"${current?.title ?? 'The current task'}" will pause (progress is kept) so this one can start.`,
      moves: [],
      deadlineConflicts: [],
      confirmLabel: 'Pause it and start',
      async onConfirm() {
        await useTimerStore.getState().stop();
        requestStartNow(taskId);
      },
    });
    return;
  }

  const { settings } = useTaskStore.getState();
  const placement = startNowPlacement(tasks, taskId, now, dayWindowOf(settings));
  const conflictCount = placement.moves.length;
  applyWithConfirm(
    placement,
    conflictCount === 1
      ? 'Starting now moves 1 scheduled task'
      : `Starting now moves ${conflictCount} scheduled tasks`,
    'Confirm move & start',
    // start() recomputes the same placement (at the previewed instant, so
    // what applies is exactly what was confirmed) and runs the timer.
    () => useTimerStore.getState().start(taskId, now.getTime()),
    undefined,
    // Overlap: work concurrently — start without pushing anything (§5).
    () => useTimerStore.getState().start(taskId, now.getTime(), { overlap: true }),
    taskId,
  );
}

/** Place a task at an explicit start (drag / create-with-time / picker). */
export function requestPlaceAt(taskId: string, startIso: string, revert?: () => void): void {
  const { tasks, settings, applyPlacement } = useTaskStore.getState();
  const placement = placeTaskAt(tasks, taskId, startIso, dayWindowOf(settings));
  applyWithConfirm(
    placement,
    placement.moves.length === 1
      ? 'This move pushes 1 other task back'
      : `This move pushes ${placement.moves.length} other tasks back`,
    'Confirm move',
    () => applyPlacement(placement),
    revert,
    () => applyPlacement(overlapPlacement(tasks, placement, taskId)),
    taskId,
  );
}

/** Resize from the calendar: change duration, keep start, push what's behind. */
export function requestResize(
  taskId: string,
  newDurationMinutes: number,
  revert?: () => void,
): void {
  const { tasks, settings, applyPlacement } = useTaskStore.getState();
  const placement = resizeTaskTo(tasks, taskId, newDurationMinutes, dayWindowOf(settings));
  applyWithConfirm(
    placement,
    placement.moves.length === 1
      ? 'This change pushes 1 other task back'
      : `This change pushes ${placement.moves.length} other tasks back`,
    'Confirm change',
    () => applyPlacement(placement),
    revert,
    () => applyPlacement(overlapPlacement(tasks, placement, taskId)),
    taskId,
  );
}

/** Take a scheduled task off the board back to the backlog. */
export function requestUnschedule(taskId: string): void {
  const { tasks, applyPlacement } = useTaskStore.getState();
  const task = tasks.find((t) => t.id === taskId);
  if (!task || task.status !== 'pending') return;
  void applyPlacement({
    tasks: tasks.map((t) =>
      t.id === taskId ? { ...t, scheduledStart: undefined, scheduledEnd: undefined } : t,
    ),
    moves: [],
  });
}
