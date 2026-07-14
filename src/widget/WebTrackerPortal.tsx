/**
 * Web tracker (DESIGN_V2 §2.1): renders the current-task view into the
 * floating web window (Document PiP / popout) opened by trackerStore.
 *
 * Unlike the Tauri widget (a second webview fed over an event bridge), the
 * web window shares this page's JS context, so the view reads the stores
 * directly via a React portal. Web-only file — never mounted on desktop.
 */
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { isSameDay, parseISO } from 'date-fns';
import { useTaskStore } from '../stores/taskStore';
import { useTimerStore } from '../stores/timerStore';
import { formatCountdown, QUADRANT_META } from '../ui/quadrant';
import { useConfirmStore } from '../stores/confirmStore';
import { ConfirmMoveDialog } from '../ui/ConfirmMoveDialog';
import { requestStartNow } from '../ui/scheduleActions';
import { MiniBoard } from './MiniBoard';
import { useTrackerStore } from './trackerStore';

/** Copy this page's styles + theme onto the popout document once. */
function prepareDocument(win: Window): void {
  const doc = win.document;
  if (doc.head.querySelector('[data-killadhd-styles]')) return;
  doc.title = 'KillADHD — Current Task';
  for (const sheet of Array.from(document.styleSheets)) {
    try {
      const css = Array.from(sheet.cssRules)
        .map((rule) => rule.cssText)
        .join('\n');
      const style = doc.createElement('style');
      style.setAttribute('data-killadhd-styles', '');
      style.textContent = css;
      doc.head.appendChild(style);
    } catch {
      // cross-origin sheet — skip
    }
  }
  doc.documentElement.className = document.documentElement.className;
  doc.body.style.margin = '0';
}

function WebTrackerView() {
  const tasks = useTaskStore((s) => s.tasks);
  const phase = useTimerStore((s) => s.phase);
  const activeTaskId = useTimerStore((s) => s.activeTaskId);
  const remainingMs = useTimerStore((s) => s.remainingMs);
  const expanded = useTrackerStore((s) => s.expanded);
  const setExpanded = useTrackerStore((s) => s.setExpanded);

  const current = tasks.find((t) => t.id === activeTaskId);
  // Pause clears the active task; remember it so Resume knows what to start.
  const lastActiveId = useRef<string | null>(null);
  if (activeTaskId) lastActiveId.current = activeTaskId;
  const meta = current ? QUADRANT_META[current.quadrant] : null;
  const expired = phase === 'expired';
  const totalMs = current
    ? (current.durationMinutes + current.extensionsMinutes) * 60_000
    : 0;
  const progress = totalMs > 0 ? Math.min(1 - remainingMs / totalMs, 1) : 0;

  const now = new Date();
  const remaining = tasks.filter(
    (t) =>
      t.status === 'pending' &&
      t.id !== activeTaskId &&
      (!t.scheduledStart || isSameDay(parseISO(t.scheduledStart), now)),
  );

  return (
    <div
      className={`flex h-screen w-screen select-none flex-col p-3 text-zinc-100 ${
        expired ? 'bg-red-950' : 'bg-zinc-900'
      }`}
    >
      <div className="flex items-center gap-2">
        {meta && <span className={`h-2 w-2 shrink-0 rounded-full ${meta.dot}`} />}
        <p className="min-w-0 flex-1 truncate text-xs font-medium">
          {current?.title ?? 'No active task'}
        </p>
        {phase === 'running' && (
          <button
            onClick={() => void useTimerStore.getState().stop()}
            title="Pause — the task returns to pending; elapsed time is kept"
            className="rounded px-1 text-[10px] text-zinc-500 hover:text-zinc-200"
          >
            ⏸
          </button>
        )}
        {phase === 'idle' && lastActiveId.current && (
          <button
            onClick={() => requestStartNow(lastActiveId.current!)}
            title="Resume the paused task"
            className="rounded px-1 text-[10px] text-zinc-500 hover:text-zinc-200"
          >
            ▶
          </button>
        )}
        {phase !== 'idle' && (
          <button
            onClick={() =>
              useConfirmStore.getState().ask({
                title: 'Reset the timer?',
                body: 'Elapsed time and extensions for this session are cleared. The task itself is kept.',
                moves: [],
                deadlineConflicts: [],
                confirmLabel: 'Reset timer',
                onConfirm: () => useTimerStore.getState().resetActive(),
              })
            }
            title="Reset timer to full duration (asks first)"
            className="rounded px-1 text-[10px] text-zinc-500 hover:text-zinc-200"
          >
            ↺
          </button>
        )}
        <button
          onClick={() => {
            // "Open Tab" (§2.4): bring the main tab forward.
            window.focus();
          }}
          title="Open the main KillADHD tab"
          className="rounded px-1 text-[10px] text-zinc-500 hover:text-zinc-200"
        >
          ↗
        </button>
        <button
          onClick={() => void setExpanded(!expanded)}
          title={expanded ? 'Collapse' : 'Expand — add, edit, and complete tasks here'}
          className="rounded px-1 text-[10px] text-zinc-500 hover:text-zinc-200"
        >
          {expanded ? '⤡' : '⤢'}
        </button>
      </div>

      <p
        className={`mt-1 text-center font-mono text-3xl font-semibold tabular-nums ${
          expired ? 'text-red-300' : 'text-zinc-50'
        }`}
      >
        {expired ? 'TIME UP' : current ? formatCountdown(remainingMs) : '—'}
      </p>
      <div className="mt-2 h-1 overflow-hidden rounded-full bg-zinc-800">
        <div
          className={`h-full ${expired ? 'bg-red-500' : (meta?.dot ?? 'bg-zinc-600')}`}
          style={{ width: `${progress * 100}%` }}
        />
      </div>

      {/* Confirm dialog lives in this window for widget-initiated
          actions (cascades, delete, reset) on web (§3.1 v4 / §5 v5). */}
      <ConfirmMoveDialog />
      {expanded ? (
        <div className="mt-3 flex min-h-0 flex-1 flex-col border-t border-zinc-800 pt-2">
          <MiniBoard onStart={(id) => requestStartNow(id)} />
        </div>
      ) : (
        remaining.length > 0 && (
          <div className="mt-2 min-h-0 flex-1 overflow-hidden border-t border-zinc-800 pt-1.5">
            <p className="text-[10px] uppercase tracking-wider text-zinc-600">
              Rest of today ({remaining.length})
            </p>
            <ul className="mt-0.5 space-y-0.5">
              {remaining.slice(0, 4).map((t) => (
                <li key={t.id} className="flex items-center gap-1.5 text-[11px] text-zinc-400">
                  <span
                    className={`h-1 w-1 shrink-0 rounded-full ${QUADRANT_META[t.quadrant].dot}`}
                  />
                  <span className="truncate">{t.title}</span>
                </li>
              ))}
            </ul>
          </div>
        )
      )}
    </div>
  );
}

export function WebTrackerPortal() {
  const webWindow = useTrackerWindow();
  if (!webWindow) return null;
  return createPortal(<WebTrackerView />, webWindow.document.body);
}

function useTrackerWindow(): Window | null {
  const open = useTrackerStore((s) => s.open);
  const webWindow = useTrackerStore((s) => s.webWindow);

  useEffect(() => {
    if (open && webWindow && !webWindow.closed) prepareDocument(webWindow);
  }, [open, webWindow]);

  return open && webWindow && !webWindow.closed ? webWindow : null;
}
