/**
 * Duration entry (DESIGN_CALENDAR.md §2.2; DESIGN_V3.md §4) as separate
 * hours + minutes fields. Plain text inputs holding what the user typed —
 * no padding, no masking, deletable to empty while editing.
 *
 * The user's value is honored EXACTLY (29 minutes stays 29) — 15-minute
 * alignment applies only to automated placement, never to typed durations.
 */
import { useRef, useState } from 'react';
import { formatDuration } from '../logic/time';

interface DurationInputProps {
  /** Committed duration in minutes. */
  value: number;
  onChange(minutes: number): void;
  disabled?: boolean;
}

const digitsOnly = (raw: string) => raw.replace(/\D/g, '');
/** Parse a field for display/commit; strips leading zeros via Number. */
const toInt = (raw: string) => (raw === '' ? 0 : Number(raw));

export function DurationInput({ value, onChange, disabled }: DurationInputProps) {
  // What the user is typing, kept verbatim (minus non-digits) until blur.
  const [hoursText, setHoursText] = useState(() => String(Math.floor(value / 60)));
  const [minutesText, setMinutesText] = useState(() => String(value % 60));
  const lastCommitted = useRef(value);
  const prevProp = useRef(value);

  // Re-sync only when the parent changes the value from outside (e.g. a form
  // reset) — never in response to the echo of our own onChange.
  if (value !== prevProp.current) {
    prevProp.current = value;
    if (value !== lastCommitted.current) {
      lastCommitted.current = value;
      setHoursText(String(Math.floor(value / 60)));
      setMinutesText(String(value % 60));
    }
  }

  function commit(nextHoursText: string, nextMinutesText: string) {
    // Exact as typed (§4); just never zero-length.
    const minutes = Math.max(toInt(nextHoursText) * 60 + toInt(nextMinutesText), 1);
    setHoursText(String(Math.floor(minutes / 60)));
    setMinutesText(String(minutes % 60));
    if (minutes !== lastCommitted.current) {
      lastCommitted.current = minutes;
      onChange(minutes);
    }
  }

  const fieldClass =
    'w-12 rounded-lg border border-edge bg-field px-2 py-2 text-right text-sm text-body outline-none focus:border-edge-strong disabled:opacity-40';

  return (
    <span className="flex items-center gap-1 text-sm text-muted">
      <input
        type="text"
        inputMode="numeric"
        aria-label="Duration hours"
        value={hoursText}
        disabled={disabled}
        onChange={(e) => setHoursText(digitsOnly(e.target.value))}
        onBlur={() => commit(hoursText, minutesText)}
        className={fieldClass}
      />
      h
      <input
        type="text"
        inputMode="numeric"
        aria-label="Duration minutes"
        value={minutesText}
        disabled={disabled}
        onChange={(e) => setMinutesText(digitsOnly(e.target.value))}
        onBlur={() => commit(hoursText, minutesText)}
        className={fieldClass}
      />
      m
      <span className="ml-1 text-xs text-faint" aria-hidden>
        = {formatDuration(value)}
      </span>
    </span>
  );
}
