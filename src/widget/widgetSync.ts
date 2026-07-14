/**
 * State bridge between the main window (which owns the stores and the timer)
 * and the CurrentTaskView widget window, over Tauri events. The widget is a
 * pure display; every decision still happens in the main window.
 */
import { isTauri } from '@tauri-apps/api/core';
import type { Quadrant } from '../types';
import type { TimerPhase } from '../stores/timerStore';

export const WIDGET_STATE_EVENT = 'killadhd://widget-state';
export const WIDGET_LABEL = 'widget';

export interface WidgetState {
  phase: TimerPhase;
  currentTaskId: string | null;
  currentTitle: string | null;
  currentQuadrant: Quadrant | null;
  remainingMs: number;
  totalMs: number;
  nextTitle: string | null;
  nextStart: string | null; // ISO
  nextDurationMinutes: number | null;
  /** Titles of the rest of today's open tasks (DESIGN_V3 §2.2). */
  remainingTitles: string[];
  pinned: boolean;
}

export async function emitWidgetState(state: WidgetState): Promise<void> {
  if (!isTauri()) return;
  const { emitTo } = await import('@tauri-apps/api/event');
  await emitTo(WIDGET_LABEL, WIDGET_STATE_EVENT, state);
}

export async function listenWidgetState(
  onState: (state: WidgetState) => void,
): Promise<() => void> {
  if (!isTauri()) return () => {};
  const { listen } = await import('@tauri-apps/api/event');
  return listen<WidgetState>(WIDGET_STATE_EVENT, (e) => onState(e.payload));
}

// Start-from-widget (DESIGN_V4 §3.3): the enforcement timer lives ONLY in
// the main window, so the native widget DELEGATES starts instead of running
// its own timer. Web needs no event — it shares the main tab's JS context.
export const START_TASK_EVENT = 'killadhd://start-task';

// Pause/Resume/Reset from the native widget (DESIGN_V5 §3/§5): same
// delegation rule — the timer only ever runs in the main window.
export type TimerCommand =
  | { cmd: 'pause' }
  | { cmd: 'resume'; taskId: string }
  | { cmd: 'reset' };
export const TIMER_CMD_EVENT = 'killadhd://timer-cmd';

export async function emitTimerCommand(command: TimerCommand): Promise<void> {
  if (!isTauri()) return;
  const { emitTo } = await import('@tauri-apps/api/event');
  await emitTo('main', TIMER_CMD_EVENT, command);
}

export async function listenTimerCommand(
  onCommand: (command: TimerCommand) => void,
): Promise<() => void> {
  if (!isTauri()) return () => {};
  const { listen } = await import('@tauri-apps/api/event');
  return listen<TimerCommand>(TIMER_CMD_EVENT, (e) => onCommand(e.payload));
}

export async function emitStartTask(taskId: string): Promise<void> {
  if (!isTauri()) return;
  const { emitTo } = await import('@tauri-apps/api/event');
  await emitTo('main', START_TASK_EVENT, taskId);
}

export async function listenStartTask(onStart: (taskId: string) => void): Promise<() => void> {
  if (!isTauri()) return () => {};
  const { listen } = await import('@tauri-apps/api/event');
  return listen<string>(START_TASK_EVENT, (e) => onStart(e.payload));
}

// DESIGN_V3 §2.3: the native widget window edits its OWN hydrated store
// copy (same SQLite file); this event tells the other window to re-read.
export const DATA_CHANGED_EVENT = 'killadhd://data-changed';

export async function emitDataChanged(): Promise<void> {
  if (!isTauri()) return;
  const { emit } = await import('@tauri-apps/api/event');
  await emit(DATA_CHANGED_EVENT, null);
}

export async function listenDataChanged(onChange: () => void): Promise<() => void> {
  if (!isTauri()) return () => {};
  const { listen } = await import('@tauri-apps/api/event');
  return listen(DATA_CHANGED_EVENT, onChange);
}

/** Bring the main window to the front (widget's "Open App", §2.4). */
export async function focusMainWindow(): Promise<void> {
  if (!isTauri()) return;
  const { WebviewWindow } = await import('@tauri-apps/api/webviewWindow');
  const main = await WebviewWindow.getByLabel('main');
  if (!main) return;
  await main.show();
  await main.unminimize();
  await main.setFocus();
}

/** Show the widget window; returns false when unavailable. */
export async function showWidget(): Promise<boolean> {
  if (!isTauri()) return false;
  const { WebviewWindow } = await import('@tauri-apps/api/webviewWindow');
  const win = await WebviewWindow.getByLabel(WIDGET_LABEL);
  if (!win) return false;
  await win.show();
  return true;
}

export async function hideWidget(): Promise<void> {
  if (!isTauri()) return;
  const { WebviewWindow } = await import('@tauri-apps/api/webviewWindow');
  const win = await WebviewWindow.getByLabel(WIDGET_LABEL);
  await win?.hide();
}

export async function isWidgetVisible(): Promise<boolean> {
  if (!isTauri()) return false;
  const { WebviewWindow } = await import('@tauri-apps/api/webviewWindow');
  const win = await WebviewWindow.getByLabel(WIDGET_LABEL);
  return (await win?.isVisible()) ?? false;
}
