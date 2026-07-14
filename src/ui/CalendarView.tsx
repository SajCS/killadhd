/**
 * Calendar view (DESIGN_CALENDAR.md §5): Day / Week / Month with 15-minute
 * slots, drag to move, resize to change duration, and an unscheduled backlog
 * that drags onto the grid. Strictly a view layer — every edit flows through
 * the scheduleActions orchestration (pure placement engine + confirm dialog).
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/daygrid';
import timeGridPlugin from '@fullcalendar/timegrid';
import interactionPlugin, { Draggable } from '@fullcalendar/interaction';
import type { EventInput } from '@fullcalendar/core';
import { addDays, differenceInMinutes, formatISO } from 'date-fns';
import { CalendarSyncSection } from '../calendarSync/CalendarSyncSection';
import { useCalendarSync } from '../calendarSync/syncStore';
import { backlogAgeDays, BACKLOG_SOFT_CAP, STALE_BACKLOG_DAYS, staleBacklogTasks } from '../logic/backlog';
import { freeSlots } from '../logic/freeSlots';
import { roundDuration, snapToNextSlot } from '../logic/time';
import { dayWindowOf, useTaskStore } from '../stores/taskStore';
import { useTimerStore } from '../stores/timerStore';
import type { Quadrant, Task } from '../types';
import { formatMinutes, QUADRANT_META } from './quadrant';
import { useDetailStore } from '../stores/detailStore';
import { QuickCreateDialog } from './QuickCreateDialog';
import { requestPlaceAt, requestResize, requestStartNow } from './scheduleActions';

/** Solid colours FullCalendar can use directly (Tailwind 500 shades). */
const QUADRANT_COLOR: Record<Quadrant, string> = {
  'urgent-important': '#ef4444',
  'noturgent-important': '#3b82f6',
  'urgent-notimportant': '#f59e0b',
  'noturgent-notimportant': '#71717a',
};

function taskToEvent(t: Task): EventInput {
  const classNames = ['ka-event'];
  if (t.status === 'completed') classNames.push('ka-completed');
  if (t.status === 'active') classNames.push('ka-active');
  if (t.escalated) classNames.push('ka-escalated');
  if (t.hasUnseenUpdate) classNames.push('ka-updated');
  if (t.allowOverlap) classNames.push('ka-overlap');

  return {
    id: t.id,
    title: t.escalated ? `⚡ ${t.title}` : t.title,
    start: t.scheduledStart,
    end: t.scheduledEnd,
    backgroundColor: QUADRANT_COLOR[t.quadrant],
    borderColor: QUADRANT_COLOR[t.quadrant],
    editable: t.status === 'pending',
    classNames,
  };
}

function BacklogItem({ task }: { task: Task }) {
  const meta = QUADRANT_META[task.quadrant];
  const ageDays = backlogAgeDays(task, new Date());
  const stale = ageDays >= STALE_BACKLOG_DAYS;
  return (
    <li
      data-task-id={task.id}
      className={`ka-backlog-item flex cursor-grab items-center gap-2 rounded-lg border bg-panel px-2.5 py-1.5 active:cursor-grabbing ${
        stale ? 'border-amber-500/50' : 'border-edge'
      }`}
      title={
        stale
          ? `${meta.label} — waiting ${ageDays} days. Give it a slot, start it, or let it go — all three count as a decision.`
          : `${meta.label} — drag onto the calendar, or use the buttons`
      }
    >
      <span className={`h-2 w-2 shrink-0 rounded-full ${meta.dot}`} />
      <span className="min-w-0 flex-1 truncate text-xs text-body">{task.title}</span>
      <span className="shrink-0 text-[10px] text-faint">{formatMinutes(task.durationMinutes)}</span>
      <button
        onClick={() => {
          // Keyboard-friendly alternative to dragging (§9.6): the earliest
          // free gap that fits (§8) — today, else tomorrow.
          const { tasks, settings } = useTaskStore.getState();
          const window = dayWindowOf(settings);
          const now = new Date();
          const [slot] =
            freeSlots(tasks, now, task.durationMinutes, window, { now, maxTotal: 1 }).length > 0
              ? freeSlots(tasks, now, task.durationMinutes, window, { now, maxTotal: 1 })
              : freeSlots(tasks, addDays(now, 1), task.durationMinutes, window, { maxTotal: 1 });
          if (slot) requestPlaceAt(task.id, formatISO(slot.start));
          else requestPlaceAt(task.id, formatISO(snapToNextSlot(now))); // over-full: place now, cascade asks
        }}
        className="shrink-0 rounded border border-edge px-1.5 py-0.5 text-[10px] text-muted transition hover:bg-raised hover:text-body"
        title="Schedule in the earliest free slot that fits"
      >
        Auto
      </button>
      <button
        onClick={() => requestStartNow(task.id)}
        className="shrink-0 rounded border border-edge px-1.5 py-0.5 text-[10px] text-muted transition hover:bg-raised hover:text-body"
        title="Start this task right now"
      >
        Now
      </button>
    </li>
  );
}

