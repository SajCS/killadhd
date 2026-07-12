# KillADHD — Design Document

> An enforcing, local-first task tracker built for people with ADHD.
> Tasks have timers. When time runs out, the app makes you decide: done, or more time?
> Adding time pushes everything else back. Nothing gets quietly ignored.

**Status:** Design / pre-implementation
**Author:** SajCS
**License:** MIT

---

## 1. Motivation

Conventional to-do apps are passive. They list tasks and wait. For people with
ADHD, a passive list is easy to ignore — tasks sit untouched, time slips, and the
list becomes a source of guilt rather than momentum.

KillADHD is **active and enforcing**. It keeps the current task visible at all
times, runs a timer against it, and interrupts you when the timer expires to force
a small, concrete decision. It reschedules the rest of your day automatically when
things run over. The goal is to externalise the executive function that ADHD makes
hard: time awareness, prioritisation, and follow-through.

This is a personal tool first, built to solve a real problem the author has
experienced at work, and shared openly for others who struggle the same way. It is
free, open source, and account-free.

---

## 2. Core principles

1. **Local-first.** All data lives on the user's device. No account, no signup, no
   server required to use the app. The app works fully offline.
2. **Enforcing, not nagging.** The app does not send passive reminders. It puts the
   current task in front of you and requires an explicit decision when time is up.
3. **Privacy by default.** No personal data leaves the device unless the user
   explicitly opts into sync, and even then it is end-to-end encrypted.
4. **Cross-platform desktop.** One codebase targets macOS, Linux, and Windows.
5. **Incremental.** The system is designed in phases so that a genuinely useful
   single-device core ships first, and advanced features layer on afterwards.

---

## 3. Scope and phasing

The full vision is large. It is deliberately broken into phases so each phase
produces something usable. **Implementation should proceed in phase order.**

### Phase 1 — Enforcing core (single device, plain window)
The minimum genuinely useful product.
- Create tasks with a duration.
- A single active task with a running timer.
- Enforcement loop: timer expires → alarm → dialog ("Done" / "Need more time")
  → time extensions (+5 / +10 / +15 / custom) → re-prompt after extension.
- Adding time pushes back subsequent tasks.
- Basic priority categories (Eisenhower quadrants) shown as colours.
- Local persistence (months of data).
- Ordinary application window (no floating widget yet).

### Phase 2 — Scheduling intelligence
- Task fields: intended duration, start time, end time, "done-by-latest" deadline.
- Deadline constraint enforcement (warn if a task is scheduled past its deadline).
- End-of-day boundary with automatic roll-over of overflow to the next day.
- Priority auto-escalation as deadlines approach (24h rule).

### Phase 3 — CurrentTaskView floating widget (desktop)
- Always-on-top, frameless, draggable mini-window showing the current task + timer.
- Repositionable; can pin to a permanent position.
- Optional side panel showing the next task (or all remaining tasks).

### Phase 4 — Auto-suggestions (optional)
- Given available time before deadlines/end-of-day, detect which tasks cannot all
  fit, and propose deferring lower-priority tasks. Start with a simple greedy
  algorithm.

### Phase 5 — Mobile companion + sync (future, out of scope for this build)
- React Native app with lock-screen CurrentTaskView (iOS Live Activities /
  Android ongoing notifications).
- Multi-device sync via CRDTs over an end-to-end-encrypted relay, paired by code.

**This document and the accompanying implementation prompt cover Phases 1–4.**
Phase 5 is described for context only and must not be started in this build.

---

## 4. Technology choices

| Concern | Choice | Rationale |
|---|---|---|
| Desktop shell | **Tauri 2** | Lightweight, low RAM, real OS-level window control (needed for Phase 3 always-on-top). Web UI, small binaries. |
| UI | **React + TypeScript** | Familiar, component-driven, shared patterns with future mobile app. |
| Build tool | **Vite** | Fast dev server, first-class React + Tauri support. |
| Styling | **Tailwind CSS** | Rapid, consistent styling; easy priority-colour theming. |
| Local storage | **SQLite** (via `tauri-plugin-sql`) | Robust, queryable, handles months/years of tasks in a local file. |
| State management | **Zustand** | Minimal, unopinionated, good fit for a timer/scheduler store. |
| Time handling | **date-fns** | Predictable date math for scheduling and push-back logic. |
| Testing | **Vitest** | Fast unit tests, integrates with Vite. |

> If Electron is preferred over Tauri for an all-JavaScript stack, the design still
> holds — only the shell layer changes. Tauri is recommended for the lighter
> footprint of an always-running widget.

---

## 5. Architecture

