/**
 * Timer snapshot persistence (DESIGN_CALENDAR.md §9.4): enough state to
 * restore a running timer after the app is closed and reopened. Time that
 * passed while closed counts as elapsed; if the timer ran out in absentia
 * the expiry dialog appears immediately on restore.
 */

export interface TimerSnapshot {
  activeTaskId: string;
  /** Wall-clock ms when the current allotment runs out. */
  endsAt: number;
  /** Wall-clock ms when the running segment began. */
  segmentStartedAt: number;
}

const KEY = 'killadhd.timer';

// Environments without Web Storage (some test runners) fall back to an
// in-memory map — the API keeps working, it just won't survive a restart.
const memory = new Map<string, string>();

function setRaw(value: string): void {
  try {
    localStorage.setItem(KEY, value);
  } catch {
    memory.set(KEY, value);
  }
}

function getRaw(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return memory.get(KEY) ?? null;
  }
}

function removeRaw(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    memory.delete(KEY);
  }
}

export function saveTimerSnapshot(snapshot: TimerSnapshot): void {
  setRaw(JSON.stringify(snapshot));
}

export function clearTimerSnapshot(): void {
  removeRaw();
}

export function loadTimerSnapshot(): TimerSnapshot | null {
  const raw = getRaw();
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<TimerSnapshot>;
    if (
      typeof parsed.activeTaskId === 'string' &&
      typeof parsed.endsAt === 'number' &&
      typeof parsed.segmentStartedAt === 'number'
    ) {
      return parsed as TimerSnapshot;
    }
  } catch {
    // fall through — corrupt snapshots are discarded
  }
  clearTimerSnapshot();
  return null;
}
