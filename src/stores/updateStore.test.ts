// @vitest-environment jsdom
/**
 * Auto-update flows (DESIGN_V2 §1 / §13): enabled → staged silently + notice;
 * disabled → Update/Later dialog; Later suppresses re-prompts; failures fall
 * back to idle so the next check retries. Web version comparison is exact.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS } from '../types';
import { isNewerVersion } from '../update/updater';
import * as updater from '../update/updater';
import { useTaskStore } from './taskStore';
import { useUpdateStore } from './updateStore';

function mockFeed(version: string | null) {
  const install = vi.fn().mockResolvedValue(undefined);
  const activate = vi.fn().mockResolvedValue(undefined);
  vi.spyOn(updater, 'checkForUpdate').mockResolvedValue(
    version ? { version, install, activate } : null,
  );
  return { install, activate };
}

beforeEach(() => {
  vi.restoreAllMocks();
  useTaskStore.setState({ settings: { ...DEFAULT_SETTINGS }, tasks: [], loaded: true });
  useUpdateStore.setState({ phase: 'idle', version: null, update: null, dismissed: [] });
});

describe('isNewerVersion', () => {
  it('compares semver numerically, not lexically', () => {
    expect(isNewerVersion('0.10.0', '0.2.0')).toBe(true);
    expect(isNewerVersion('0.2.0', '0.10.0')).toBe(false);
    expect(isNewerVersion('1.0.0', '0.9.9')).toBe(true);
    expect(isNewerVersion('0.2.0', '0.2.0')).toBe(false);
    expect(isNewerVersion('0.2.1', '0.2.0')).toBe(true);
  });
});

describe('updateStore.check', () => {
  it('auto-update ON: installs silently and surfaces the ready notice', async () => {
    const { install, activate } = mockFeed('9.9.9');

    await useUpdateStore.getState().check();

    expect(install).toHaveBeenCalledOnce();
    expect(activate).not.toHaveBeenCalled(); // never restarts unprompted
    expect(useUpdateStore.getState().phase).toBe('ready');
    expect(useUpdateStore.getState().version).toBe('9.9.9');
  });

  it('auto-update OFF: shows the Update/Later dialog without installing', async () => {
    useTaskStore.setState({ settings: { ...DEFAULT_SETTINGS, autoUpdate: false } });
    const { install } = mockFeed('9.9.9');

    await useUpdateStore.getState().check();

    expect(install).not.toHaveBeenCalled();
    expect(useUpdateStore.getState().phase).toBe('available');
  });

  it('no update → stays idle', async () => {
    mockFeed(null);
    await useUpdateStore.getState().check();
    expect(useUpdateStore.getState().phase).toBe('idle');
  });

  it('Later suppresses the same version on subsequent checks', async () => {
    useTaskStore.setState({ settings: { ...DEFAULT_SETTINGS, autoUpdate: false } });
    mockFeed('9.9.9');

    await useUpdateStore.getState().check();
    useUpdateStore.getState().dismiss();
    await useUpdateStore.getState().check();

    expect(useUpdateStore.getState().phase).toBe('idle');
  });

  it('a failed install falls back to idle so the next check retries', async () => {
    const { install } = mockFeed('9.9.9');
    install.mockRejectedValue(new Error('network'));

    await useUpdateStore.getState().check();

    expect(useUpdateStore.getState().phase).toBe('idle');
  });
});

describe('updateStore actions', () => {
  it('updateNow stages then activates (manual mode accept)', async () => {
    useTaskStore.setState({ settings: { ...DEFAULT_SETTINGS, autoUpdate: false } });
    const { install, activate } = mockFeed('9.9.9');

    await useUpdateStore.getState().check();
    await useUpdateStore.getState().updateNow();

    expect(install).toHaveBeenCalledOnce();
    expect(activate).toHaveBeenCalledOnce();
  });

  it('restartNow activates the staged update (auto mode notice)', async () => {
    const { activate } = mockFeed('9.9.9');

    await useUpdateStore.getState().check();
    await useUpdateStore.getState().restartNow();

    expect(activate).toHaveBeenCalledOnce();
  });

  it('user data is untouched by the update flow', async () => {
    mockFeed('9.9.9');
    const before = useTaskStore.getState().tasks;

    await useUpdateStore.getState().check();
    await useUpdateStore.getState().restartNow();

    expect(useTaskStore.getState().tasks).toBe(before);
  });
});
