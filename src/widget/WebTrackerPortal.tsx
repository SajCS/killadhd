/**
 * Web tracker (DESIGN_V2 §2.1): renders the current-task view into the
 * floating web window (Document PiP / popout) opened by trackerStore.
 *
 * Unlike the Tauri widget (a second webview fed over an event bridge), the
 * web window shares this page's JS context, so the view reads the stores
 * directly via a React portal. Web-only file — never mounted on desktop.
 */
import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useTaskStore } from '../stores/taskStore';
import { useTimerStore } from '../stores/timerStore';
import { formatCountdown, QUADRANT_META } from '../ui/quadrant';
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

  const current = tasks.find((t) => t.id === activeTaskId);
  const meta = current ? QUADRANT_META[current.quadrant] : null;
  const expired = phase === 'expired';
  const totalMs = current
    ? (current.durationMinutes + current.extensionsMinutes) * 60_000
    : 0;
  const progress = totalMs > 0 ? Math.min(1 - remainingMs / totalMs, 1) : 0;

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
      </div>
      <p
        className={`mt-1 flex-1 content-center text-center font-mono text-3xl font-semibold tabular-nums ${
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
