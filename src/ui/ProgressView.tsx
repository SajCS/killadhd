/**
 * Progress Review (DESIGN_V2 §11): a weekly score with history, and three
 * small charts — completions, on-time vs late, and focus time — framed to
 * encourage, never to shame. Scoring is optional (§11.3).
 *
 * Chart colours are a CVD-validated palette (see index.css --chart-* tokens;
 * checked with the dataviz palette validator in both themes). Identity is
 * never colour-alone: every chart has direct labels and a text legend.
 */
import { useMemo } from 'react';
import { format, parseISO } from 'date-fns';
import { encouragement, weeklyStats, weekStartOf } from '../logic/progress';
import { useTaskStore } from '../stores/taskStore';
import type { WeeklyScoreEntry } from '../types';
import { formatDuration } from '../logic/time';

const CHART_H = 96;
const BAR_W = 34;
const GAP = 10;

interface Series {
  label: string;
  color: string; // CSS var reference
  value(entry: WeeklyScoreEntry): number;
}

/** Thin stacked bars with 2px surface gaps, direct labels, native tooltips. */
function WeekBars({ weeks, series, unit }: { weeks: WeeklyScoreEntry[]; series: Series[]; unit?: string }) {
  const totals = weeks.map((w) => series.reduce((sum, s) => sum + s.value(w), 0));
  const max = Math.max(...totals, 1);
  const width = weeks.length * (BAR_W + GAP);

  return (
    <svg
      width={width}
      height={CHART_H + 34}
      role="img"
      aria-label={series.map((s) => s.label).join(' vs ')}
      className="max-w-full"
    >
      {weeks.map((w, i) => {
        const x = i * (BAR_W + GAP);
        let y = CHART_H;
        const total = totals[i];
        return (
          <g key={w.weekStart}>
            <title>
              {`Week of ${format(parseISO(w.weekStart), 'd MMM')}: ${series
                .map((s) => `${s.value(w)} ${s.label}`)
                .join(', ')}`}
            </title>
            {series.map((s) => {
              const v = s.value(w);
              const h = (v / max) * (CHART_H - 14);
              y -= h;
              const seg = (
                <rect
                  key={s.label}
                  x={x}
                  y={y}
                  width={BAR_W}
                  height={Math.max(h - (v > 0 ? 2 : 0), 0)} /* 2px surface gap */
                  rx={3}
                  fill={s.color}
                />
              );
              return seg;
            })}
            {/* direct label: the total, in text ink (never series colour) */}
            <text
              x={x + BAR_W / 2}
              y={y - 4}
              textAnchor="middle"
              className="fill-current text-[10px] text-muted"
            >
              {total > 0 ? `${total}${unit ?? ''}` : ''}
            </text>
            <text
              x={x + BAR_W / 2}
              y={CHART_H + 14}
              textAnchor="middle"
              className="fill-current text-[9px] text-faint"
            >
              {format(parseISO(w.weekStart), 'd MMM')}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function Legend({ series }: { series: Series[] }) {
  if (series.length < 2) return null;
  return (
    <div className="flex gap-3 text-[11px] text-muted">
      {series.map((s) => (
        <span key={s.label} className="flex items-center gap-1">
          <span className="h-2 w-2 rounded-full" style={{ background: s.color }} />
          {s.label}
        </span>
      ))}
    </div>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-edge bg-panel p-4">
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-faint">{title}</h3>
      {children}
    </section>
  );
}

export function ProgressView() {
  const tasks = useTaskStore((s) => s.tasks);
  const settings = useTaskStore((s) => s.settings);
  const saveSettings = useTaskStore((s) => s.saveSettings);

  // History plus a live entry for the running week.
  const weeks = useMemo(() => {
    const current = weeklyStats(tasks, weekStartOf(new Date()));
    const past = settings.scoreHistory.filter((h) => h.weekStart !== current.weekStart);
    return [...past.slice(-5), current];
  }, [tasks, settings.scoreHistory]);

  const thisWeek = weeks[weeks.length - 1];
  const lastWeek = weeks.length > 1 ? weeks[weeks.length - 2] : null;
  const delta = lastWeek ? thisWeek.score - lastWeek.score : null;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-stretch gap-3">
        {settings.scoringEnabled && (
          <section className="min-w-40 flex-1 rounded-xl border border-edge bg-panel p-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-faint">
              This week's score
            </h3>
            <p className="mt-1 text-4xl font-semibold tabular-nums text-body">
              {thisWeek.completed > 0 ? thisWeek.score : '—'}
              {thisWeek.completed > 0 && <span className="text-base text-faint"> /100</span>}
            </p>
            {delta !== null && thisWeek.completed > 0 && (
              <p className="text-xs text-muted">
                {delta >= 0 ? '▲' : '▽'} {Math.abs(delta)} vs last week
              </p>
            )}
            <p
              className="mt-1 text-[11px] text-faint"
              title="score = 100 × (0.5 × min(completed/5, 1) + 0.5 × onTime/completed)"
            >
              Half for finishing (5/week = full marks), half for finishing on time.
            </p>
          </section>
        )}
        <section className="min-w-52 flex-[2] rounded-xl border border-edge bg-panel p-4">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-faint">This week</h3>
          <p className="mt-1 text-sm text-body">{encouragement(thisWeek)}</p>
          <p className="mt-2 text-xs text-muted">
            {thisWeek.completed} finished · {thisWeek.onTime} on time · {thisWeek.late} late ·{' '}
            {formatDuration(thisWeek.focusMinutes)} focused
            {thisWeek.extensionsMinutes > 0 &&
              ` · ${formatDuration(thisWeek.extensionsMinutes)} in extensions`}
          </p>
          <label className="mt-3 flex cursor-pointer items-center gap-1.5 text-[11px] text-faint">
            <input
              type="checkbox"
              checked={settings.scoringEnabled}
              onChange={(e) => void saveSettings({ scoringEnabled: e.target.checked })}
              className="h-3.5 w-3.5 accent-emerald-500"
            />
            show the weekly score (turn off if numbers stress you out — the charts stay)
          </label>
        </section>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Card title="Tasks completed">
          <WeekBars
            weeks={weeks}
            series={[{ label: 'completed', color: 'var(--chart-main)', value: (w) => w.completed }]}
          />
        </Card>
        <Card title="On time vs late">
          <WeekBars
            weeks={weeks}
            series={[
              { label: 'on time', color: 'var(--chart-good)', value: (w) => w.onTime },
              { label: 'late', color: 'var(--chart-late)', value: (w) => w.late },
            ]}
          />
          <Legend
            series={[
              { label: 'on time', color: 'var(--chart-good)', value: () => 0 },
              { label: 'late', color: 'var(--chart-late)', value: () => 0 },
            ]}
          />
        </Card>
        <Card title="Focus time (hours)">
          <WeekBars
            weeks={weeks}
            series={[
              {
                label: 'hours focused',
                color: 'var(--chart-main)',
                value: (w) => Math.round(w.focusMinutes / 60),
              },
            ]}
            unit="h"
          />
        </Card>
      </div>

      <p className="text-[11px] text-faint">
        Weekly scores are kept so you can look back; the running week updates live.
      </p>
    </div>
  );
}
