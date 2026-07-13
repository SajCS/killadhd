/**
 * Latest-release installer lookup (DESIGN_V3 §6): resolve the newest GitHub
 * release and map each OS to its installer asset so "Get Started" is a
 * download, not a clone-and-build. Cached for an hour so we don't hammer
 * the API; callers fall back to the Releases page when the lookup fails.
 */

export const REPO = 'SajCS/killadhd';
export const RELEASES_PAGE_URL = `https://github.com/${REPO}/releases`;
const API_URL = `https://api.github.com/repos/${REPO}/releases/latest`;
const CACHE_KEY = 'killadhd.latest-release';
const CACHE_TTL_MS = 60 * 60_000;

export type Os = 'macos' | 'windows' | 'linux';

export interface OsDownload {
  os: Os;
  label: string;
  url: string;
  fileName: string;
  /** Secondary format for the same OS (e.g. Linux .deb next to AppImage). */
  alt?: { label: string; url: string; fileName: string };
}

export interface LatestRelease {
  version: string; // e.g. "v0.3.0"
  downloads: OsDownload[];
}

interface ApiAsset {
  name: string;
  browser_download_url: string;
}

/** Map release assets to per-OS installers (§6.2). */
export function mapAssets(version: string, assets: ApiAsset[]): LatestRelease {
  const find = (test: (name: string) => boolean) =>
    assets.find((a) => test(a.name) && !a.name.endsWith('.sig'));

  const dmg = find((n) => n.endsWith('.dmg'));
  const exe = find((n) => n.endsWith('.exe'));
  const msi = find((n) => n.endsWith('.msi'));
  const appImage = find((n) => n.endsWith('.AppImage'));
  const deb = find((n) => n.endsWith('.deb'));

  const downloads: OsDownload[] = [];
  if (dmg) {
    downloads.push({
      os: 'macos',
      label: 'macOS (.dmg)',
      url: dmg.browser_download_url,
      fileName: dmg.name,
    });
  }
  const win = exe ?? msi;
  if (win) {
    downloads.push({
      os: 'windows',
      label: `Windows (${win.name.endsWith('.exe') ? '.exe' : '.msi'})`,
      url: win.browser_download_url,
      fileName: win.name,
      alt:
        exe && msi
          ? { label: '.msi', url: msi.browser_download_url, fileName: msi.name }
          : undefined,
    });
  }
  if (appImage) {
    downloads.push({
      os: 'linux',
      label: 'Linux (.AppImage)',
      url: appImage.browser_download_url,
      fileName: appImage.name,
      alt: deb
        ? { label: '.deb', url: deb.browser_download_url, fileName: deb.name }
        : undefined,
    });
  }
  return { version, downloads };
}

/** Which installer matches this machine (§6.1). */
export function detectOs(userAgent: string = navigator.userAgent): Os | 'unknown' {
  const ua = userAgent.toLowerCase();
  if (ua.includes('mac')) return 'macos';
  if (ua.includes('win')) return 'windows';
  if (ua.includes('linux')) return 'linux';
  return 'unknown';
}

function readCache(): LatestRelease | null {
  try {
    const raw = sessionStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const { at, release } = JSON.parse(raw) as { at: number; release: LatestRelease };
    return Date.now() - at < CACHE_TTL_MS ? release : null;
  } catch {
    return null;
  }
}

function writeCache(release: LatestRelease): void {
  try {
    sessionStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), release }));
  } catch {
    // storage unavailable — just skip caching
  }
}

/** Null on any failure — the UI then links to the Releases page (§6.3). */
export async function fetchLatestRelease(): Promise<LatestRelease | null> {
  const cached = readCache();
  if (cached) return cached;
  try {
    const response = await fetch(API_URL, {
      headers: { Accept: 'application/vnd.github+json' },
    });
    if (!response.ok) return null;
    const data = (await response.json()) as { tag_name?: string; assets?: ApiAsset[] };
    if (!data.tag_name || !data.assets) return null;
    const release = mapAssets(data.tag_name, data.assets);
    writeCache(release);
    return release;
  } catch {
    return null;
  }
}
