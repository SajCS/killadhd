/**
 * Ephemeral confirm-before-move state (DESIGN_CALENDAR.md §4.3, §9.2).
 * Scheduling flows queue a request here; ConfirmMoveDialog renders it and
 * resolves it. Nothing in this store persists.
 */
import { create } from 'zustand';
import type { DeadlineConflict, Move } from '../logic/scheduler';

export interface ConfirmRequest {
  /** Headline, e.g. "Starting now moves 1 scheduled task". */
  title: string;
  /** Optional supporting sentence. */
  body?: string;
  /** Conflict-driven moves the action would apply. */
  moves: Move[];
  /** Deadlines the action would newly break. */
  deadlineConflicts: DeadlineConflict[];
  confirmLabel: string;
  onConfirm(): void | Promise<void>;
  onCancel?(): void | Promise<void>;
  /** DESIGN_V3 §5: offered when the action could instead overlap in place. */
  onOverlap?(): void | Promise<void>;
}

interface ConfirmState {
  request: ConfirmRequest | null;
  ask(request: ConfirmRequest): void;
  resolve(confirmed: boolean): Promise<void>;
  /** The third choice (§5): keep both tasks at the same time. */
  resolveOverlap(): Promise<void>;
}

export const useConfirmStore = create<ConfirmState>((set, get) => ({
  request: null,

  ask(request) {
    set({ request });
  },

  async resolve(confirmed) {
    const { request } = get();
    set({ request: null });
    if (!request) return;
    if (confirmed) await request.onConfirm();
    else await request.onCancel?.();
  },

  async resolveOverlap() {
    const { request } = get();
    set({ request: null });
    await request?.onOverlap?.();
  },
}));
