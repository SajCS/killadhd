/**
 * Pin Tracker platform abstraction (DESIGN_V2 §2.1/§2.1a).
 *
 * Two deliberately SEPARATE code paths behind one store, so web work can
 * never regress the working native behaviour:
 *
 *  - Desktop (Tauri): the real always-on-top widget window — an OS window
 *    property granted natively, no permission involved. This path is the
 *    pre-existing widgetSync code, unchanged.
 *  - Web: a compact floating widget window via the Document
 *    Picture-in-Picture API (preferred) or a sized window.open popout.
 *    Web pages cannot float above other applications and we deliberately
 *    do not attempt to fake it; the tracker content is rendered into the
 *    window by WebTrackerPortal.
 *
 * `open` always reflects the REAL window state (fixes the stuck toggle).
 */
import { create } from 'zustand';
import { isTauri } from '@tauri-apps/api/core';
import { hideWidget, isWidgetVisible, showWidget } from './widgetSync';

interface DocumentPictureInPicture {
  requestWindow(options: { width: number; height: number }): Promise<Window>;
}

/** Collapsed / expanded web-window sizes (DESIGN_V3 §2). */
export const WEB_SIZES = {
  collapsed: { width: 320, height: 220 },
  expanded: { width: 380, height: 520 },
} as const;

function documentPiP(): DocumentPictureInPicture | undefined {
  return (window as Window & { documentPictureInPicture?: DocumentPictureInPicture })
    .documentPictureInPicture;
}

async function openWebWindow(size: { width: number; height: number }): Promise<Window | null> {
  const pip = documentPiP();
  if (pip) {
    try {
      return await pip.requestWindow(size);
    } catch {
      // fall through to the popout
    }
  }
  return window.open(
    '',
    'killadhd-tracker',
    `popup=yes,width=${size.width},height=${size.height}`,
  );
}

interface TrackerState {
  /** Whether the tracker window is really open right now. */
  open: boolean;
  /** Expanded = the mini main view (DESIGN_V3 §2.3). */
  expanded: boolean;
  /** Web only: the floating window the portal renders into. */
  webWindow: Window | null;

  toggle(): Promise<void>;
  /**
   * Web expand/collapse. Document PiP windows can't be script-resized, so
   * this closes and reopens the window at the new size — legal because it
   * runs inside the user's click. (Native resizes its window in place.)
   */
  setExpanded(expanded: boolean): Promise<void>;
  /** Re-read the platform's actual state (desktop visibility can change). */
  sync(): Promise<void>;
}

export const useTrackerStore = create<TrackerState>((set, get) => ({
  open: false,
  expanded: false,
  webWindow: null,

  async toggle() {
    if (isTauri()) {
      // Desktop path — native always-on-top window, unchanged behaviour.
      const visible = await isWidgetVisible();
      if (visible) await hideWidget();
      else await showWidget();
      set({ open: !visible });
      return;
    }

    // Web path — open/close the floating widget window.
    const current = get().webWindow;
    if (current && !current.closed) {
      current.close();
      set({ open: false, webWindow: null, expanded: false });
      return;
    }
    const win = await openWebWindow(WEB_SIZES.collapsed);
    if (!win) return; // popup blocked: stay closed so the button stays truthful
    win.addEventListener('pagehide', () => {
      // Only a close of the CURRENT window counts (expand swaps windows).
      if (get().webWindow === win) set({ open: false, webWindow: null });
    });
    set({ open: true, webWindow: win, expanded: false });
  },

  async setExpanded(expanded) {
    if (isTauri()) {
      set({ expanded }); // native window resizes itself in WidgetView
      return;
    }
    const current = get().webWindow;
    if (!current || current.closed) return;
    current.close();
    const win = await openWebWindow(expanded ? WEB_SIZES.expanded : WEB_SIZES.collapsed);
    if (!win) {
      set({ open: false, webWindow: null, expanded: false });
      return;
    }
    win.addEventListener('pagehide', () => {
      // Ignore the pagehide of the window we just replaced.
      if (get().webWindow === win) set({ open: false, webWindow: null });
    });
    set({ open: true, webWindow: win, expanded });
  },

  async sync() {
    if (isTauri()) {
      set({ open: await isWidgetVisible() });
    } else {
      const win = get().webWindow;
      set({ open: win !== null && !win.closed });
    }
  },
}));

/** Tooltip copy per platform (§2.1). */
export function trackerTooltip(open: boolean): string {
  if (isTauri()) {
    return open
      ? 'Unpin Tracker — close the floating current-task window'
      : 'Pin Tracker to Screen — a small window with your current task and timer that floats on top of other apps';
  }
  return open
    ? 'Close the floating widget window'
    : "Opens a small floating widget window. To keep it above other apps, use your browser's picture-in-picture pinning or an OS always-on-top tool — or use the desktop app for built-in always-on-top.";
}
