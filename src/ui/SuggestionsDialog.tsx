/**
 * Accept/adjust surface for the greedy planner (DESIGN.md §7.6). A banner
 * appears when the day is over-full; the dialog shows what fits, proposes
 * deferrals (each one can be unticked — that's the "adjust"), and flags
 * unresolvable conflicts. Nothing is ever applied without the user accepting.
 */
import { useMemo, useState } from 'react';
import { useTaskStore } from '../stores/taskStore';
import { useTimerStore } from '../stores/timerStore';
import { suggestPlan } from '../logic/suggestions';
import { formatMinutes, QUADRANT_META } from './quadrant';
import type { Task } from '../types';

function Row({ task, right }: { task: Task; right?: React.ReactNode }) {
  return (
    <li className="flex items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2">
      <span className={`h-2 w-2 shrink-0 rounded-full ${QUADRANT_META[task.quadrant].dot}`} />
      <p className="min-w-0 flex-1 truncate text-sm text-zinc-200">{task.title}</p>
      <span className="text-xs text-zinc-500">{formatMinutes(task.durationMinutes)}</span>
      {right}
    </li>
  );
}

export function SuggestionsDialog() {
  const tasks = useTaskStore((s) => s.tasks);
  const dayEndsAt = useTaskStore((s) => s.settings.dayEndsAt);
  const dayStartsAt = useTaskStore((s) => s.settings.dayStartsAt);
  const deferTask = useTaskStore((s) => s.deferTask);
  const timerPhase = useTimerStore((s) => s.phase);

  const [open, setOpen] = useState(false);
  const [dismissed, setDismissed] = useState('');
  const [unticked, setUnticked] = useState<Set<string>>(new Set());

  const plan = useMemo(
    () => suggestPlan(tasks, new Date(), dayEndsAt, dayStartsAt),
    [tasks, dayEndsAt, dayStartsAt],
  );
  const signature = [...plan.defer, ...plan.conflicts].map((t) => t.id).join('|');

  if (plan.everythingFits || timerPhase === 'expired') return null;

  if (!open) {
    if (signature === dismissed) return null;
    return (
      <div className="fixed inset-x-0 bottom-4 z-30 mx-auto flex w-full max-w-md items-center gap-3 rounded-xl border border-blue-500/40 bg-zinc-900 px-4 py-3 shadow-xl">
        <p className="min-w-0 flex-1 text-sm text-zinc-300">
          Your day is over-full — {plan.defer.length + plan.conflicts.length} task
          {plan.defer.length + plan.conflicts.length === 1 ? '' : 's'} won't fit before{' '}
          {dayEndsAt}.
        </p>
        <button
          onClick={() => {
            setUnticked(new Set());
            setOpen(true);
          }}
          className="shrink-0 rounded-lg bg-blue-500 px-3 py-1.5 text-xs font-medium text-blue-950 transition hover:bg-blue-400"
        >
          Suggestions
        </button>
        <button
          onClick={() => setDismissed(signature)}
          className="shrink-0 rounded-lg px-2 py-1.5 text-xs text-zinc-500 transition hover:text-zinc-300"
        >
          Ignore
        </button>
      </div>
    );
  }

  const toggle = (id: string) =>
    setUnticked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  async function accept() {
    for (const t of plan.defer) {
      if (!unticked.has(t.id)) await deferTask(t.id);
    }
    setOpen(false);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Day plan suggestions"
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/70"
    >
      <div className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-blue-500/40 bg-zinc-900 p-6 shadow-2xl">
        <p className="text-xs font-semibold uppercase tracking-widest text-blue-400">
          Suggested plan
        </p>
        <h2 className="mt-1 text-lg font-semibold text-zinc-50">
          {formatMinutes(plan.availableMinutes)} left before {dayEndsAt}
        </h2>

        {plan.keep.length > 0 && (
          <section className="mt-4">
            <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-500">
              Keep today
            </h3>
            <ul className="space-y-1.5">
              {plan.keep.map((t) => (
                <Row key={t.id} task={t} />
              ))}
            </ul>
          </section>
        )}

        {plan.defer.length > 0 && (
          <section className="mt-4">
            <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-500">
              Defer to tomorrow (untick to keep)
            </h3>
            <ul className="space-y-1.5">
              {plan.defer.map((t) => (
                <Row
                  key={t.id}
                  task={t}
                  right={
                    <input
                      type="checkbox"
                      checked={!unticked.has(t.id)}
                      onChange={() => toggle(t.id)}
                      aria-label={`Defer ${t.title}`}
                      className="h-4 w-4 accent-blue-500"
                    />
                  }
                />
              ))}
            </ul>
          </section>
        )}

        {plan.conflicts.length > 0 && (
          <section className="mt-4">
            <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-red-400">
              Can't fit and can't wait — decide yourself
            </h3>
            <ul className="space-y-1.5">
              {plan.conflicts.map((t) => (
                <Row
                  key={t.id}
                  task={t}
                  right={<span className="text-[10px] font-semibold uppercase text-red-400">deadline</span>}
                />
              ))}
            </ul>
            <p className="mt-1.5 text-xs text-zinc-500">
              These would miss their deadline even tomorrow. Shorten, reprioritise, or accept the slip.
            </p>
          </section>
        )}

        <div className="mt-5 flex gap-2">
          <button
            onClick={() => void accept()}
            disabled={plan.defer.length === 0}
            className="flex-1 rounded-xl bg-blue-500 py-2.5 text-sm font-semibold text-blue-950 transition hover:bg-blue-400 disabled:opacity-40"
          >
            Accept plan
          </button>
          <button
            onClick={() => {
              setOpen(false);
              setDismissed(signature);
            }}
            className="rounded-xl border border-zinc-700 px-4 py-2.5 text-sm text-zinc-300 transition hover:bg-zinc-800"
          >
            Not now
          </button>
        </div>
      </div>
    </div>
  );
}
