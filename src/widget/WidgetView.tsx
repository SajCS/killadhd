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
import { formatCountdown, formatMinutes, QUADRANT_META } from '../ui/quadrant';
import { listenWidgetState } from './widgetSync';
import type { WidgetState } from './widgetSync';

const EMPTY: WidgetState = {
  phase: 'idle',
  currentTitle: null,
  currentQuadrant: null,
  remainingMs: 0,
  totalMs: 0,
  nextTitle: null,
  nextStart: null,
  nextDurationMinutes: null,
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
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    const stop = listenWidgetState((s) => {
      setState(s);
    });
    void (async () => {
      const settings = await (await getDb()).loadSettings();
      setPinned(settings.widgetPinned);
    })();
    return () => {
      void stop.then((un) => un());
    };
  }, []);

  useEffect(() => {
    if (!isTauri()) return;
    void (async () => {
      const { getCurrentWindow, LogicalSize } = await import('@tauri-apps/api/window');
      await getCurrentWindow().setSize(new LogicalSize(280, expanded ? 168 : 120));
    })();
  }, [expanded]);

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
          <button
            onClick={() => setExpanded((e) => !e)}
            className="rounded px-1 text-[10px] text-zinc-500 hover:text-zinc-200"
            title={expanded ? 'Hide next task' : 'Show next task'}
          >
            {expanded ? '▴' : '▾'}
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

      {expanded && (
        <div className="pointer-events-none mt-2 border-t border-zinc-800 pt-2 text-xs text-zinc-400">
          {state.nextTitle ? (
            <>
              <span className="text-zinc-500">Next:</span> {state.nextTitle}
              {state.nextStart && ` · ${format(parseISO(state.nextStart), 'HH:mm')}`}
              {state.nextDurationMinutes != null &&
                ` · ${formatMinutes(state.nextDurationMinutes)}`}
            </>
          ) : (
            <span className="text-zinc-600">Nothing after this.</span>
          )}
        </div>
      )}
    </div>
  );
}
