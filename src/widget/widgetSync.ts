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
  currentTitle: string | null;
  currentQuadrant: Quadrant | null;
  remainingMs: number;
  totalMs: number;
  nextTitle: string | null;
  nextStart: string | null; // ISO
  nextDurationMinutes: number | null;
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
