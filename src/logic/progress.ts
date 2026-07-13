/**
 * Progress review & scoring (DESIGN_V2 §11). Pure: tasks in, stats out.
 *
 * The weekly score is deliberately simple and transparent (§11.2):
 *
 *   volume     = min(completed / 5, 1)        — five finishes = full marks
 *   onTimeRate = onTime / completed           — of what you finished
 *   score      = round(100 × (0.5 × volume + 0.5 × onTimeRate))
 *
 * It rewards finishing things and finishing them before their deadline.
 * Deferrals and extensions are shown as information, not punished (§11.3).
 */
import { addDays, formatISO, isSameDay, parseISO, startOfWeek } from 'date-fns';
import type { Task, WeeklyScoreEntry } from '../types';

/** ISO date (yyyy-MM-dd) of the Monday starting the week containing `date`. */
export function weekStartOf(date: Date): string {
  return formatISO(startOfWeek(date, { weekStartsOn: 1 }), { representation: 'date' });
}

/** Full-marks completion volume (documented in the score formula). */
export const FULL_MARKS_COMPLETIONS = 5;

export function scoreOf(completed: number, onTime: number): number {
  if (completed === 0) return 0;
  const volume = Math.min(completed / FULL_MARKS_COMPLETIONS, 1);
  const onTimeRate = onTime / completed;
  return Math.round(100 * (0.5 * volume + 0.5 * onTimeRate));
}

/** Compute one week's stats from the task list (§11.1). */
export function weeklyStats(tasks: Task[], weekStartIso: string): WeeklyScoreEntry {
  const weekStart = parseISO(weekStartIso);
  const weekEnd = addDays(weekStart, 7);

  const finished = tasks.filter((t) => {
    if (t.status !== 'completed' || !t.completedAt) return false;
    const at = parseISO(t.completedAt);
    return at >= weekStart && at < weekEnd;
  });

  let onTime = 0;
  let late = 0;
  let deadlineDay = 0;
  let focusMinutes = 0;
  let extensionsMinutes = 0;

  for (const t of finished) {
    const completedAt = parseISO(t.completedAt!);
    focusMinutes += t.elapsedMinutes;
    extensionsMinutes += t.extensionsMinutes;
    if (!t.doneByLatest || completedAt <= parseISO(t.doneByLatest)) onTime += 1;
    else late += 1;
    if (t.doneByLatest && isSameDay(completedAt, parseISO(t.doneByLatest))) deadlineDay += 1;
  }

  return {
    weekStart: weekStartIso,
    score: scoreOf(finished.length, onTime),
    completed: finished.length,
    onTime,
    late,
    deadlineDay,
    focusMinutes: Math.round(focusMinutes),
    extensionsMinutes: Math.round(extensionsMinutes),
  };
}

/** Insert/refresh one week in the history, newest last, capped (§11.2). */
export function upsertWeek(
  history: WeeklyScoreEntry[],
  entry: WeeklyScoreEntry,
  keep = 26,
): WeeklyScoreEntry[] {
  const rest = history.filter((h) => h.weekStart !== entry.weekStart);
  return [...rest, entry].sort((a, b) => a.weekStart.localeCompare(b.weekStart)).slice(-keep);
}

/** A gentle, specific one-liner for the review (§11.3 — never shaming). */
export function encouragement(entry: WeeklyScoreEntry): string {
  if (entry.completed === 0) {
    return 'Nothing finished yet this week — one small task is a great way in.';
  }
  if (entry.late > entry.onTime) {
    return 'A few deadlines slipped past — shorter durations or earlier slots usually help.';
  }
  if (entry.deadlineDay > entry.completed / 2) {
    return 'Lots of deadline-day finishes — they still count! Scheduling a day earlier buys breathing room.';
  }
  return 'Nice work — most of what you finished landed on time.';
}
