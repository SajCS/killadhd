/**
 * Auto-update platform abstraction (DESIGN_V2 §1, §2.1a).
 *
 * One interface, two deliberately SEPARATE implementations:
 *  - Desktop (Tauri): the signed Tauri updater — checks the GitHub release
 *    manifest (latest.json), downloads, installs, and relaunches.
 *  - Web: fetches version.json (deployed next to the bundle) and compares it
 *    to the version compiled into this bundle; "installing" is a reload.
 *
 * Neither path ever touches user data: the desktop installer replaces the
 * app bundle only, and a web reload leaves localStorage intact.
 */
import { isTauri } from '@tauri-apps/api/core';

export interface AvailableUpdate {
  version: string;
  /**
   * Fetch and stage the new version WITHOUT interrupting the user.
   * Desktop: download + install (applies on next launch). Web: no-op —
   * the new build is already deployed on the server.
   */
  install(): Promise<void>;
  /** Switch to the new version now: relaunch (desktop) / reload (web). */
  activate(): Promise<void>;
}

async function checkDesktop(): Promise<AvailableUpdate | null> {
  const { check } = await import('@tauri-apps/plugin-updater');
  const update = await check();
  if (!update) return null;
  return {
    version: update.version,
    async install() {
      await update.downloadAndInstall();
    },
    async activate() {
      const { relaunch } = await import('@tauri-apps/plugin-process');
      await relaunch();
    },
  };
}

/** "1.2.3" → [1,2,3]; anything unparsable compares as 0. */
function parseVersion(v: string): number[] {
  return v.split('.').map((part) => Number.parseInt(part, 10) || 0);
}

export function isNewerVersion(candidate: string, current: string): boolean {
  const a = parseVersion(candidate);
  const b = parseVersion(current);
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    const diff = (a[i] ?? 0) - (b[i] ?? 0);
    if (diff !== 0) return diff > 0;
  }
  return false;
}

async function checkWeb(): Promise<AvailableUpdate | null> {
  const response = await fetch(`version.json?t=${Date.now()}`, { cache: 'no-store' });
  if (!response.ok) return null;
  const { version } = (await response.json()) as { version?: string };
  if (!version || !isNewerVersion(version, __APP_VERSION__)) return null;
  return {
    version,
    async install() {
      // Nothing to stage: the new build is already live on the host.
    },
    async activate() {
      window.location.reload();
    },
  };
}

/** Current build's version (compiled in). */
export const APP_VERSION: string = __APP_VERSION__;

/**
 * Check the right feed for this platform. Returns null when up to date or
 * when the check cannot run (offline, dev server without version.json…).
 */
export async function checkForUpdate(): Promise<AvailableUpdate | null> {
  try {
    return isTauri() ? await checkDesktop() : await checkWeb();
  } catch {
    return null; // an unreachable feed must never break the app
  }
}
