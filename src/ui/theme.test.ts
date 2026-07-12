// @vitest-environment jsdom
/**
 * Theme behaviour (DESIGN_CALENDAR.md §7 / §11): the persisted mode drives
 * the `dark` class on <html>; system mode follows the OS preference.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS } from '../types';
import { applyTheme, THEME_CYCLE } from './theme';

function mockSystemDark(matches: boolean) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn().mockReturnValue({
      matches,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }),
  );
}

beforeEach(() => {
  document.documentElement.classList.remove('dark');
});

describe('applyTheme', () => {
  it('dark adds the class, light removes it', () => {
    mockSystemDark(false);
    applyTheme('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    applyTheme('light');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });

  it('system follows the OS preference', () => {
    mockSystemDark(true);
    applyTheme('system');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    mockSystemDark(false);
    applyTheme('system');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });
});

describe('theme setting', () => {
  it('defaults to system and cycles through all three modes', () => {
    expect(DEFAULT_SETTINGS.theme).toBe('system');
    const seen = new Set([DEFAULT_SETTINGS.theme]);
    let mode = DEFAULT_SETTINGS.theme;
    for (let i = 0; i < 2; i += 1) {
      mode = THEME_CYCLE[mode];
      seen.add(mode);
    }
    expect(seen).toEqual(new Set(['system', 'light', 'dark']));
  });
});
