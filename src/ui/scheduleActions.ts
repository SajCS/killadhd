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
 * Apply directly when nothing conflicts; otherwise confirm first. When the
 * conflict comes from real moves (not just a deadline warning), the dialog
 * also offers "Overlap" (§5): keep both tasks at the same time.
 */
function applyWithConfirm(
  result: PlacementResult,
  title: string,
  confirmLabel: string,
  apply: () => Promise<void>,
  revert?: () => void,
  applyOverlap?: () => Promise<void>,
): void {
  const deadlineConflicts = newDeadlineConflicts(result);
  if (result.moves.length === 0 && deadlineConflicts.length === 0) {
    void apply();
    return;
  }
  useConfirmStore.getState().ask({
    title,
    moves: result.moves,
    deadlineConflicts,
    confirmLabel,
    onConfirm: apply,
    onCancel: revert,
    onOverlap: result.moves.length > 0 ? applyOverlap : undefined,
  });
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
