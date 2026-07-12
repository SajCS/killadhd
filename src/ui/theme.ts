/**
 * Light / dark / system theming (DESIGN_CALENDAR.md §7). The theme token
 * layer lives in index.css; this module just decides whether <html> carries
 * the `dark` class, from Settings.theme and the OS preference.
 */
import type { ThemeMode } from '../types';

const media = () => window.matchMedia('(prefers-color-scheme: dark)');

export function applyTheme(mode: ThemeMode): void {
  const dark = mode === 'dark' || (mode === 'system' && media().matches);
  document.documentElement.classList.toggle('dark', dark);
}

/** Follow OS changes while in system mode. Returns an unsubscribe. */
export function watchSystemTheme(getMode: () => ThemeMode): () => void {
  const mq = media();
  const onChange = () => applyTheme(getMode());
  mq.addEventListener('change', onChange);
  return () => mq.removeEventListener('change', onChange);
}

export const THEME_CYCLE: Record<ThemeMode, ThemeMode> = {
  system: 'light',
  light: 'dark',
  dark: 'system',
};

export const THEME_LABEL: Record<ThemeMode, string> = {
  system: 'Theme: System',
  light: 'Theme: Light',
  dark: 'Theme: Dark',
};
