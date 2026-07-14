/**
 * Calendar Sync section (DESIGN_V3 §1.5) — web only (§1.6: Google blocks
 * OAuth in embedded webviews, so the desktop app hides this rather than
 * shipping a broken flow). The consent dialog is shown BEFORE the first
 * Google flow and uses the accurate §1.1 wording: no overstated guarantees.
 */
import { isTauri } from '@tauri-apps/api/core';
import { format, parseISO } from 'date-fns';
import { FEATURES } from '../featureFlags';
import { CONSENT_POINTS, GOOGLE_CLIENT_ID } from './googleBusy';
import { useCalendarSync } from './syncStore';

function ConsentDialog() {
  const confirmConsent = useCalendarSync((s) => s.confirmConsent);
  const cancelConsent = useCalendarSync((s) => s.cancelConsent);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Connect Google Calendar"
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/70"
    >
      <div className="w-full max-w-md rounded-2xl border border-edge bg-panel p-6 shadow-2xl">
        <h2 className="text-lg font-semibold text-body">Connect Google Calendar?</h2>
        <p className="mt-1 text-sm text-muted">
          So you can decide with full information, here is exactly what this does:
        </p>
        <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-body">
          {CONSENT_POINTS.map((point) => (
            <li key={point}>{point}</li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-faint">
          Note: busy times are still personal information — they reveal when you're
          occupied. They stay on this device. Google's own consent screen follows, where
          you can review the exact access before granting it.
        </p>
        <div className="mt-5 flex gap-2">
          <button
            onClick={cancelConsent}
            className="flex-1 rounded-xl border border-edge py-2.5 text-sm font-medium text-muted transition hover:bg-raised"
          >
            Not now
          </button>
          <button
            onClick={() => void confirmConsent()}
            autoFocus
            className="flex-1 rounded-xl bg-primary py-2.5 text-sm font-medium text-primary-contrast transition hover:opacity-90"
          >
            Continue to Google
          </button>
        </div>
      </div>
    </div>
  );
}

export function CalendarSyncSection() {
  const { blocks, state, syncing, error, consentOpen, requestSync, disconnect } =
    useCalendarSync();

  // Flag-gated for the public release (see featureFlags.ts), and web-only
  // (§1.6) — hidden on desktop, and inert without setup.
  if (!FEATURES.calendarSync) return null;
  if (isTauri()) return null;

  if (!GOOGLE_CLIENT_ID) {
    return (
      <p className="rounded-lg border border-dashed border-edge px-3 py-2 text-xs text-faint">
        Google Calendar sync is available once a Google OAuth client ID is configured —
        see “Google Calendar sync setup” in the README.
      </p>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-edge bg-panel px-3 py-2 text-xs">
      <span className="font-semibold uppercase tracking-wider text-faint">Calendar sync</span>
      <button
        onClick={requestSync}
        disabled={syncing}
        title="Pull your Google Calendar busy times (free/busy only — never titles or details) so scheduling avoids your meetings"
        className="rounded-md border border-edge px-2.5 py-1 font-medium text-body transition hover:bg-raised disabled:opacity-40"
      >
        {syncing ? 'Syncing…' : state.connected ? 'Sync now' : 'Sync Calendar…'}
      </button>
      {state.lastSync && (
        <span className="text-muted">
          Last synced {format(parseISO(state.lastSync), 'HH:mm')} · {blocks.length} busy
          {blocks.length === 1 ? ' block' : ' blocks'}
        </span>
      )}
      {state.connected && (
        <button
          onClick={disconnect}
          title="Forget the connection and delete all stored busy times from this device"
          className="text-faint underline decoration-dotted underline-offset-2 transition hover:text-body"
        >
          Disconnect & clear data
        </button>
      )}
      {error && <span className="text-red-600 dark:text-red-400">{error}</span>}

      {consentOpen && <ConsentDialog />}
    </div>
  );
}
