/**
 * Task creation with embedded scheduling (DESIGN_CALENDAR.md §3): title,
 * duration, quadrant, an optional start chosen on a mini day/time picker,
 * optional done-by deadline, notes. No start → the task lands in the
 * backlog, ready to drag onto the calendar or Start now.
 */
import { useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { addDays, format, formatISO, isSameDay, parseISO, set, startOfDay } from 'date-fns';
import { activeBusyBlocks } from '../calendarSync/googleBusy';
import { defaultDeadline, requiresDeadline } from '../logic/deadline';
import { freeSlots } from '../logic/freeSlots';
import { snapToNextSlot, SLOT_MINUTES } from '../logic/time';
import { useTaskStore } from '../stores/taskStore';
import type { Quadrant } from '../types';
import { DeadlineField } from './DeadlineField';
import { DurationInput } from './DurationInput';
import { QUADRANT_META, QUADRANTS } from './quadrant';
import { requestPlaceAt, requestStartNow } from './scheduleActions';
import { useScheduleDialog } from './ScheduleTaskDialog';

/** The pickable days: today plus the next six. */
function pickerDays(now: Date): Date[] {
  return Array.from({ length: 7 }, (_, i) => addDays(startOfDay(now), i));
}

/** Slot-granularity times between the day window bounds (from now, if today). */
function pickerTimes(day: Date, now: Date, dayStartsAt: string, dayEndsAt: string): Date[] {
  const [sh, sm] = dayStartsAt.split(':').map(Number);
  const [eh, em] = dayEndsAt.split(':').map(Number);
  let cursor = set(day, { hours: sh, minutes: sm, seconds: 0, milliseconds: 0 });
  const end = set(day, { hours: eh, minutes: em, seconds: 0, milliseconds: 0 });
  if (isSameDay(day, now) && cursor < now) cursor = snapToNextSlot(now);

  const times: Date[] = [];
  while (cursor < end && times.length < 300) {
    times.push(cursor);
    cursor = new Date(cursor.getTime() + SLOT_MINUTES * 60_000);
  }
  return times;
}

export function TaskForm() {
  const addTask = useTaskStore((s) => s.addTask);
  const tasks = useTaskStore((s) => s.tasks);
  const dayStartsAt = useTaskStore((s) => s.settings.dayStartsAt);
  const dayEndsAt = useTaskStore((s) => s.settings.dayEndsAt);

  const [title, setTitle] = useState('');
  const [duration, setDuration] = useState(30);
  const [quadrant, setQuadrant] = useState<Quadrant>('urgent-important');
  const [notes, setNotes] = useState('');
  const [doneBy, setDoneBy] = useState('');
  const [scheduling, setScheduling] = useState(false);
  const [startDayIso, setStartDayIso] = useState<string | null>(null);
  const [startTimeIso, setStartTimeIso] = useState<string | null>(null);

  const now = new Date();
  const todayKey = now.toDateString(); // recompute pickers when the date flips
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const days = useMemo(() => pickerDays(new Date()), [todayKey]);
  const times = useMemo(
    () =>
      startDayIso ? pickerTimes(parseISO(startDayIso), new Date(), dayStartsAt, dayEndsAt) : [],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [startDayIso, dayStartsAt, dayEndsAt, todayKey],
  );

  function reset() {
    setTitle('');
    setNotes('');
    setDoneBy('');
    setScheduling(false);
    setStartDayIso(null);
    setStartTimeIso(null);
  }

  async function create(): Promise<string | null> {
    const trimmed = title.trim();
    if (!trimmed || duration <= 0) return null;
    // §7.1: every category except Whenever needs a deadline; unset ones
    // default to the end of the task's day (chosen start day, else today).
    const derived = !doneBy && requiresDeadline(quadrant);
    const deadline = doneBy
      ? new Date(doneBy).toISOString()
      : derived
        ? defaultDeadline(startTimeIso ?? undefined, dayEndsAt, new Date())
        : undefined;
    const task = await addTask({
      title: trimmed,
      notes: notes.trim() || undefined,
      durationMinutes: duration,
      quadrant,
      doneByLatest: deadline,
      deadlineDerived: derived,
    });
    return task.id;
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const start = startTimeIso; // capture before reset
    const id = await create();
    if (!id) return;
    reset();
    // Chosen slot → place it (end is derived; conflicts prompt, §4).
    if (start) requestPlaceAt(id, start);
  }

  async function onStartNow() {
    const id = await create();
    if (!id) return;
    reset();
    requestStartNow(id);
  }

  // §3 (v3): "Schedule" — create, then pick a start in the schedule dialog.
  async function onSchedule() {
    const id = await create();
    if (!id) return;
    reset();
    useScheduleDialog.getState().open(id);
  }

  // §3 (v3): "Done" — had a spare moment and already did it; record it now.
  async function onDone() {
    const id = await create();
    if (!id) return;
    reset();
    await useTaskStore.getState().completeNow(id);
  }

  const canSubmit = title.trim().length > 0 && duration > 0;

  return (
    <form onSubmit={onSubmit} className="space-y-3 rounded-xl border border-edge bg-panel p-4">
      <div className="flex gap-2">
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="What needs doing?"
          aria-label="Task title"
          className="min-w-0 flex-1 rounded-lg border border-edge bg-field px-3 py-2 text-sm text-body outline-none focus:border-edge-strong"
        />
        <DurationInput value={duration} onChange={setDuration} />
      </div>

      <div className="flex flex-wrap gap-1.5">
        {QUADRANTS.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => setQuadrant(q)}
            title={QUADRANT_META[q].help}
            className={`rounded-full border px-2.5 py-1 text-xs transition ${QUADRANT_META[q].badge} ${
              quadrant === q ? 'ring-2 ring-edge-strong' : 'opacity-60 hover:opacity-100'
            }`}
          >
            {QUADRANT_META[q].label}
          </button>
        ))}
      </div>

      {/* Embedded mini calendar / time picker (§3). */}
      <div className="rounded-lg border border-edge bg-field p-2.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-muted">
            {startTimeIso
              ? `Starts ${format(parseISO(startTimeIso), 'EEE d MMM, h:mmaaa')}`
              : 'No start time — goes to the backlog'}
          </span>
          <button
            type="button"
            onClick={() => {
              if (scheduling) {
                setStartDayIso(null);
                setStartTimeIso(null);
              }
              setScheduling(!scheduling);
            }}
            className="rounded-md border border-edge px-2 py-1 text-xs text-muted transition hover:bg-raised hover:text-body"
          >
            {scheduling ? 'Clear start' : 'Pick a start…'}
          </button>
        </div>

        {scheduling && (
          <div className="mt-2 space-y-2">
            <div className="flex flex-wrap gap-1" role="group" aria-label="Start day">
              {days.map((d) => {
                const dIso = formatISO(d);
                const selected = startDayIso === dIso;
                return (
                  <button
                    key={dIso}
                    type="button"
                    onClick={() => {
                      setStartDayIso(dIso);
                      setStartTimeIso(null);
                    }}
                    className={`rounded-md border px-2 py-1 text-xs transition ${
                      selected
                        ? 'border-edge-strong bg-raised text-body'
                        : 'border-edge text-muted hover:bg-raised'
                    }`}
                  >
                    {isSameDay(d, now) ? 'Today' : format(d, 'EEE d')}
                  </button>
                );
              })}
            </div>

            {startDayIso && (
              <div className="flex flex-wrap items-center gap-1" aria-label="Suggested free slots">
                <span className="text-[10px] uppercase tracking-wider text-faint">free slots</span>
                {freeSlots(
                  tasks,
                  parseISO(startDayIso),
                  duration,
                  { dayStartsAt, dayEndsAt, busyBlocks: activeBusyBlocks() },
                  { now: new Date(), maxTotal: 4 },
                ).map((slot) => {
                  const slotIso = formatISO(slot.start);
                  return (
                    <button
                      key={slotIso}
                      type="button"
                      onClick={() => setStartTimeIso(slotIso)}
                      className={`rounded-md border px-2 py-0.5 text-xs transition ${
                        startTimeIso === slotIso
                          ? 'border-edge-strong bg-raised text-body'
                          : 'border-edge text-muted hover:bg-raised'
                      }`}
                    >
                      {format(slot.start, 'h:mm')}–{format(slot.end, 'h:mmaaa')}
                    </button>
                  );
                })}
              </div>
            )}

            {startDayIso && (
              <select
                aria-label="Start time"
                value={startTimeIso ?? ''}
                onChange={(e) => setStartTimeIso(e.target.value || null)}
                className="w-full rounded-md border border-edge bg-field px-2 py-1.5 text-sm text-body outline-none focus:border-edge-strong"
              >
                <option value="">Pick a time…</option>
                {times.map((t) => (
                  <option key={t.getTime()} value={formatISO(t)}>
                    {format(t, 'h:mmaaa')}
                  </option>
                ))}
              </select>
            )}
          </div>
        )}
      </div>

      <input
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        placeholder="Notes (optional)"
        aria-label="Notes"
        className="w-full rounded-lg border border-edge bg-field px-3 py-2 text-sm text-body outline-none focus:border-edge-strong"
      />

      <DeadlineField value={doneBy} onChange={setDoneBy} required={requiresDeadline(quadrant)} />

      <div className="flex gap-2">
        <button
          type="submit"
          disabled={!canSubmit}
          className="flex-1 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-contrast transition hover:opacity-90 disabled:opacity-40"
        >
          {startTimeIso ? 'Add & schedule' : 'Add to backlog'}
        </button>
        <button
          type="button"
          onClick={() => void onStartNow()}
          disabled={!canSubmit}
          title="Create the task and start its timer right now"
          className="rounded-lg border border-edge px-4 py-2 text-sm font-medium text-body transition hover:bg-raised disabled:opacity-40"
        >
          Start now
        </button>
        <button
          type="button"
          onClick={() => void onSchedule()}
          disabled={!canSubmit}
          title="Create the task and pick a start time"
          className="rounded-lg border border-edge px-4 py-2 text-sm font-medium text-body transition hover:bg-raised disabled:opacity-40"
        >
          Schedule…
        </button>
        <button
          type="button"
          onClick={() => void onDone()}
          disabled={!canSubmit}
          title="Already did it? Record it as done — no timer"
          className="rounded-lg border border-edge px-4 py-2 text-sm font-medium text-body transition hover:bg-raised disabled:opacity-40"
        >
          Done ✓
        </button>
      </div>
    </form>
  );
}
