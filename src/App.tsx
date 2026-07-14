import { useEffect, useState } from 'react';
import { isTauri } from '@tauri-apps/api/core';
import { startAlarm, stopAlarm } from './audio/alarm';
import { useTaskStore } from './stores/taskStore';
import { useTimerStore } from './stores/timerStore';
import { ActiveTaskPanel } from './ui/ActiveTaskPanel';
import { CalendarView } from './ui/CalendarView';
import { ConfirmMoveDialog } from './ui/ConfirmMoveDialog';
import { DeadlineConflictDialog } from './ui/DeadlineConflictDialog';
import { UndoBar } from './ui/UndoBar';
import { EnforcementDialog } from './ui/EnforcementDialog';
import { GuidanceFooter } from './ui/GuidanceFooter';
import { ProgressView } from './ui/ProgressView';
import { SuggestionsDialog } from './ui/SuggestionsDialog';
import { ScheduleTaskDialog } from './ui/ScheduleTaskDialog';
import { TaskDetailDialog } from './ui/TaskDetailDialog';
import { TaskForm } from './ui/TaskForm';
import { TaskList } from './ui/TaskList';
import { UpdateDialog } from './ui/UpdateDialog';
import { applyTheme, THEME_CYCLE, THEME_LABEL, watchSystemTheme } from './ui/theme';
import { useUpdateStore } from './stores/updateStore';
import { FEATURES } from './featureFlags';
import { useConfirmStore } from './stores/confirmStore';
import { requestStartNow } from './ui/scheduleActions';
import { upsertWeek, weeklyStats, weekStartOf } from './logic/progress';
import { byPlanOrder } from './logic/scheduler';
import { emitWidgetState, listenDataChanged, listenStartTask, listenTimerCommand, showWidget } from './widget/widgetSync';
import { trackerTooltip, useTrackerStore } from './widget/trackerStore';
import { WebTrackerPortal } from './widget/WebTrackerPortal';

/** Bring the main window in front of everything when a decision is due. */
async function demandAttention() {
  if (!isTauri()) return;
  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  const win = getCurrentWindow();
  await win.unminimize();
  await win.show();
  await win.setFocus();
}

const ESCALATION_CHECK_MS = 15 * 60_000;