/** FullCalendar view names ↔ the persisted Settings.calendarView (§1 v5). */
const VIEW_TO_SETTING: Record<string, 'day' | 'week' | 'month'> = {
  timeGridDay: 'day',
  timeGridWeek: 'week',
  dayGridMonth: 'month',
};
const SETTING_TO_VIEW: Record<'day' | 'week' | 'month', string> = {
  day: 'timeGridDay',
  week: 'timeGridWeek',
  month: 'dayGridMonth',
};

export function CalendarView() {
  const tasks = useTaskStore((s) => s.tasks);
  const settings = useTaskStore((s) => s.settings);
  const saveSettings = useTaskStore((s) => s.saveSettings);
  const phase = useTimerStore((s) => s.phase);
  const backlogRef = useRef<HTMLUListElement>(null);
  const [createAt, setCreateAt] = useState<string | null>(null);

  const busyBlocks = useCalendarSync((s) => s.blocks);
  const events = useMemo(
    () => [
      ...tasks
        .filter((t) => t.scheduledStart && t.scheduledEnd && t.status !== 'deferred')
        .map(taskToEvent),
      // Google busy time (DESIGN_V4 §1.2): non-editable, clearly labelled,
      // visually distinct from tasks. KillADHD can never move these —
      // free/busy is read-only, so there's no title beyond "Busy".
      ...busyBlocks.map((b, i) => ({
        id: `busy-${i}`,
        title: 'Busy (Google Calendar)',
        start: b.start,
        end: b.end,
        editable: false,
        backgroundColor: 'transparent',
        borderColor: 'transparent',
        classNames: ['ka-event', 'ka-busy'],
      })),
    ],
    [tasks, busyBlocks],
  );

  const backlog = tasks.filter(
    (t) => (t.status === 'pending' || t.status === 'deferred') && !t.scheduledStart,
  );

  // Entering the calendar starts a fresh undo session (§5): everything done
  // here can be walked back, one change at a time, to this point.
  useEffect(() => {
    useTaskStore.getState().checkpointUndo();
  }, []);

  // Make backlog items draggable onto the grid (external drag).
  useEffect(() => {
    if (!backlogRef.current) return;
    const draggable = new Draggable(backlogRef.current, {
      itemSelector: '.ka-backlog-item',
    });
    return () => draggable.destroy();
  }, []);

  return (
    <div className="space-y-3">
      {/* Day window, editable right here (§5.4). */}
      <div className="flex items-center justify-between text-xs text-faint">
        <span>
          Drag to move · drag edges to resize · 15-minute slots
          {phase === 'expired' && ' · finish the current decision first'}
        </span>
        <label className="flex items-center gap-1.5">
          day window
          <input
            type="time"
            value={settings.dayStartsAt}
            onChange={(e) => e.target.value && void saveSettings({ dayStartsAt: e.target.value })}
            className="rounded-md border border-edge bg-field px-1.5 py-1 text-xs text-muted outline-none focus:border-edge-strong"
            title="Start of your day — the calendar opens here; roll-over lands here"
          />
          –
          <input
            type="time"
            value={settings.dayEndsAt}
            onChange={(e) => e.target.value && void saveSettings({ dayEndsAt: e.target.value })}
            className="rounded-md border border-edge bg-field px-1.5 py-1 text-xs text-muted outline-none focus:border-edge-strong"
            title="End of your day — pushed tasks that cross this roll to tomorrow"
          />
        </label>
      </div>

      <CalendarSyncSection />

      <div className="ka-calendar rounded-xl border border-edge bg-panel p-2">
        <FullCalendar
          plugins={[timeGridPlugin, dayGridPlugin, interactionPlugin]}
          initialView={SETTING_TO_VIEW[settings.calendarView] ?? 'timeGridDay'}
          datesSet={(arg) => {
            // Persist the chosen range so it survives re-renders and
            // restarts (§1 v5). Only write on real changes.
            const next = VIEW_TO_SETTING[arg.view.type];
            if (next && next !== useTaskStore.getState().settings.calendarView) {
              void saveSettings({ calendarView: next });
            }
          }}
          headerToolbar={{
            left: 'prev,next today',
            center: 'title',
            right: 'timeGridDay,timeGridWeek,dayGridMonth',
          }}
          buttonText={{ today: 'Today', day: 'Day', week: 'Week', month: 'Month' }}
          events={events}
          editable
          droppable
          nowIndicator
          allDaySlot={false}
          height="66vh"
          slotDuration="00:15:00"
          snapDuration="00:15:00"
          slotLabelInterval="01:00"
          scrollTime={settings.dayStartsAt}
          businessHours={{
            daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
            startTime: settings.dayStartsAt,
            endTime: settings.dayEndsAt,
          }}
          views={{
            dayGridMonth: { eventDurationEditable: false },
          }}
          eventDrop={(info) => {
            const start = info.event.start;
            if (!start) return info.revert();
            requestPlaceAt(info.event.id, formatISO(start), () => info.revert());
          }}
          eventResize={(info) => {
            const { start, end } = info.event;
            if (!start || !end) return info.revert();
            requestResize(info.event.id, roundDuration(differenceInMinutes(end, start)), () =>
              info.revert(),
            );
          }}
          drop={(info) => {
            const taskId = info.draggedEl.getAttribute('data-task-id');
            if (!taskId) return;
            // Month cells give a date at 00:00 — put those at the day start.
            const start = info.allDay
              ? `${formatISO(info.date, { representation: 'date' })}T${settings.dayStartsAt}:00`
              : formatISO(info.date);
            requestPlaceAt(taskId, start);
          }}
          eventClick={(info) => {
            if (info.event.id.startsWith('busy-')) return; // external busy time
            // §3/§4.3: clicking a task opens the shared detail/edit card.
            useDetailStore.getState().open(info.event.id);
          }}
          dateClick={(info) => {
            // §4.2: clicking an empty slot creates a task at that time.
            // Month cells give midnight — start those at the day window.
            const start = info.allDay
              ? `${formatISO(info.date, { representation: 'date' })}T${settings.dayStartsAt}:00`
              : formatISO(info.date);
            setCreateAt(start);
          }}
        />
      </div>

      <section aria-label="Unscheduled tasks">
        <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-faint">
          Backlog — drag onto the calendar ({backlog.length})
        </h3>
        {staleBacklogTasks(tasks, new Date()).length > 0 && (
          <p className="mb-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-400">
            {staleBacklogTasks(tasks, new Date()).length === 1
              ? 'One task has been'
              : `${staleBacklogTasks(tasks, new Date()).length} tasks have been`}{' '}
            waiting a while (outlined below). Scheduling, starting, or dropping each one all
            count as progress — pick whichever feels right.
          </p>
        )}
        {backlog.length > BACKLOG_SOFT_CAP && (
          <p className="mb-1.5 text-xs text-faint">
            That's a big backlog — it might be lighter to drop a few than to carry them all.
          </p>
        )}
        {backlog.length === 0 ? (
          <p className="rounded-lg border border-dashed border-edge px-3 py-3 text-center text-xs text-faint">
            Nothing unscheduled. Add a task without a start time and it lands here.
          </p>
        ) : (
          <ul ref={backlogRef} className="flex flex-wrap gap-1.5">
            {backlog.map((t) => (
              <BacklogItem key={t.id} task={t} />
            ))}
          </ul>
        )}
      </section>

      {createAt && <QuickCreateDialog startIso={createAt} onClose={() => setCreateAt(null)} />}
    </div>
  );
}
