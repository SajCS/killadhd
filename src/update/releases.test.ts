// @vitest-environment jsdom
/**
 * Download / Get Started (DESIGN_V3 §6 / §8): the latest release's assets
 * map to the right per-OS installers, this machine's OS is detected, and a
 * failed lookup yields null so the UI falls back to the Releases page.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { detectOs, fetchLatestRelease, mapAssets } from './releases';

const ASSETS = [
  { name: 'KillADHD_0.3.0_aarch64.dmg', browser_download_url: 'https://x/dmg' },
  { name: 'KillADHD_aarch64.app.tar.gz', browser_download_url: 'https://x/tar' },
  { name: 'KillADHD_aarch64.app.tar.gz.sig', browser_download_url: 'https://x/tar.sig' },
  { name: 'KillADHD_0.3.0_x64-setup.exe', browser_download_url: 'https://x/exe' },
  { name: 'KillADHD_0.3.0_x64_en-US.msi', browser_download_url: 'https://x/msi' },
  { name: 'KillADHD_0.3.0_amd64.AppImage', browser_download_url: 'https://x/appimage' },
  { name: 'KillADHD_0.3.0_amd64.deb', browser_download_url: 'https://x/deb' },
  { name: 'latest.json', browser_download_url: 'https://x/latest.json' },
];

beforeEach(() => {
  sessionStorage.clear();
  vi.unstubAllGlobals();
});

describe('mapAssets (§6.2)', () => {
  it('maps macOS → dmg, Windows → exe (msi alt), Linux → AppImage (deb alt)', () => {
    const release = mapAssets('v0.3.0', ASSETS);
    expect(release.version).toBe('v0.3.0');

    const byOs = Object.fromEntries(release.downloads.map((d) => [d.os, d]));
    expect(byOs.macos.url).toBe('https://x/dmg');
    expect(byOs.windows.url).toBe('https://x/exe');
    expect(byOs.windows.alt?.url).toBe('https://x/msi');
    expect(byOs.linux.url).toBe('https://x/appimage');
    expect(byOs.linux.alt?.url).toBe('https://x/deb');
  });

  it('never offers signature files as downloads', () => {
    const release = mapAssets('v0.3.0', ASSETS);
    for (const d of release.downloads) {
      expect(d.url.endsWith('.sig')).toBe(false);
    }
  });
});

describe('detectOs (§6.1)', () => {
  it('recognises the three platforms from the user agent', () => {
    expect(detectOs('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)')).toBe('macos');
    expect(detectOs('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toBe('windows');
    expect(detectOs('Mozilla/5.0 (X11; Linux x86_64)')).toBe('linux');
    expect(detectOs('SomethingElse')).toBe('unknown');
  });
});

describe('fetchLatestRelease (§6.3 fallback + caching)', () => {
  it('resolves and caches the release', async () => {
    const json = { tag_name: 'v0.3.0', assets: ASSETS };
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => json });
    vi.stubGlobal('fetch', fetchMock);

    const first = await fetchLatestRelease();
    const second = await fetchLatestRelease();

    expect(first?.version).toBe('v0.3.0');
    expect(second?.version).toBe('v0.3.0');
    expect(fetchMock).toHaveBeenCalledTimes(1); // second hit served from cache
  });

  it('returns null on API failure so the UI can fall back', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    expect(await fetchLatestRelease()).toBeNull();
  });
});