function App() {
  const { hydrate, loaded, runEscalation, saveSettings } = useTaskStore();
  const [view, setView] = useState<'list' | 'calendar' | 'progress'>('list');
  const trackerOpen = useTrackerStore((s) => s.open);
  const toggleTracker = useTrackerStore((s) => s.toggle);
  const tasks = useTaskStore((s) => s.tasks);
  const settings = useTaskStore((s) => s.settings);
  const phase = useTimerStore((s) => s.phase);
  const tick = useTimerStore((s) => s.tick);
  const activeTaskId = useTimerStore((s) => s.activeTaskId);
  const remainingMs = useTimerStore((s) => s.remainingMs);

  useEffect(() => {
    // Restore any persisted timer once tasks are loaded (§9.4).
    void hydrate().then(() => useTimerStore.getState().restore());
  }, [hydrate]);

  // Weekly score history (§11.2): keep the running week's entry fresh so
  // past weeks are there to look back on. Hourly is plenty.
  useEffect(() => {
    if (!loaded || !FEATURES.progress) return;
    const record = () => {
      const { tasks: all, settings: s, saveSettings: save } = useTaskStore.getState();
      const entry = weeklyStats(all, weekStartOf(new Date()));
      const history = upsertWeek(s.scoreHistory, entry);
      if (JSON.stringify(history) !== JSON.stringify(s.scoreHistory)) {
        void save({ scoreHistory: history });
      }
    };
    record();
    const id = setInterval(record, 60 * 60_000);
    return () => clearInterval(id);
  }, [loaded]);

  // Auto-update (DESIGN_V2 §1): check on launch and every 4 hours.
  useEffect(() => {
    if (!loaded) return;
    const check = () => void useUpdateStore.getState().check();
    check();
    const id = setInterval(check, 4 * 60 * 60_000);
    return () => clearInterval(id);
  }, [loaded]);

  // Theme (§7): apply the persisted choice and follow the OS in system mode.
  useEffect(() => {
    if (!loaded) return;
    applyTheme(settings.theme);
    return watchSystemTheme(() => useTaskStore.getState().settings.theme);
  }, [loaded, settings.theme]);

  // Drive the enforcement loop off wall-clock time twice a second.
  useEffect(() => {
    const id = setInterval(() => void tick(), 500);
    return () => clearInterval(id);
  }, [tick]);

  // Priority escalation (§7.5): every 15 minutes and whenever the app
  // regains focus.
  useEffect(() => {
    const id = setInterval(() => void runEscalation(), ESCALATION_CHECK_MS);
    const onFocus = () => void runEscalation();
    window.addEventListener('focus', onFocus);
    return () => {
      clearInterval(id);
      window.removeEventListener('focus', onFocus);
    };
  }, [runEscalation]);

  // Alarm rings (and the window surfaces) for as long as a decision is due.
  useEffect(() => {
    if (phase === 'expired') {
      startAlarm();
      void demandAttention();
      return stopAlarm;
    }
    stopAlarm();
  }, [phase]);

  // Widget-made edits (native window has its own store copy) → re-read.
  useEffect(() => {
    const stop = listenDataChanged(() => void useTaskStore.getState().hydrate());
    return () => void stop.then((un) => un());
  }, []);

  // Pause/Resume/Reset from the native widget (§3/§5 v5) — the timer only
  // runs here. Reset confirms here too (the collapsed widget is too small
  // for a dialog), surfacing this window for the decision.
  useEffect(() => {
    const stop = listenTimerCommand((command) => {
      const timer = useTimerStore.getState();
      if (command.cmd === 'pause') void timer.stop();
      else if (command.cmd === 'resume') requestStartNow(command.taskId);
      else if (command.cmd === 'reset') {
        useConfirmStore.getState().ask({
          title: 'Reset the timer?',
          body: 'Elapsed time and extensions for this session are cleared. The task itself is kept.',
          moves: [],
          deadlineConflicts: [],
          confirmLabel: 'Reset timer',
          onConfirm: () => useTimerStore.getState().resetActive(),
        });
        void demandAttention();
      }
    });
    return () => void stop.then((un) => un());
  }, []);

  // Start requested from the native widget (§3.3 v4): run the normal
  // Start-now flow here — the timer only ever lives in this window. If it
  // needs a confirmation, surface this window so the dialog is seen.
  useEffect(() => {
    const stop = listenStartTask((taskId) => {
      requestStartNow(taskId);
      if (useConfirmStore.getState().request) void demandAttention();
    });
    return () => void stop.then((un) => un());
  }, []);

  // Feed the CurrentTaskView widget (Phase 3) and surface it while working.
  useEffect(() => {
    const current = tasks.find((t) => t.id === activeTaskId);
    const openToday = tasks
      .filter((t) => t.status === 'pending' && t.id !== activeTaskId)
      .sort(
        (a, b) =>
          (a.scheduledStart ?? '9999').localeCompare(b.scheduledStart ?? '9999') ||
          byPlanOrder(a, b),
      );
    const upNext = openToday[0];

    void emitWidgetState({
      phase,
      currentTaskId: current?.id ?? null,
      currentTitle: current?.title ?? null,
      currentQuadrant: current?.quadrant ?? null,
      remainingMs,
      totalMs: current ? (current.durationMinutes + current.extensionsMinutes) * 60_000 : 0,
      nextTitle: upNext?.title ?? null,
      nextStart: upNext?.scheduledStart ?? null,
      nextDurationMinutes: upNext?.durationMinutes ?? null,
      remainingTitles: openToday.slice(0, 5).map((t) => t.title),
      pinned: settings.widgetPinned,
    });
  }, [tasks, phase, activeTaskId, remainingMs, settings.widgetPinned]);

  // The tracker appears when work starts (desktop); keep the button in sync
  // with the real window state on both platforms.
  useEffect(() => {
    if (phase === 'running') void showWidget();
    void useTrackerStore.getState().sync();
  }, [phase]);

  return (
    <main className="min-h-screen bg-surface text-body">
      <div
        className={`mx-auto space-y-4 px-4 py-6 ${view === 'calendar' ? 'max-w-5xl' : 'max-w-2xl'}`}
      >
        <header className="flex items-baseline justify-between">
          <h1 className="text-lg font-semibold tracking-tight">KillADHD</h1>
          <div className="flex items-center gap-3">
            <label className="flex items-center gap-1.5 text-xs text-faint">
              day
              <input
                type="time"
                value={settings.dayStartsAt}
                onChange={(e) => {
                  if (!e.target.value) return;
                  void saveSettings({ dayStartsAt: e.target.value });
                }}
                className="rounded-md border border-edge bg-field px-1.5 py-1 text-xs text-muted outline-none focus:border-edge-strong [color-scheme:light] dark:[color-scheme:dark]"
                title="Start of your day — roll-over lands here tomorrow"
              />
              –
              <input
                type="time"
                value={settings.dayEndsAt}
                onChange={(e) => {
                  if (!e.target.value) return;
                  void saveSettings({ dayEndsAt: e.target.value });
                }}
                className="rounded-md border border-edge bg-field px-1.5 py-1 text-xs text-muted outline-none focus:border-edge-strong [color-scheme:light] dark:[color-scheme:dark]"
                title="End-of-day boundary — overflow rolls to tomorrow"
              />
            </label>
            <button
              onClick={() => void saveSettings({ theme: THEME_CYCLE[settings.theme] })}
              className="rounded-md border border-edge px-2 py-1 text-xs text-muted transition hover:bg-raised hover:text-body"
              title="Switch between light, dark, and follow-the-OS themes"
            >
              {THEME_LABEL[settings.theme]}
            </button>
            {/* Fixed-footprint icon button (§2.2): the label lives in the
                tooltip/aria-label so state changes never reflow the header. */}
            <button
              onClick={() => void toggleTracker()}
              aria-label={trackerOpen ? 'Unpin Tracker' : 'Pin Tracker to Screen'}
              aria-pressed={trackerOpen}
              className={`h-7 w-8 shrink-0 rounded-md border text-sm leading-none transition ${
                trackerOpen
                  ? 'border-amber-500/60 bg-amber-500/15'
                  : 'border-edge hover:bg-raised'
              }`}
              title={trackerTooltip(trackerOpen)}
            >
              📌
            </button>
            <span className="text-xs text-faint">local · enforcing · yours</span>
          </div>
        </header>

        <ActiveTaskPanel />
        <UndoBar />

        <div role="tablist" aria-label="View" className="flex gap-1">
          {(FEATURES.progress
            ? (['list', 'calendar', 'progress'] as const)
            : (['list', 'calendar'] as const)
          ).map((v) => (
            <button
              key={v}
              role="tab"
              aria-selected={view === v}
              onClick={() => setView(v)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
                view === v
                  ? 'bg-primary text-primary-contrast'
                  : 'border border-edge text-muted hover:bg-raised hover:text-body'
              }`}
            >
              {v === 'list' ? 'List' : v === 'calendar' ? 'Calendar' : 'Progress'}
            </button>
          ))}
        </div>

        {view === 'list' && <TaskForm />}
        {loaded ? (
          view === 'list' ? (
            <TaskList />
          ) : view === 'calendar' ? (
            <CalendarView />
          ) : (
            <ProgressView />
          )
        ) : (
          <p className="py-6 text-center text-sm text-faint">Loading…</p>
        )}

        <GuidanceFooter />
      </div>

      <SuggestionsDialog />
      <DeadlineConflictDialog />
      <ConfirmMoveDialog />
      <TaskDetailDialog />
      <ScheduleTaskDialog />
      <UpdateDialog />
      <EnforcementDialog />
      {!isTauri() && <WebTrackerPortal />}
    </main>
  );
}

export default App;
