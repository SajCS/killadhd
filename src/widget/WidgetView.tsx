/**
 * CurrentTaskView floating widget (DESIGN.md §8): a small always-on-top
 * window showing the current task and its timer. Draggable (unless pinned),
 * position persists, and it can expand to show the next task.
 *
 * Always-on-top and transparency are set declaratively in tauri.conf.json;
 * setup() in the Rust shell re-asserts always-on-top at runtime and falls
 * back gracefully (plain window) where the platform refuses it — see the
 * Linux/Wayland note in the README.
 */
import { useEffect, useRef, useState } from 'react';
import { isTauri } from '@tauri-apps/api/core';
import { format, parseISO } from 'date-fns';
import { getDb } from '../db/database';
import { useTaskStore } from '../stores/taskStore';
import { formatCountdown, formatMinutes, QUADRANT_META } from '../ui/quadrant';
import { ConfirmMoveDialog } from '../ui/ConfirmMoveDialog';
import { MiniBoard } from './MiniBoard';
import { emitDataChanged, emitStartTask, emitTimerCommand, focusMainWindow, listenWidgetState } from './widgetSync';
import type { WidgetState } from './widgetSync';

const EMPTY: WidgetState = {
  phase: 'idle',
  currentTaskId: null,
  currentTitle: null,
  currentQuadrant: null,
  remainingMs: 0,
  totalMs: 0,
  nextTitle: null,
  nextStart: null,
  nextDurationMinutes: null,
  remainingTitles: [],
  pinned: false,
};

/** Persist widget position (debounced) and restore it on startup. */
function useWindowPosition(pinned: boolean) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!isTauri()) return;
    let unlisten: (() => void) | undefined;
    let cancelled = false;

    void (async () => {
      const { getCurrentWindow, PhysicalPosition } = await import('@tauri-apps/api/window');
      const win = getCurrentWindow();

      const settings = await (await getDb()).loadSettings();
      if (settings.widgetPosition) {
        await win.setPosition(
          new PhysicalPosition(settings.widgetPosition.x, settings.widgetPosition.y),
        );
      }

      if (cancelled) return;
      unlisten = await win.onMoved(({ payload }) => {
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => {
          void (async () => {
            const db = await getDb();
            const s = await db.loadSettings();
            await db.saveSettings({ ...s, widgetPosition: { x: payload.x, y: payload.y } });
          })();
        }, 400);
      });
    })();

    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, []);

  // While pinned, snap back to the saved position if anything moves us.
  useEffect(() => {
    if (!isTauri() || !pinned) return;
    void (async () => {
      const settings = await (await getDb()).loadSettings();
      if (!settings.widgetPosition) return;
      const { getCurrentWindow, PhysicalPosition } = await import('@tauri-apps/api/window');
      await getCurrentWindow().setPosition(
        new PhysicalPosition(settings.widgetPosition.x, settings.widgetPosition.y),
      );
    })();
  }, [pinned]);
}

