/**
 * Update surfaces (DESIGN_V2 §1): the same design on desktop and web.
 *
 *  - Manual mode (autoUpdate off): a modal "vX.Y.Z available — Update /
 *    Later" dialog.
 *  - Auto mode: a non-blocking bottom notice once the update is staged —
 *    "Update vX.Y.Z installed — Restart now / Later" (web: Reload now).
 */
import { isTauri } from '@tauri-apps/api/core';
import { useUpdateStore } from '../stores/updateStore';

export function UpdateDialog() {
  const { phase, version, updateNow, restartNow, dismiss } = useUpdateStore();
  if (phase === 'idle' || phase === 'working' || !version) return null;

  const desktop = isTauri();

  if (phase === 'ready') {
    return (
      <div className="fixed inset-x-0 bottom-4 z-30 mx-auto flex w-full max-w-md items-center gap-3 rounded-xl border border-emerald-500/40 bg-panel px-4 py-3 shadow-xl">
        <p className="min-w-0 flex-1 text-sm text-muted">
          Update v{version} {desktop ? 'installed — it takes effect on the next restart.' : 'is ready.'}
        </p>
        <button
          onClick={() => void restartNow()}
          className="shrink-0 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-medium text-emerald-950 transition hover:bg-emerald-400"
        >
          {desktop ? 'Restart now' : 'Reload now'}
        </button>
        <button
          onClick={dismiss}
          className="shrink-0 rounded-lg px-2 py-1.5 text-xs text-faint transition hover:text-muted"
        >
          Later
        </button>
      </div>
    );
  }

  // Manual mode dialog.
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Update available"
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/70"
    >
      <div className="w-full max-w-sm rounded-2xl border border-edge bg-panel p-6 shadow-2xl">
        <p className="text-xs font-semibold uppercase tracking-widest text-faint">
          Update available
        </p>
        <h2 className="mt-1 text-lg font-semibold text-body">
          A new version (v{version}) is available — update now?
        </h2>
        <p className="mt-1 text-sm text-muted">
          {desktop
            ? 'The update downloads in the background and the app restarts when it’s ready.'
            : 'The page reloads onto the new version. Your tasks are stored locally and are not affected.'}
        </p>
        <div className="mt-5 flex gap-2">
          <button
            onClick={dismiss}
            className="flex-1 rounded-xl border border-edge py-2.5 text-sm font-medium text-muted transition hover:bg-raised"
          >
            Later
          </button>
          <button
            onClick={() => void updateNow()}
            autoFocus
            className="flex-1 rounded-xl bg-primary py-2.5 text-sm font-medium text-primary-contrast transition hover:opacity-90"
          >
            Update
          </button>
        </div>
      </div>
    </div>
  );
}
