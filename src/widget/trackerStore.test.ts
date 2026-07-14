// @vitest-environment jsdom
/**
 * Web pin behaviour (DESIGN_V2 §2.1 / §13): the toggle opens/closes a real
 * floating window and always reflects its true state — no stuck flag. A
 * blocked popup leaves the state closed. (The desktop path goes through the
 * unchanged Tauri widgetSync code and is exercised in the real app.)
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useTrackerStore } from './trackerStore';

function fakeWindow(): Window {
  return {
    closed: false,
    close: vi.fn(function (this: { closed: boolean }) {
      this.closed = true;
    }),
    addEventListener: vi.fn(),
  } as unknown as Window;
}

beforeEach(() => {
  useTrackerStore.setState({ open: false, expanded: false, webWindow: null, webWindowKind: null });
  vi.unstubAllGlobals();
});

describe('trackerStore (web path)', () => {
  it('toggle opens a floating window and the state reflects it', async () => {
    const win = fakeWindow();
    vi.stubGlobal('open', vi.fn().mockReturnValue(win));

    await useTrackerStore.getState().toggle();

    expect(useTrackerStore.getState().open).toBe(true);
    expect(useTrackerStore.getState().webWindow).toBe(win);
  });

  it('toggle again closes the window and resets state (no stuck toggle)', async () => {
    const win = fakeWindow();
    vi.stubGlobal('open', vi.fn().mockReturnValue(win));

    await useTrackerStore.getState().toggle();
    await useTrackerStore.getState().toggle();

    expect(win.close).toHaveBeenCalledOnce();
    expect(useTrackerStore.getState().open).toBe(false);
    expect(useTrackerStore.getState().webWindow).toBeNull();
  });

  it('a blocked popup leaves the state closed', async () => {
    vi.stubGlobal('open', vi.fn().mockReturnValue(null));

    await useTrackerStore.getState().toggle();

    expect(useTrackerStore.getState().open).toBe(false);
  });

  it('sync detects a window the user closed themselves', async () => {
    const win = fakeWindow();
    vi.stubGlobal('open', vi.fn().mockReturnValue(win));
    await useTrackerStore.getState().toggle();

    (win as { closed: boolean }).closed = true;
    await useTrackerStore.getState().sync();

    expect(useTrackerStore.getState().open).toBe(false);
  });

  it('prefers Document Picture-in-Picture when available', async () => {
    const pipWin = fakeWindow();
    const requestWindow = vi.fn().mockResolvedValue(pipWin);
    vi.stubGlobal('documentPictureInPicture', { requestWindow });
    const openSpy = vi.fn();
    vi.stubGlobal('open', openSpy);

    await useTrackerStore.getState().toggle();

    expect(requestWindow).toHaveBeenCalledOnce();
    expect(openSpy).not.toHaveBeenCalled();
    expect(useTrackerStore.getState().open).toBe(true);
  });
});