```
┌─────────────────────────────────────────────┐
│                 Tauri Shell                  │
│  (window management, always-on-top, tray)    │
│                                              │
│   ┌──────────────────────────────────────┐   │
│   │            React UI (webview)         │   │
│   │                                       │   │
│   │  Views:                               │   │
│   │   - MainView (task list + editor)     │   │
│   │   - CurrentTaskView (widget, Phase 3) │   │
│   │   - EnforcementDialog                 │   │
│   │                                       │   │
│   │  State (Zustand):                     │   │
│   │   - taskStore                         │   │
│   │   - timerStore                        │   │
│   │   - scheduleStore                     │   │
│   │                                       │   │
│   │  Core logic (pure, testable):         │   │
│   │   - scheduler (push-back, roll-over)  │   │
│   │   - priority (escalation)             │   │
│   │   - suggestions (greedy planner)      │   │
│   └──────────────────────────────────────┘   │
│                     │                         │
│         tauri-plugin-sql (SQLite)             │
└─────────────────────────────────────────────┘
```

**Design rule:** all scheduling, priority, and suggestion logic must be written as
**pure functions** that take state and return new state. They must not touch the UI,
the database, or timers directly. This keeps them fully unit-testable and is the
part of the codebase most worth testing thoroughly.

---

## 6. Data model

```typescript
type Quadrant =
  | 'urgent-important'        // do first        (red)
  | 'noturgent-important'     // schedule        (blue)
  | 'urgent-notimportant'     // delegate/quick  (amber)
  | 'noturgent-notimportant'; // eliminate       (grey)

interface Task {
  id: string;                 // uuid
  title: string;
  notes?: string;

  durationMinutes: number;    // intended time to spend
  quadrant: Quadrant;

  // Scheduling (Phase 2+)
  scheduledStart?: string;    // ISO datetime, assigned by scheduler
  scheduledEnd?: string;      // ISO datetime, derived from start + duration
  doneByLatest?: string;      // ISO datetime, hard deadline (optional)

  // Runtime state
  status: 'pending' | 'active' | 'completed' | 'deferred';
  elapsedMinutes: number;     // time already spent (survives pause/extend)
  extensionsMinutes: number;  // total extra time granted this session

  createdAt: string;
  completedAt?: string;

  // Priority-escalation bookkeeping (Phase 2)
  originalQuadrant: Quadrant; // so we know it was escalated, not user-set
  escalated: boolean;
}

interface Settings {
  dayEndsAt: string;          // "23:00" — end-of-day boundary
  alarmSound: string;         // sound to play on timer expiry
  defaultExtensions: number[];// e.g. [5, 10, 15]
  widgetPinned: boolean;      // Phase 3
  widgetPosition?: { x: number; y: number };
}
```

---

## 7. Core behaviours (specification)

### 7.1 The enforcement loop (Phase 1 — the heart of the app)

State machine for the active task:

```
        ┌──────────┐  start   ┌──────────┐
        │ PENDING  ├─────────►│  ACTIVE  │
        └──────────┘          └────┬─────┘
                                   │ timer reaches 0
                                   ▼
                             ┌───────────┐
                             │  EXPIRED  │  ← alarm rings
                             └─────┬─────┘
                                   │ show EnforcementDialog
                    ┌──────────────┼───────────────┐
                    │ "Done"       │ "More time"   │
                    ▼              ▼               
             ┌───────────┐   grant +N minutes      
             │ COMPLETED │   → back to ACTIVE       
             └───────────┘   (re-prompts on next expiry)
```

- When a task expires, an **alarm sounds** and the **EnforcementDialog** appears.
- The dialog offers: **Done**, or extension buttons (**+5 / +10 / +15**) and a
  **custom** input.
- Choosing an extension adds that time, returns the task to ACTIVE, and the loop
  repeats: when the extension expires, the dialog appears **again**. There is no
  way to dismiss the decision — this is the enforcement.
- `elapsedMinutes` and `extensionsMinutes` accumulate so history is accurate.

### 7.2 Push-back scheduling (Phase 1/2)

When a task is extended by `N` minutes (or takes longer than planned), every
**subsequent scheduled task's** `scheduledStart` and `scheduledEnd` shift later by
`N` minutes. Implement as a pure function:

```
reschedule(tasks, fromTaskId, deltaMinutes) -> tasks'
```

### 7.3 Done-by-latest constraint (Phase 2)

- A task may have a hard `doneByLatest` deadline.
- After any reschedule, if a task's `scheduledEnd` would exceed its `doneByLatest`,
  raise a **conflict**: surface a dialog telling the user the task can no longer
  meet its deadline and prompt them to reschedule/shorten/reprioritise.
- Also enforce on manual edits: if the user drags/sets a task's end past its
  deadline, warn immediately.

