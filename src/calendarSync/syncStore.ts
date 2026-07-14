/**
 * UI state around Google free/busy sync (DESIGN_V3 §1.5): sync/disconnect
 * actions, "last synced" display, and the informed-consent gate shown
 * BEFORE the first Google flow. Web-only (§1.6) — the desktop app hides
 * this section entirely.
 */
import { create } from 'zustand';
import type { BusyBlock, SyncState } from './googleBusy';
import {
  activeBusyBlocks,
  disconnectCalendarSync,
  getBusyBlocks,
  getSyncState,
  syncBusyBlocks,
} from './googleBusy';

interface CalendarSyncUiState {
  blocks: BusyBlock[];
  state: SyncState;
  syncing: boolean;
  error: string | null;
  /** The §1.1 consent prompt, shown before the first connection. */
  consentOpen: boolean;

  requestSync(): void;
  confirmConsent(): Promise<void>;
  cancelConsent(): void;
  disconnect(): void;
}

async function runSync(
  set: (partial: Partial<CalendarSyncUiState>) => void,
): Promise<void> {
  set({ syncing: true, error: null });
  try {
    const state = await syncBusyBlocks();
    set({ syncing: false, state, blocks: getBusyBlocks() });
  } catch (err) {
    set({ syncing: false, error: err instanceof Error ? err.message : 'Sync failed' });
  }
}

export const useCalendarSync = create<CalendarSyncUiState>((set, get) => ({
  blocks: activeBusyBlocks(),
  state: getSyncState(),
  syncing: false,
  error: null,
  consentOpen: false,

  requestSync() {
    // First time: informed consent BEFORE anything talks to Google (§1.1).
    if (!get().state.connected) {
      set({ consentOpen: true });
      return;
    }
    void runSync(set);
  },

  async confirmConsent() {
    set({ consentOpen: false });
    await runSync(set);
  },

  cancelConsent() {
    set({ consentOpen: false });
  },

  disconnect() {
    disconnectCalendarSync();
    set({ blocks: [], state: { connected: false, lastSync: null }, error: null });
  },
}));