export function WidgetView() {
  const [state, setState] = useState<WidgetState>(EMPTY);
  const [pinned, setPinned] = useState(false);
  // Expanded = the mini main view (DESIGN_V3 §2.3). This native window has
  // its own store instance over the same SQLite file; while expanded it
  // hydrates on every state broadcast so edits from the main window appear.
  const [expanded, setExpanded] = useState(false);

  const rehydrateTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Pause clears the active task; remember it so Resume knows what to start.
  const lastActiveId = useRef<string | null>(null);
  useEffect(() => {
    const stop = listenWidgetState((s) => {
      setState(s);
      if (s.currentTaskId) lastActiveId.current = s.currentTaskId;
      if (expanded) {
        // §6 v5: the broadcast can arrive before the main window's SQLite
        // write finishes — hydrate now AND once more shortly after, so a
        // completion always shows up immediately and never stays stale.
        void useTaskStore.getState().hydrate();
        if (rehydrateTimer.current) clearTimeout(rehydrateTimer.current);
        rehydrateTimer.current = setTimeout(
          () => void useTaskStore.getState().hydrate(),
          400,
        );
      }
    });
    void (async () => {
      const settings = await (await getDb()).loadSettings();
      setPinned(settings.widgetPinned);
    })();
    return () => {
      void stop.then((un) => un());
    };
  }, [expanded]);

  useEffect(() => {
    if (expanded) void useTaskStore.getState().hydrate();
  }, [expanded]);

  useEffect(() => {
    if (!isTauri()) return;
    void (async () => {
      const { getCurrentWindow, LogicalSize } = await import('@tauri-apps/api/window');
      const listRows = Math.min(state.remainingTitles.length, 4);
      await getCurrentWindow().setSize(
        new LogicalSize(
          expanded ? 360 : 280,
          expanded ? 520 : 128 + (listRows > 0 ? 24 + listRows * 16 : 0),
        ),
      );
    })();
  }, [expanded, state.remainingTitles.length]);

  useWindowPosition(pinned);

  async function togglePin() {
    const next = !pinned;
    setPinned(next);
    const db = await getDb();
    const s = await db.loadSettings();
    await db.saveSettings({ ...s, widgetPinned: next });
  }

  const meta = state.currentQuadrant ? QUADRANT_META[state.currentQuadrant] : null;
  const progress =
    state.totalMs > 0 ? Math.min(1 - state.remainingMs / state.totalMs, 1) : 0;
  const expired = state.phase === 'expired';

  return (
    <div
      {...(pinned ? {} : { 'data-tauri-drag-region': true })}
      className={`flex h-screen w-screen select-none flex-col rounded-2xl border p-3 text-zinc-100 ${
        expired ? 'border-red-500/70 bg-red-950/95' : 'border-zinc-700/70 bg-zinc-900/95'
      }`}
    >
      <div className="pointer-events-none flex items-center gap-2">
        {meta && <span className={`h-2 w-2 shrink-0 rounded-full ${meta.dot}`} />}
        <p className="min-w-0 flex-1 truncate text-xs font-medium">
          {state.currentTitle ?? 'No active task'}
        </p>
        <div className="pointer-events-auto flex gap-1">
          {state.phase === 'running' && (
            <button
              onClick={() => void emitTimerCommand({ cmd: 'pause' })}
              className="rounded px-1 text-[10px] text-zinc-500 hover:text-zinc-200"
              title="Pause — the task returns to pending; elapsed time is kept"
            >
              ⏸
            </button>
          )}
          {state.phase === 'idle' && lastActiveId.current && (
            <button
              onClick={() =>
                void emitTimerCommand({ cmd: 'resume', taskId: lastActiveId.current! })
              }
              className="rounded px-1 text-[10px] text-zinc-500 hover:text-zinc-200"
              title="Resume the paused task"
            >
              ▶
            </button>
          )}
          {state.phase !== 'idle' && (
            <button
              onClick={() => void emitTimerCommand({ cmd: 'reset' })}
              className="rounded px-1 text-[10px] text-zinc-500 hover:text-zinc-200"
              title="Reset timer to full duration (asks first, in the main window)"
            >
              ↺
            </button>
          )}
          <button
            onClick={() => void focusMainWindow()}
            className="rounded px-1 text-[10px] text-zinc-500 hover:text-zinc-200"
            title="Open App — bring the main window to the front"
          >
            ↗
          </button>
          <button
            onClick={() => setExpanded((e) => !e)}
            className="rounded px-1 text-[10px] text-zinc-500 hover:text-zinc-200"
            title={expanded ? 'Collapse' : 'Expand — add, edit, and complete tasks here'}
          >
            {expanded ? '⤡' : '⤢'}
          </button>
          <button
            onClick={() => void togglePin()}
            className={`rounded px-1 text-[10px] ${pinned ? 'text-amber-400' : 'text-zinc-500 hover:text-zinc-200'}`}
            title={pinned ? 'Unpin (allow dragging)' : 'Pin to this position'}
          >
            ⏸
          </button>
        </div>
      </div>

      <p
        className={`pointer-events-none mt-1 text-center font-mono text-3xl font-semibold tabular-nums ${
          expired ? 'text-red-300' : 'text-zinc-50'
        }`}
      >
        {expired ? 'TIME UP' : state.currentTitle ? formatCountdown(state.remainingMs) : '—'}
      </p>

      <div className="pointer-events-none mt-2 h-1 overflow-hidden rounded-full bg-zinc-800">
        <div
          className={`h-full ${expired ? 'bg-red-500' : (meta?.dot ?? 'bg-zinc-600')}`}
          style={{ width: `${progress * 100}%` }}
        />
      </div>

      {expanded ? (
        // Mini main view (§2.3): same store & shared MiniBoard component;
        // edits ping the main window so both stay in sync.
        <div className="pointer-events-auto mt-2 flex min-h-0 flex-1 flex-col border-t border-zinc-800 pt-2">
          <MiniBoard
            notify={() => void emitDataChanged()}
            // §3.3: delegate — the timer runs only in the main window.
            onStart={(id) => void emitStartTask(id)}
          />
          {/* Widget edits run the same confirm-before-move rules; the
              dialog must be visible in THIS window (§3.1). */}
          <ConfirmMoveDialog />
        </div>
      ) : (
        // Collapsed side list (§2.2): the rest of today's tasks.
        state.remainingTitles.length > 0 && (
          <div className="pointer-events-none mt-2 min-h-0 flex-1 overflow-hidden border-t border-zinc-800 pt-1.5">
            <p className="text-[10px] uppercase tracking-wider text-zinc-600">
              Rest of today ({state.remainingTitles.length}
              {state.nextStart && ` · next ${format(parseISO(state.nextStart), 'HH:mm')}`}
              {state.nextDurationMinutes != null &&
                ` · ${formatMinutes(state.nextDurationMinutes)}`}
              )
            </p>
            <ul className="mt-0.5 space-y-0.5">
              {state.remainingTitles.slice(0, 4).map((title, i) => (
                <li key={`${title}-${i}`} className="truncate text-[11px] text-zinc-400">
                  {title}
                </li>
              ))}
            </ul>
          </div>
        )
      )}
    </div>
  );
}
