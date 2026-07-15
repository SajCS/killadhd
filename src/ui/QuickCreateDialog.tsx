/**
 * Create-from-slot dialog (DESIGN_V2 §4.2): clicking an empty calendar slot
 * opens this, pre-filled with the slot's start and a one-slot duration. The
 * user can adjust the duration, change the start, and always sees the
 * derived end (start + duration — never typed, §7.3).
 */
import { useState } from 'react';
import { addMinutes, differenceInMinutes, format, parseISO } from 'date-fns';
import { defaultDeadline, requiresDeadline } from '../logic/deadline';
import { SLOT_MINUTES } from '../logic/time';
import { useTaskStore } from '../stores/taskStore';
import type { Quadrant } from '../types';
import { DeadlineField } from './DeadlineField';
import { DurationInput } from './DurationInput';
import { QUADRANT_META, QUADRANTS } from './quadrant';
import { requestPlaceAt } from './scheduleActions';

interface QuickCreateDialogProps {
  /** ISO start the user clicked. */
  startIso: string;
  onClose(): void;
}

const toLocalInput = (iso: string) => format(parseISO(iso), "yyyy-MM-dd'T'HH:mm");

export function QuickCreateDialog({ startIso, onClose }: QuickCreateDialogProps) {
  const addTask = useTaskStore((s) => s.addTask);
  const dayEndsAt = useTaskStore((s) => s.settings.dayEndsAt);
  const [title, setTitle] = useState('');
  const [duration, setDuration] = useState(SLOT_MINUTES);
  const [quadrant, setQuadrant] = useState<Quadrant>('urgent-important');
  const [start, setStart] = useState(toLocalInput(startIso));
  const [deadline, setDeadline] = useState('');

  const startDate = start ? new Date(start) : null;
  const end = startDate ? addMinutes(startDate, duration) : null;

  async function save() {
    const trimmed = title.trim();
    if (!trimmed || !startDate) return;
    // §7.1: non-Whenever tasks always get a deadline (default: end of day).
    const derived = !deadline && requiresDeadline(quadrant);
    const doneByLatest = deadline
      ? new Date(deadline).toISOString()
      : derived
        ? defaultDeadline(startDate.toISOString(), dayEndsAt, new Date())
        : undefined;
    const task = await addTask({
      title: trimmed,
      durationMinutes: duration,
      quadrant,
      doneByLatest,
      deadlineDerived: derived,
    });
    onClose();
    requestPlaceAt(task.id, startDate.toISOString());
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="New task"
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/70"
      onClick={onClose}
    >
      <form
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
        className="w-full max-w-md space-y-3 rounded-2xl border border-edge bg-panel p-6 shadow-2xl"
      >
        <h2 className="text-lg font-semibold text-body">New task</h2>

        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="What needs doing?"
          aria-label="Task title"
          autoFocus
          className="w-full rounded-lg border border-edge bg-field px-3 py-2 text-sm text-body outline-none focus:border-edge-strong"
        />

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

        <label className="flex items-center gap-3 text-xs text-faint">
          <span className="w-16 shrink-0">starts</span>
          <input
            type="datetime-local"
            value={start}
            onChange={(e) => setStart(e.target.value)}
            className="rounded-lg border border-edge bg-field px-2 py-1.5 text-sm text-body outline-none focus:border-edge-strong"
          />
        </label>

        <div className="flex items-center gap-3">
          <span className="w-16 shrink-0 text-xs text-faint">duration</span>
          <DurationInput value={duration} onChange={setDuration} />
        </div>

        <label className="flex items-center gap-3 text-xs text-faint">
          <span className="w-16 shrink-0">ends</span>
          <input
            type="datetime-local"
            aria-label="End time"
            value={end ? format(end, "yyyy-MM-dd'T'HH:mm") : ''}
            onChange={(e) => {
              // §7.3: start+end is also fine — duration follows (end derived
              // and typed end stay consistent).
              if (!e.target.value || !startDate) return;
              const minutes = differenceInMinutes(new Date(e.target.value), startDate);
              if (minutes > 0) setDuration(minutes); // exact — §4
            }}
            className="rounded-lg border border-edge bg-field px-2 py-1.5 text-sm text-body outline-none focus:border-edge-strong"
          />
          <span>= start + duration</span>
        </label>

        <DeadlineField value={deadline} onChange={setDeadline} required={requiresDeadline(quadrant)} />

        <div className="flex gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-xl border border-edge py-2 text-sm text-muted transition hover:bg-raised"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!title.trim() || !startDate}
            className="flex-1 rounded-xl bg-primary py-2 text-sm font-medium text-primary-contrast transition hover:opacity-90 disabled:opacity-40"
          >
            Add & schedule
          </button>
        </div>
      </form>
    </div>
  );
}
