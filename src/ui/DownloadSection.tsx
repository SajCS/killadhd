/**
 * Get Started downloads (DESIGN_V3 §6): per-OS installer buttons resolved
 * from the latest GitHub release, with this machine's OS highlighted. Shown
 * prominently on the web build (where the desktop app is the upgrade path);
 * on desktop it's a compact "get it for another machine" line. Falls back
 * to the Releases page when the API is unreachable.
 */
import { useEffect, useState } from 'react';
import { isTauri } from '@tauri-apps/api/core';
import type { LatestRelease } from '../update/releases';
import { detectOs, fetchLatestRelease, RELEASES_PAGE_URL } from '../update/releases';
import { openExternal } from './openExternal';

export function DownloadSection() {
  const [release, setRelease] = useState<LatestRelease | null | 'loading'>('loading');
  const os = detectOs();
  const desktop = isTauri();

  useEffect(() => {
    void fetchLatestRelease().then(setRelease);
  }, []);

  if (release === 'loading') return null;

  // Lookup failed → honest fallback to the Releases page (§6.3).
  if (!release || release.downloads.length === 0) {
    return (
      <div className="rounded-xl border border-edge bg-panel px-4 py-3 text-sm">
        <span className="text-muted">Get the desktop app: </span>
        <a
          href={RELEASES_PAGE_URL}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => {
            e.preventDefault();
            openExternal(RELEASES_PAGE_URL);
          }}
          className="underline decoration-dotted underline-offset-2 text-body"
        >
          browse the latest release downloads
        </a>
      </div>
    );
  }

  const buttons = release.downloads.map((d) => {
    const mine = d.os === os;
    return (
      <span key={d.os} className="flex items-center gap-1">
        <a
          href={d.url}
          download={d.fileName}
          onClick={
            desktop
              ? (e) => {
                  e.preventDefault();
                  openExternal(d.url);
                }
              : undefined
          }
          className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
            mine
              ? 'bg-primary text-primary-contrast hover:opacity-90'
              : 'border border-edge text-muted hover:bg-raised hover:text-body'
          }`}
        >
          {mine ? `Download for ${d.label}` : d.label}
        </a>
        {d.alt && (
          <a
            href={d.alt.url}
            download={d.alt.fileName}
            className="text-xs text-faint underline decoration-dotted underline-offset-2 hover:text-body"
          >
            {d.alt.label}
          </a>
        )}
      </span>
    );
  });

  if (desktop) {
    return (
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-edge bg-panel px-4 py-3">
        <span className="text-xs text-faint">
          Installers for another machine ({release.version}):
        </span>
        {buttons}
      </div>
    );
  }

  return (
    <section className="rounded-xl border border-edge bg-panel p-4">
      <h3 className="text-sm font-semibold text-body">Get the desktop app</h3>
      <p className="mt-0.5 text-xs text-muted">
        Built-in always-on-top tracker, SQLite storage, and auto-updates. Latest:{' '}
        <span className="font-medium text-body">{release.version}</span>.
      </p>
      <div className="mt-2.5 flex flex-wrap items-center gap-2">{buttons}</div>
      <p className="mt-2 text-[11px] text-faint">
        Unsigned builds show an OS warning the first time: macOS — right-click the app →
        Open; Windows — “More info” → “Run anyway”.
      </p>
    </section>
  );
}
