/**
 * Enforcement-loop state machine (DESIGN.md §7.1).
 *
 *   idle → running → expired → (Done → idle | +N minutes → running) → …
 *
 * The store tracks wall-clock deadlines (endsAt) rather than counting down,
 * so a suspended webview or a missed interval never loses time. All actions
 * accept `now` for testability.
 */
import { create } from 'zustand';
import {
  extendPlacement,
  overlapPlacement,
  remainingMinutes,
  startNowPlacement,
} from '../logic/scheduler';
import { clearTimerSnapshot, loadTimerSnapshot, saveTimerSnapshot } from './timerPersist';
import { dayWindowOf, useTaskStore } from './taskStore';

export type TimerPhase = 'idle' | 'running' | 'expired';

interface TimerState {
  phase: TimerPhase;
  activeTaskId: string | null;
  /** Wall-clock ms when the current allotment runs out. */
  endsAt: number | null;
  /** Wall-clock ms when the current running segment began (for elapsed accounting). */
  segmentStartedAt: number | null;
  /** Updated on every tick so the UI can render a countdown. */
  remainingMs: number;

  start(taskId: string, now?: number, opts?: { overlap?: boolean }): Promise<void>;
  /**
   * Restore a persisted timer after an app restart (§9.4). Time elapsed
   * while closed counts as elapsed; an expired-in-absence timer surfaces
   * the decision dialog immediately.
   */
  restore(now?: number): Promise<void>;
  tick(now?: number): Promise<void>;
  /** "Need more time": grant +N minutes and push the rest of the day back. */
  extend(minutes: number, now?: number): Promise<void>;
  /** "Done": complete the active task. */
  completeActive(now?: number): Promise<void>;
  /**
   * Reset the running (or expired) timer to the task's full duration
   * (DESIGN_V5 §5): clears this session's elapsed time and extensions.
   * The task itself is untouched. Callers confirm first.
   */
  resetActive(now?: number): Promise<void>;
  /** Stop without completing (task returns to pending, elapsed is kept). */
  stop(now?: number): Promise<void>;
}

async function accumulateElapsed(taskId: string, segmentStartedAt: number, now: number) {
  const minutes = Math.max(now - segmentStartedAt, 0) / 60_000;
  const { tasks, updateTask } = useTaskStore.getState();
  const task = tasks.find((t) => t.id === taskId);
  if (task) await updateTask(taskId, { elapsedMinutes: task.elapsedMinutes + minutes });
}

