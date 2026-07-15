/**
 * Core data model for KillADHD (DESIGN.md §6).
 */

export type Quadrant =
  | 'urgent-important' // do first        (red)
  | 'noturgent-important' // schedule        (blue)
  | 'urgent-notimportant' // delegate/quick  (amber)
  | 'noturgent-notimportant'; // eliminate       (grey)

export type TaskStatus = 'pending' | 'active' | 'completed' | 'deferred';

export interface Task {
  id: string; // uuid
  title: string;
  notes?: string;

  durationMinutes: number; // intended time to spend
  quadrant: Quadrant;

  // Scheduling (Phase 2+)
  scheduledStart?: string; // ISO datetime, assigned by scheduler
  scheduledEnd?: string; // ISO datetime, derived from start + duration
  doneByLatest?: string; // ISO datetime, hard deadline (optional)

  // Runtime state
  status: TaskStatus;
  elapsedMinutes: number; // time already spent (survives pause/extend)
  extensionsMinutes: number; // total extra time granted this session

  createdAt: string;
  completedAt?: string;

  // Priority-escalation bookkeeping (Phase 2)
  originalQuadrant: Quadrant; // so we know it was escalated, not user-set
  escalated: boolean;

  // "What changed" indicator (DESIGN_V2 §7.4): set by automatic changes,
  // cleared when the user opens the task and sees the explanation.
  hasUnseenUpdate: boolean;
  lastUpdateReason?: string;

  // Intentionally concurrent with whatever it overlaps (DESIGN_V3 §5):
  // the user chose "Overlap" instead of pushing.
  allowOverlap: boolean;

  // DESIGN_V5 §4: true when doneByLatest was DEFAULTED from the task's day
  // (§7.1 v2) rather than picked by the user. Derived deadlines follow the
  // task when it moves to another day; explicit ones are protected.
  deadlineDerived: boolean;

  // How many times the task has been pushed to a later day (used by the
  // escalation "repeatedly deferred" trigger and the greedy planner).
  deferralCount: number;

  // Stable manual ordering within the day's plan.
  sortOrder: number;
}

export interface WidgetPosition {
  x: number;
  y: number;
}

export type ThemeMode = 'light' | 'dark' | 'system';

/** One week's progress record (DESIGN_V2 §11.2), kept in settings history. */
export interface WeeklyScoreEntry {
  weekStart: string; // ISO date of the week's Monday
  score: number; // 0–100, formula documented in logic/progress.ts
  completed: number;
  onTime: number;
  late: number;
  deadlineDay: number; // completions that landed on their deadline's day
  focusMinutes: number;
  extensionsMinutes: number;
}

export interface Settings {
  dayStartsAt: string; // "08:00" — start of the daily active window
  dayEndsAt: string; // "23:00" — end-of-day boundary
  theme: ThemeMode; // DESIGN_CALENDAR §7 — default 'system'
  autoUpdate: boolean; // DESIGN_V2 §1 — default true
  calendarView: 'day' | 'week' | 'month'; // DESIGN_V5 §1 — persisted range
  conflictPromptEnabled: boolean; // DESIGN_V5 §10 — overlap silently when false (default)
  scoringEnabled: boolean; // DESIGN_V2 §11.3 — scores are optional
  scoreHistory: WeeklyScoreEntry[]; // DESIGN_V2 §11.2 — look back at past weeks
  alarmSound: string; // sound to play on timer expiry
  defaultExtensions: number[]; // e.g. [5, 10, 15]
  widgetPinned: boolean; // Phase 3
  widgetPosition?: WidgetPosition;
}

export const DEFAULT_SETTINGS: Settings = {
  dayStartsAt: '08:00',
  dayEndsAt: '23:00',
  theme: 'system',
  autoUpdate: true,
  calendarView: 'day',
  conflictPromptEnabled: false,
  scoringEnabled: true,
  scoreHistory: [],
  alarmSound: 'beep',
  defaultExtensions: [5, 10, 15],
  widgetPinned: false,
};

export function newTask(
  fields: Pick<Task, 'title' | 'durationMinutes' | 'quadrant'> &
    Partial<Pick<Task, 'notes' | 'doneByLatest' | 'sortOrder' | 'deadlineDerived'>>,
): Task {
  return {
    id: crypto.randomUUID(),
    title: fields.title,
    notes: fields.notes,
    durationMinutes: fields.durationMinutes,
    quadrant: fields.quadrant,
    doneByLatest: fields.doneByLatest,
    status: 'pending',
    elapsedMinutes: 0,
    extensionsMinutes: 0,
    createdAt: new Date().toISOString(),
    originalQuadrant: fields.quadrant,
    escalated: false,
    hasUnseenUpdate: false,
    allowOverlap: false,
    deadlineDerived: fields.deadlineDerived ?? false,
    deferralCount: 0,
    sortOrder: fields.sortOrder ?? 0,
  };
}
