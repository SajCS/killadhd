/**
 * Feature flags. Both flags below are OFF for the public release; flip them
 * locally via .env without touching code:
 *
 *   VITE_FEATURE_CALENDAR_SYNC=1   # Google free/busy sync (web-only)
 *   VITE_FEATURE_PROGRESS=1        # Progress tab (weekly score & charts)
 *
 * calendarSync stays off until the Google OAuth app is verified for public
 * use (unverified apps are capped to allow-listed test users). progress is
 * parked pending polish. Gating lives at the surface layer — the underlying
 * logic and its tests are flag-independent.
 */

function flag(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value === '') return fallback;
  return value === '1' || value === 'true';
}

export const FEATURES = {
  calendarSync: flag(import.meta.env.VITE_FEATURE_CALENDAR_SYNC as string | undefined, false),
  progress: flag(import.meta.env.VITE_FEATURE_PROGRESS as string | undefined, false),
} as const;
