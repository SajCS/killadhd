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

type WebWindowKind = 'pip' | 'popup';

const POS_KEY = 'killadhd.webTrackerPos';

function savedPosition(): { x: number; y: number } | null {
  try {
    const raw = localStorage.getItem(POS_KEY);
    return raw ? (JSON.parse(raw) as { x: number; y: number }) : null;
  } catch {
    return null;
  }
}

function rememberPosition(win: Window): void {
  try {
    const x = win.screenX;
    const y = win.screenY;
    if (Number.isFinite(x) && Number.isFinite(y)) {
      localStorage.setItem(POS_KEY, JSON.stringify({ x, y }));
    }
  } catch {
    // window already gone — keep the previous value
  }
}

async function openWebWindow(size: {
  width: number;
  height: number;
}): Promise<{ win: Window; kind: WebWindowKind } | null> {
  const pip = documentPiP();
  if (pip) {
    try {
      return { win: await pip.requestWindow(size), kind: 'pip' };
    } catch {
      // fall through to the popout
    }
  }
  // Popouts reopen where the user last left the tracker (§8 v5).
  const pos = savedPosition();
  const at = pos ? `,left=${Math.round(pos.x)},top=${Math.round(pos.y)}` : '';
  const win = window.open(
    '',
    'killadhd-tracker',
    `popup=yes,width=${size.width},height=${size.height}${at}`,
  );
  return win ? { win, kind: 'popup' } : null;
}

interface TrackerState {
  /** Whether the tracker window is really open right now. */
  open: boolean;
  /** Expanded = the mini main view (DESIGN_V3 §2.3). */
  expanded: boolean;
  /** Web only: the floating window the portal renders into. */
  webWindow: Window | null;
  /** Web only: how the window was opened (PiP vs popout). */
  webWindowKind: WebWindowKind | null;

  toggle(): Promise<void>;
  /**
   * Web expand/collapse (§8 v5): the window is NEVER closed/reopened —
   * that's what used to reset it to the bottom-right. Popouts are resized
   * in place (position kept); Document PiP windows can't be script-resized,
   * so their content adapts within the current window and the user can
   * drag-resize it. (Native resizes its own Tauri window; untouched here.)
   */
  setExpanded(expanded: boolean): Promise<void>;
  /** Re-read the platform's actual state (desktop visibility can change). */
  sync(): Promise<void>;
}

export const useTrackerStore = create<TrackerState>((set, get) => ({
  open: false,
  expanded: false,
  webWindow: null,
  webWindowKind: null,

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
      rememberPosition(current); // reopen where the user left it (§8 v5)
      current.close();
      set({ open: false, webWindow: null, webWindowKind: null, expanded: false });
      return;
    }
    const opened = await openWebWindow(WEB_SIZES.collapsed);
    if (!opened) return; // popup blocked: stay closed so the button stays truthful
    const { win, kind } = opened;
    win.addEventListener('pagehide', () => {
      if (get().webWindow === win) {
        rememberPosition(win);
        set({ open: false, webWindow: null, webWindowKind: null });
      }
    });
    set({ open: true, webWindow: win, webWindowKind: kind, expanded: false });
  },

  async setExpanded(expanded) {
    if (isTauri()) {
      set({ expanded }); // native window resizes itself in WidgetView
      return;
    }
    const { webWindow, webWindowKind } = get();
    if (!webWindow || webWindow.closed) return;

    // §8 v5: same window, kept in place. Popouts resize; PiP content adapts.
    if (webWindowKind === 'popup') {
      const size = expanded ? WEB_SIZES.expanded : WEB_SIZES.collapsed;
      try {
        webWindow.resizeTo(size.width, size.height);
      } catch {
        // some browsers refuse — the content still adapts
      }
    }
    set({ expanded });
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
