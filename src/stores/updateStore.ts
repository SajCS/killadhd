/**
 * Auto-update orchestration (DESIGN_V2 §1): one flow for both platforms,
 * driven by Settings.autoUpdate.
 *
 *  - autoUpdate ON:  check → silently install (desktop downloads; web build
 *    is already live) → notify that the update is ready, offering an
 *    immediate restart/reload; otherwise it applies on the next launch.
 *  - autoUpdate OFF: check → "vX.Y.Z available — Update / Later" dialog;
 *    Later dismisses that version until the next app session.
 */
import { create } from 'zustand';
import type { AvailableUpdate } from '../update/updater';
import { checkForUpdate } from '../update/updater';
import { useTaskStore } from './taskStore';

export type UpdatePhase =
  | 'idle' // no update known
  | 'available' // manual mode: waiting on the Update / Later decision
  | 'working' // install()/activate() in flight
  | 'ready'; // auto mode: staged & installed; restart/reload activates it

interface UpdateState {
  phase: UpdatePhase;
  /** Version the feed offered, when phase != idle. */
  version: string | null;
  update: AvailableUpdate | null;
  /** Versions the user said "Later" to (not re-prompted this session). */
  dismissed: string[];

  /** Run a check; respects the autoUpdate setting. Safe to call anytime. */
  check(): Promise<void>;
  /** Manual mode "Update": stage then switch to the new version now. */
  updateNow(): Promise<void>;
  /** Auto mode notice: restart/reload onto the already-installed version. */
  restartNow(): Promise<void>;
  /** "Later" on either surface. */
  dismiss(): void;
}

export const useUpdateStore = create<UpdateState>((set, get) => ({
  phase: 'idle',
  version: null,
  update: null,
  dismissed: [],

  async check() {
    if (get().phase !== 'idle') return;
    const update = await checkForUpdate();
    if (!update || get().dismissed.includes(update.version)) return;

    const { autoUpdate } = useTaskStore.getState().settings;
    if (!autoUpdate) {
      set({ phase: 'available', version: update.version, update });
      return;
    }

    // Auto mode: stage silently, then surface a non-blocking notice. The
    // switch itself is never forced — reloading/relaunching unprompted
    // could interrupt a running focus session.
    set({ phase: 'working', version: update.version, update });
    try {
      await update.install();
      set({ phase: 'ready' });
    } catch {
      set({ phase: 'idle', version: null, update: null }); // retry next check
    }
  },

  async updateNow() {
    const { update } = get();
    if (!update) return;
    set({ phase: 'working' });
    try {
      await update.install();
      await update.activate(); // restarts/reloads on success
    } catch {
      set({ phase: 'idle', version: null, update: null });
    }
  },

  async restartNow() {
    const { update } = get();
    if (!update) return;
    try {
      await update.activate();
    } catch {
      set({ phase: 'idle', version: null, update: null });
    }
  },

  dismiss() {
    const { version, dismissed } = get();
    set({
      phase: 'idle',
      version: null,
      update: null,
      dismissed: version ? [...dismissed, version] : dismissed,
    });
  },
}));
