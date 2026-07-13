/**
 * Deadline entry (DESIGN_V2 §7.1/§7.2): quick presets plus a custom picker.
 * Required for every category except Whenever — when left empty the task
 * defaults to the end of its day, which the caller applies on save.
 */
import { format, parseISO } from 'date-fns';
import { DEADLINE_PRESETS, presetDeadline } from '../logic/deadline';
import { useTaskStore } from '../stores/taskStore';

interface DeadlineFieldProps {
  /** Local datetime-local string ("yyyy-MM-ddTHH:mm") or ''. */
  value: string;
  onChange(value: string): void;
  /** Whether this task's category requires a deadline. */
  required: boolean;
}

const toLocal = (iso: string) => format(parseISO(iso), "yyyy-MM-dd'T'HH:mm");

export function DeadlineField({ value, onChange, required }: DeadlineFieldProps) {
  const dayEndsAt = useTaskStore((s) => s.settings.dayEndsAt);

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-1">
        <span className="text-xs text-faint">deadline</span>
        {DEADLINE_PRESETS.map((p) => {
          const presetValue = toLocal(presetDeadline(p.days, dayEndsAt, new Date()));
          const selected = value === presetValue;
          return (
            <button
              key={p.label}
              type="button"
              onClick={() => onChange(selected ? '' : presetValue)}
              className={`rounded-md border px-2 py-0.5 text-xs transition ${
                selected
                  ? 'border-edge-strong bg-raised text-body'
                  : 'border-edge text-muted hover:bg-raised'
              }`}
            >
              {p.label}
            </button>
          );
        })}
        <input
          type="datetime-local"
          aria-label="Deadline"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="rounded-lg border border-edge bg-field px-2 py-1 text-sm text-body outline-none focus:border-edge-strong"
        />
      </div>
      {required && !value && (
        <p className="text-[11px] text-faint">
          No deadline picked — it will default to the end of the task's day.
        </p>
      )}
    </div>
  );
}
