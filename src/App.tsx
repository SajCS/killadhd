import { useEffect } from 'react';
import { isTauri } from '@tauri-apps/api/core';
import { startAlarm, stopAlarm } from './audio/alarm';
import { useTaskStore } from './stores/taskStore';
import { useTimerStore } from './stores/timerStore';
import { ActiveTaskPanel } from './ui/ActiveTaskPanel';
import { DeadlineConflictDialog } from './ui/DeadlineConflictDialog';
import { EnforcementDialog } from './ui/EnforcementDialog';
import { TaskForm } from './ui/TaskForm';
import { TaskList } from './ui/TaskList';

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
  const { hydrate, loaded, runEscalation } = useTaskStore();
  const phase = useTimerStore((s) => s.phase);
  const tick = useTimerStore((s) => s.tick);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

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

  return (
    <main className="min-h-screen bg-zinc-950 text-zinc-100">
      <div className="mx-auto max-w-2xl space-y-4 px-4 py-6">
        <header className="flex items-baseline justify-between">
          <h1 className="text-lg font-semibold tracking-tight">KillADHD</h1>
          <span className="text-xs text-zinc-600">local · enforcing · yours</span>
        </header>

        <ActiveTaskPanel />
        <TaskForm />
        {loaded ? (
          <TaskList />
        ) : (
          <p className="py-6 text-center text-sm text-zinc-600">Loading…</p>
        )}
      </div>

      <DeadlineConflictDialog />
      <EnforcementDialog />
    </main>
  );
}

export default App;