### 7.4 End-of-day roll-over (Phase 2)

- `Settings.dayEndsAt` defines the daily boundary (e.g. 23:00).
- During rescheduling, if a task's `scheduledStart` reaches or its `scheduledEnd`
  crosses the boundary, move it to the **next day**, slotting it into the next
  day's schedule ahead of that day's existing tasks (define ordering by priority
  then original order). Cascade as needed.

### 7.5 Priority auto-escalation (Phase 2)

A periodic check (e.g. every 15 minutes, and on app focus) evaluates each pending
task's `doneByLatest`:

- If a task is **important but not urgent** (`noturgent-important`) and its deadline
  is **≤ 24 hours** away, escalate it to **urgent-important**.
- Escalation only ever moves a task *up* in urgency; it never de-escalates.
- Set `escalated = true` and preserve `originalQuadrant` so the UI can indicate the
  change and the user understands why the colour changed.
- **Escalation rule table (make explicit, extend as needed):**

  | Current quadrant | Trigger | New quadrant |
  |---|---|---|
  | noturgent-important | deadline ≤ 24h OR repeatedly deferred | urgent-important |
  | noturgent-notimportant | deadline ≤ 24h | urgent-notimportant |
  | (others) | — | unchanged |

### 7.6 Auto-suggestions (Phase 4, optional, greedy)

Given the set of pending tasks with durations and deadlines, and the time available
before the relevant boundary (deadline or `dayEndsAt`):

1. Sort tasks by priority (quadrant), then by nearest deadline.
2. Greedily fill available time with highest-priority tasks that fit.
3. Any task that cannot fit **and** has slack before its deadline → propose
   deferring to the next day.
4. Any task that cannot fit **and** has no slack (deadline today) → flag as an
   unresolvable conflict for the user to decide.
5. Present the proposed plan to the user for **accept / adjust** — never
   auto-apply silently.

> Keep this simple. A greedy interval-fill is enough. Do **not** build a
> multi-day constraint optimiser in this phase.

---

## 8. CurrentTaskView widget (Phase 3)

- A second Tauri window: frameless, transparent background, **always-on-top**,
  small (e.g. 280×120), showing the current task title, its timer, and a compact
  progress indicator.
- **Draggable** anywhere on screen; position persists.
- **Pinnable** to a fixed position (`Settings.widgetPinned` + `widgetPosition`).
- Optional expansion to show the **next task** (start time + duration) or the full
  remaining list.
- **Platform note:** always-on-top and transparency behave differently across
  macOS, Windows, and Linux desktop environments. On Linux, Wayland compositors
  (including Hyprland) may require compositor-specific handling. Implement and test
  per-platform; treat Linux/Wayland as the highest-risk target. Provide a graceful
  fallback (normal window) if always-on-top is unavailable.

---

## 9. Cross-platform build

- The app must build for **macOS**, **Linux**, and **Windows** from one codebase.
- Use Tauri's bundler to produce: `.dmg`/`.app` (macOS), `.AppImage` and `.deb`
  (Linux), `.msi`/`.exe` (Windows).
- Producing macOS and Windows artifacts generally requires building on those
  platforms; use **GitHub Actions** with a matrix across `macos-latest`,
  `ubuntu-latest`, and `windows-latest` to build all three on tag pushes.
- Development can proceed on a single platform; multi-platform packaging is wired up
  via CI so contributors don't each need all three OSes.

---

## 10. Testing strategy

- **Unit tests (priority):** the pure logic modules — `scheduler` (push-back,
  roll-over), `priority` (escalation), `suggestions` (greedy planner). These encode
  the app's real complexity and must be well covered, including edge cases:
  deadline exactly at boundary, cascading roll-overs, escalation direction, empty
  schedules, over-full days.
- **Component tests:** EnforcementDialog behaviour (cannot be dismissed without a
  decision; extensions loop correctly).
- Aim for meaningful coverage of logic modules over exhaustive UI tests.

---

## 11. Commit discipline

Implementation must be committed incrementally. **Each new class, method, module, or
self-contained feature gets its own commit** with a clear message describing what
was added. Use Conventional Commits style:

```
feat(scheduler): add reschedule() push-back function
feat(store): add taskStore with create/complete/defer actions
test(scheduler): cover cascading end-of-day roll-over
chore(build): add GitHub Actions cross-platform matrix
docs(readme): document Phase 1 usage
```

This produces a readable history and is good open-source hygiene.

---

## 12. Out of scope for this build

- Mobile app and lock-screen CurrentTaskView (Phase 5).
- Multi-device sync, CRDTs, relay server, end-to-end encryption (Phase 5).
- Accounts, cloud storage, telemetry.

These are documented in Section 3 for context and must **not** be implemented here.
