/**
 * Google Calendar free/busy sync (DESIGN_V3 §1) — optional, opt-in, honest.
 *
 * WEB-ONLY (§1.6 determination): Google disallows OAuth inside embedded
 * webviews ("disallowed_useragent") and GIS popups are unreliable there, so
 * the desktop app hides this feature rather than shipping a broken flow.
 *
 * Privacy model (§1.1):
 *  - Scope is ONLY `calendar.freebusy`: busy start/end ranges — never event
 *    titles, descriptions, attendees, or locations.
 *  - Everything runs client-side between this browser and Google. Busy
 *    blocks live in localStorage on this device; there is no KillADHD
 *    server. Busy times are still personal data — we say so, plainly.
 *  - The short-lived access token stays in memory only (never persisted);
 *    no refresh token is requested or stored.
 *  - KillADHD does not request, use, or store the user's email or profile.
 *    (The Google account picker itself shows their account — that part is
 *    Google's consent screen, under the user's control.)
 */

export interface BusyBlock {
  start: string; // ISO
  end: string; // ISO
}

export interface SyncState {
  connected: boolean;
  lastSync: string | null; // ISO
}

export const FREEBUSY_SCOPE = 'https://www.googleapis.com/auth/calendar.freebusy';
const GIS_SRC = 'https://accounts.google.com/gsi/client';
const BLOCKS_KEY = 'killadhd.busyBlocks';
const STATE_KEY = 'killadhd.calendarSync';
const SYNC_WINDOW_DAYS = 7;

/** OAuth Web Client ID — see README "Google Calendar sync setup". */
export const GOOGLE_CLIENT_ID: string =
  (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) ?? '';

// ---------------------------------------------------------------------------
// Local, device-only storage (§1.4).
// ---------------------------------------------------------------------------

export function getBusyBlocks(): BusyBlock[] {
  try {
    return JSON.parse(localStorage.getItem(BLOCKS_KEY) ?? '[]') as BusyBlock[];
  } catch {
    return [];
  }
}

export function getSyncState(): SyncState {
  try {
    const raw = localStorage.getItem(STATE_KEY);
    if (raw) return JSON.parse(raw) as SyncState;
  } catch {
    // fall through
  }
  return { connected: false, lastSync: null };
}

function saveSync(blocks: BusyBlock[]): SyncState {
  const state: SyncState = { connected: true, lastSync: new Date().toISOString() };
  localStorage.setItem(BLOCKS_KEY, JSON.stringify(blocks));
  localStorage.setItem(STATE_KEY, JSON.stringify(state));
  return state;
}

/** Disconnect (§1.5): forget the connection and delete all busy data. */
export function disconnectCalendarSync(): void {
  localStorage.removeItem(BLOCKS_KEY);
  localStorage.removeItem(STATE_KEY);
  accessToken = null;
}

// ---------------------------------------------------------------------------
// Auth: GIS implicit token flow (§1.2). Token in RAM only.
// ---------------------------------------------------------------------------

interface TokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
}

interface TokenClient {
  requestAccessToken(options?: { prompt?: string }): void;
}

interface GisOauth2 {
  initTokenClient(config: {
    client_id: string;
    scope: string;
    callback: (response: TokenResponse) => void;
  }): TokenClient;
}

let accessToken: { token: string; expiresAt: number } | null = null;
let gisLoading: Promise<GisOauth2> | null = null;

function loadGis(): Promise<GisOauth2> {
  gisLoading ??= new Promise((resolve, reject) => {
    const existing = (
      window as Window & { google?: { accounts?: { oauth2?: GisOauth2 } } }
    ).google?.accounts?.oauth2;
    if (existing) return resolve(existing);
    const script = document.createElement('script');
    script.src = GIS_SRC;
    script.async = true;
    script.onload = () => {
      const oauth2 = (
        window as Window & { google?: { accounts?: { oauth2?: GisOauth2 } } }
      ).google?.accounts?.oauth2;
      if (oauth2) resolve(oauth2);
      else reject(new Error('Google Identity Services failed to initialise'));
    };
    script.onerror = () => reject(new Error('Could not load Google Identity Services'));
    document.head.appendChild(script);
  });
  return gisLoading;
}

async function getAccessToken(): Promise<string> {
  // Silent reuse within the token's lifetime (§1.5).
  if (accessToken && Date.now() < accessToken.expiresAt - 30_000) {
    return accessToken.token;
  }
  const oauth2 = await loadGis();
  return new Promise((resolve, reject) => {
    const client = oauth2.initTokenClient({
      client_id: GOOGLE_CLIENT_ID,
      scope: FREEBUSY_SCOPE,
      callback: (response) => {
        if (!response.access_token) {
          reject(new Error(response.error ?? 'Google sign-in was cancelled'));
          return;
        }
        accessToken = {
          token: response.access_token,
          expiresAt: Date.now() + (response.expires_in ?? 3600) * 1000,
        };
        resolve(response.access_token);
      },
    });
    // After first consent Google re-issues silently (brief auto-closing
    // popup at most); '' avoids forcing the consent screen again.
    client.requestAccessToken({ prompt: '' });
  });
}

// ---------------------------------------------------------------------------
// Fetch (§1.3): the freeBusy endpoint returns times only.
// ---------------------------------------------------------------------------

export async function syncBusyBlocks(): Promise<SyncState> {
  if (!GOOGLE_CLIENT_ID) throw new Error('Google client ID is not configured');
  const token = await getAccessToken();

  const timeMin = new Date();
  const timeMax = new Date(timeMin.getTime() + SYNC_WINDOW_DAYS * 24 * 60 * 60_000);
  const response = await fetch('https://www.googleapis.com/calendar/v3/freeBusy', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      timeMin: timeMin.toISOString(),
      timeMax: timeMax.toISOString(),
      items: [{ id: 'primary' }],
    }),
  });
  if (!response.ok) throw new Error(`freeBusy request failed (${response.status})`);

  const data = (await response.json()) as {
    calendars?: { primary?: { busy?: BusyBlock[] } };
  };
  return saveSync(data.calendars?.primary?.busy ?? []);
}

/** Consent prompt copy (§1.1) — accurate, no overstated guarantees. */
export const CONSENT_POINTS: string[] = [
  "KillADHD will see when you're busy — the start and end times of your events — so it can schedule around them.",
  'It will not see event titles, descriptions, attendees, or locations.',
  'This data is stored only on this device and is never sent to any KillADHD server (there isn’t one).',
  "You'll sign in with Google to grant this. KillADHD only asks for free/busy access and does not request, use, or store your email or profile.",
  'You can disconnect and delete this data at any time.',
];
