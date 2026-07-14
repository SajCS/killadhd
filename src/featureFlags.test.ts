// @vitest-environment jsdom
/**
 * Release gating: calendar sync and the Progress tab ship disabled. The
 * flags default OFF, and a disabled sync has zero scheduling influence
 * even if busy blocks linger in storage from earlier use.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { activeBusyBlocks, getBusyBlocks } from './calendarSync/googleBusy';
import { FEATURES } from './featureFlags';

describe('feature flags', () => {
  it('calendarSync and progress default to OFF', () => {
    expect(FEATURES.calendarSync).toBe(false);
    expect(FEATURES.progress).toBe(false);
  });
});

describe('disabled sync has no influence', () => {
  beforeEach(() => {
    const map = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => void map.set(k, v),
      removeItem: (k: string) => void map.delete(k),
    } as Storage);
  });

  it('activeBusyBlocks is empty while the flag is off, even with stored blocks', () => {
    localStorage.setItem(
      'killadhd.busyBlocks',
      JSON.stringify([{ start: '2026-07-14T10:00:00Z', end: '2026-07-14T11:00:00Z' }]),
    );
    expect(getBusyBlocks()).toHaveLength(1); // raw storage still readable
    expect(activeBusyBlocks()).toEqual([]); // but the app ignores it
  });
});