export const useTimerStore = create<TimerState>((set, get) => ({
  phase: 'idle',
  activeTaskId: null,
  endsAt: null,
  segmentStartedAt: null,
  remainingMs: 0,

  async start(taskId, now = Date.now(), opts = {}) {
    const { phase, activeTaskId, stop } = get();
    if (phase === 'expired') return; // the dialog demands a decision first
    if (phase === 'running' && activeTaskId) await stop(now);

    const { tasks, settings, updateTask, applyPlacement } = useTaskStore.getState();
    const task = tasks.find((t) => t.id === taskId);
    if (!task || task.status === 'completed') return;

    // Start now (§4.4): schedule at the current minute and push whatever it
    // overlaps — unless the user chose to overlap instead (DESIGN_V3 §5).
    // Conflict confirmation happens in the UI before this call.
    const remainingMs = remainingMinutes(task) * 60_000;
    const cascaded = startNowPlacement(tasks, taskId, new Date(now), dayWindowOf(settings));
    const placement = opts.overlap ? overlapPlacement(tasks, cascaded, taskId) : cascaded;
    await applyPlacement(placement, { undoable: false });
    await updateTask(taskId, { status: 'active' });
    set({
      phase: 'running',
      activeTaskId: taskId,
      endsAt: now + remainingMs,
      segmentStartedAt: now,
      remainingMs,
    });
    saveTimerSnapshot({ activeTaskId: taskId, endsAt: now + remainingMs, segmentStartedAt: now });
    if (remainingMs <= 0) await get().tick(now);
  },

  async restore(now = Date.now()) {
    if (get().phase !== 'idle') return;
    const snapshot = loadTimerSnapshot();
    const { tasks, updateTask } = useTaskStore.getState();

    const task = snapshot ? tasks.find((t) => t.id === snapshot.activeTaskId) : undefined;
    if (!snapshot || !task || task.status !== 'active') {
      // No live timer to resume: an 'active' task without one is stale
      // state from a crash — put it back to pending.
      clearTimerSnapshot();
      for (const t of tasks.filter((t) => t.status === 'active')) {
        await updateTask(t.id, { status: 'pending' });
      }
      return;
    }

    if (now < snapshot.endsAt) {
      set({
        phase: 'running',
        activeTaskId: snapshot.activeTaskId,
        endsAt: snapshot.endsAt,
        segmentStartedAt: snapshot.segmentStartedAt,
        remainingMs: snapshot.endsAt - now,
      });
      return;
    }

    // Ran out while the app was closed: bank the whole segment and demand
    // the decision right away.
    set({
      phase: 'expired',
      activeTaskId: snapshot.activeTaskId,
      endsAt: snapshot.endsAt,
      segmentStartedAt: null,
      remainingMs: 0,
    });
    await accumulateElapsed(snapshot.activeTaskId, snapshot.segmentStartedAt, snapshot.endsAt);
  },

  async tick(now = Date.now()) {
    const { phase, endsAt, activeTaskId, segmentStartedAt } = get();
    if (phase !== 'running' || endsAt === null || activeTaskId === null) return;

    if (now < endsAt) {
      set({ remainingMs: endsAt - now });
      return;
    }

    // Timer reached zero: EXPIRED. Bank the elapsed segment; the alarm and
    // dialog react to the phase change.
    set({ phase: 'expired', remainingMs: 0, segmentStartedAt: null });
    if (segmentStartedAt !== null) {
      await accumulateElapsed(activeTaskId, segmentStartedAt, Math.min(now, endsAt));
    }
  },

  async extend(minutes, now = Date.now()) {
    const { phase, activeTaskId } = get();
    if (phase !== 'expired' || activeTaskId === null || minutes <= 0) return;

    const { tasks, settings, updateTask, applyPlacement } = useTaskStore.getState();
    const task = tasks.find((t) => t.id === activeTaskId);
    if (!task) return;

    await updateTask(activeTaskId, {
      extensionsMinutes: task.extensionsMinutes + minutes,
    });
    // The active block grows to the new expiry; whatever it now overlaps
    // snaps to the next 15-minute slot after it (§4.3).
    const placement = extendPlacement(
      useTaskStore.getState().tasks,
      activeTaskId,
      new Date(now + minutes * 60_000),
      dayWindowOf(settings),
    );
    await applyPlacement(placement, { undoable: false });

    set({
      phase: 'running',
      endsAt: now + minutes * 60_000,
      segmentStartedAt: now,
      remainingMs: minutes * 60_000,
    });
    saveTimerSnapshot({
      activeTaskId,
      endsAt: now + minutes * 60_000,
      segmentStartedAt: now,
    });
  },

  async resetActive(now = Date.now()) {
    const { activeTaskId, phase } = get();
    if (!activeTaskId || phase === 'idle') return;
    const { tasks, updateTask } = useTaskStore.getState();
    const task = tasks.find((t) => t.id === activeTaskId);
    if (!task) return;

    await updateTask(activeTaskId, { elapsedMinutes: 0, extensionsMinutes: 0 });
    const ms = task.durationMinutes * 60_000;
    set({
      phase: 'running',
      endsAt: now + ms,
      segmentStartedAt: now,
      remainingMs: ms,
    });
    saveTimerSnapshot({ activeTaskId, endsAt: now + ms, segmentStartedAt: now });
  },

  async completeActive(now = Date.now()) {
    const { activeTaskId, segmentStartedAt } = get();
    if (activeTaskId === null) return;

    if (segmentStartedAt !== null) {
      await accumulateElapsed(activeTaskId, segmentStartedAt, now);
    }
    const { updateTask } = useTaskStore.getState();
    await updateTask(activeTaskId, {
      status: 'completed',
      completedAt: new Date(now).toISOString(),
    });
    clearTimerSnapshot();
    set({ phase: 'idle', activeTaskId: null, endsAt: null, segmentStartedAt: null, remainingMs: 0 });
  },

  async stop(now = Date.now()) {
    const { activeTaskId, segmentStartedAt } = get();
    if (activeTaskId === null) return;

    if (segmentStartedAt !== null) {
      await accumulateElapsed(activeTaskId, segmentStartedAt, now);
    }
    const { updateTask } = useTaskStore.getState();
    await updateTask(activeTaskId, { status: 'pending' });
    clearTimerSnapshot();
    set({ phase: 'idle', activeTaskId: null, endsAt: null, segmentStartedAt: null, remainingMs: 0 });
  },
}));
