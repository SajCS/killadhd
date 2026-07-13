/**
 * External links (DESIGN_V2 §10), platform-split: the Tauri webview cannot
 * open a browser from a plain <a href>, so desktop goes through the opener
 * plugin (system browser); web opens a new tab.
 */
import { isTauri } from '@tauri-apps/api/core';

export function openExternal(url: string): void {
  if (isTauri()) {
    void import('@tauri-apps/plugin-opener').then(({ openUrl }) => openUrl(url));
  } else {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
}
