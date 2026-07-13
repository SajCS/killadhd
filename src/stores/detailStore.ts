/**
 * Which task's detail card is open (DESIGN_V2 §3). Both entry points — the
 * list and the calendar — set this; TaskDetailDialog renders it.
 */
import { create } from 'zustand';

interface DetailState {
  taskId: string | null;
  editing: boolean;
  open(taskId: string): void;
  openForEdit(taskId: string): void;
  setEditing(editing: boolean): void;
  close(): void;
}

export const useDetailStore = create<DetailState>((set) => ({
  taskId: null,
  editing: false,
  open: (taskId) => set({ taskId, editing: false }),
  openForEdit: (taskId) => set({ taskId, editing: true }),
  setEditing: (editing) => set({ editing }),
  close: () => set({ taskId: null, editing: false }),
}));
