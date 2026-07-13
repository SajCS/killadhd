# KillADHD — Design Addendum: Calendar View & Task Scheduling UX

> Addendum to [DESIGN.md](DESIGN.md). Adds the calendar view, drag-to-reschedule,
> the task-creation scheduling UX, time-input handling, theming, and a set of
> UX refinements and edge-case rules. **Depends on** DESIGN.md §7 scheduling logic
> (push-back, done-by-latest, roll-over) and must reuse those pure functions.

**Phase:** Phase 2.5 — after scheduling intelligence (Phase 2), before/alongside the
CurrentTaskView widget (Phase 3). Requires the Phase 2 fields.

---

## 1. Goal

Provide a calendar (day / week / month) to view and reschedule tasks by dragging, and
fold scheduling controls into task creation. Reschedules everywhere flow through the
existing pure scheduling functions — the calendar and creation form are new *input
surfaces*, not new logic.

---

## 2. Time model (read first — corrects the current bugs)

This section defines how time is entered and stored, and fixes reported bugs.

### 2.1 What the user sets vs what is derived
- The user sets a **duration** (the timer length) for every task. **Required.**
- The user may optionally set a **start time**. **Optional.**
- **End time is always derived**: `scheduledEnd = scheduledStart + durationMinutes`.
  The user never types an end time directly. (It is *shown*, read-only.)
- **doneByLatest** (hard deadline) is a separate optional field (DESIGN.md §7.3).

> So: duration is always entered; start is optional (or set via "Start now" / drag /
> calendar); end is computed. Both a duration-driven end and an explicit start are
> supported — they are not in conflict because end is derived from start + duration.

### 2.2 Duration input — bug fixes (MUST)
The current input has two bugs to fix:

- **Bug: leading zero can't be deleted / "1" shows as "01".** The duration field must
  behave like a normal numeric field: no forced leading zero, no fixed-width padding
  during entry. Typing `1` shows `1`, not `01`. The user can clear the field to empty
  and retype. Do **not** implement it as a masked/padded string.
- **Recommended input design:** use **separate hours and minutes** inputs (or a
  combined `H:MM` picker), because "duration only in minutes" is clumsy for anything
  over an hour. Store internally as `durationMinutes` (integer). Display as
  `1h 20m` style where helpful. If a single field is kept, it must be a clean integer
  input (no padding bug) and clearly labelled with its unit.
- **Validation:** duration must be a positive integer. Snap to the 5-minute rule
  (§2.3) on blur/confirm.

### 2.3 Five-minute granularity (MUST)
- All schedulable time (start times, durations, calendar slots) is a **multiple of
  5 minutes**.
- Calendar slot height/step = **5 minutes**.
- Durations entered that aren't multiples of 5 round to the nearest 5 on confirm
  (define rounding: nearest, ties up).
- All push-back / roll-over results snap to the **next 5-minute block** (§4.3).

### 2.4 Day start and day end (MUST — new)
- `Settings.dayStartsAt` (new) and `Settings.dayEndsAt` (existing) define the daily
  active window, e.g. 08:00 → 23:00.
- Calendar day/week views default their visible/scrollable range to this window
  (with scroll beyond it available).
- Auto-scheduling and roll-over place tasks within the window; overflow past
  `dayEndsAt` rolls to the next day starting at `dayStartsAt` (DESIGN.md §7.4).
- Both are editable in Settings **and** directly in the calendar view (§5.4).

---

## 3. Task creation with scheduling (MUST — new)

Calendar/scheduling is **part of creating a task**, not a separate step.

- The create-task form includes: title, **duration** (§2.2), priority quadrant
  (§6), optional **start time**, optional **doneByLatest**, notes.
- A **mini calendar / time picker** is embedded in the form so the user can place the
  task on a day/time visually while creating it. Choosing a slot sets
  `scheduledStart`; end is derived.
- If no start is chosen, the task is unscheduled (goes to a backlog / "unscheduled"
  area) and can be dragged onto the calendar later, or started via **Start now**.
- **Start now** button (§4.4) is available at creation and on any pending task.

---

## 4. Behaviour on scheduling actions (the important part)

Every reschedule — drag, resize, Start now, create-with-time — obeys DESIGN.md rules.

### 4.1 Done-by-latest constraint (DESIGN.md §7.3)
If a proposed `scheduledEnd` exceeds `doneByLatest`, do not silently apply. Show the
deadline-conflict dialog and snap back on cancel.

### 4.2 Push-back on overlap (DESIGN.md §7.2)
- Moving/placing a task so it overlaps later tasks pushes those later tasks back via
  the existing `reschedule()` (default rule). Moving into a free earlier slot does
  not pull others earlier.

### 4.3 Snap pushed tasks to the next 5-minute block (MUST — new, with confirm)
When a task is pushed back, its new start snaps to the **next 5-minute block**, not to
an exact offset. Worked example (from the spec):

> It's 3:03pm. I "Start now" a task that takes 20 min → it occupies 3:03–3:23.
> A task was scheduled at 3:00pm but never started. It must move. Its new start snaps
> to the next 5-min block after 3:23 → **3:25pm**.

Because this move is a **conflict-driven reschedule**, before applying it the app
**shows a confirmation dialog** that:
- states there is a conflict (the started task overlaps the scheduled one),
- shows where the conflicting task will move to (e.g. "Moves to 3:25pm"),
- offers **Confirm move** / **Cancel**.

Cancelling aborts the action (e.g. Start now is not applied, or the drag snaps back).

### 4.4 Start now (MUST — new)
- "Start now" sets the task's `scheduledStart = now`, snapped to the current minute
  (not rounded to 5 for the *started* task — it genuinely starts now), sets it ACTIVE,
  and begins the timer.
- Any tasks that now conflict are pushed back per §4.2/§4.3, via the confirmation
  dialog in §4.3. If the user cancels the confirmation, Start now is not applied.
- Only one task is ACTIVE at a time. If another task is already active, Start now
  asks whether to stop/complete the current one first (define: prompt, don't silently
  discard progress).

### 4.5 Roll-over (DESIGN.md §7.4)
If any drag/push crosses `dayEndsAt`, run roll-over; overflow moves to the next day
starting at `dayStartsAt`, snapped to 5-min blocks. Calendar re-renders.

### 4.6 Persist & single source of truth
All resolved changes persist to SQLite via existing store actions. List view,
calendar view, and creation form all read one store and stay in sync.

---

## 5. Calendar views

### 5.1 Day / Week / Month
- **Day:** hour timeline, 5-minute slot granularity; drag vertically to move, drag
  edges to resize duration (snapping to 5 min).
- **Week:** seven day-columns; drag across days and times.
- **Month:** day grid; drag a task to another day (time preserved; duration
  unchanged); resize not offered here.
- Blocks coloured by quadrant (§6). Completed = muted/struck-through; deferred =
  distinct; active = highlighted; escalated = badge/indicator.

### 5.2 Navigation
Day / Week / Month switch; Prev / Next / Today. Current day/time indicator (a "now"
line in day/week views).

### 5.3 Library
Use FullCalendar (React) or equivalent supporting the three views + drag + resize with
a configurable **5-minute slot** step. Calendar stays a view layer.

### 5.4 Editing day start/end in the calendar (new)
`dayStartsAt` / `dayEndsAt` are adjustable directly in the calendar view (e.g.
drag the window boundaries or a small settings popover), not only in Settings.

---

## 6. Priority quadrants — labels, colours, hover help (updated)

Rename and document the quadrants. **The fourth quadrant is renamed "Whenever"**
(not "Neither"). On hover, show a tooltip describing what belongs there.

| Quadrant (enum) | Label | Colour | Hover description |
|---|---|---|---|
| urgent-important | **Do First** | Red | Time-critical and high-impact — do these before anything else. |
| noturgent-important | **Schedule** | Blue | High-impact but not time-critical — plan dedicated time so they don't become urgent. |
| urgent-notimportant | **Quick / Delegate** | Amber | Time-sensitive but low-impact — do fast, batch, or hand off. |
| noturgent-notimportant | **Whenever** | Grey | Low urgency and low impact — do when there's slack, or drop. |

- Store the enum values as in DESIGN.md §6; only the **display labels/help** change.
- Escalation (DESIGN.md §7.5) still moves items up; the UI shows original vs escalated
  (e.g. "Schedule → Do First (deadline near)").

---

## 7. Theming — light & dark mode (MUST — new)

- Provide **light** and **dark** themes with a **toggle** (and a "system" option that
  follows the OS preference).
- Persist the choice in `Settings.theme` ('light' | 'dark' | 'system').
- Implement via a theme token layer (CSS variables / Tailwind dark mode) so quadrant
  colours, backgrounds, and text remain legible and accessible (WCAG AA contrast) in
  both themes. Quadrant colours may need slightly different shades per theme to keep
  contrast.
- Default to **system**.

---

## 8. Naming & guidance (updated)

- **Widget toggle button** must be clearly labelled. Replace the vague current button
  with a descriptive label + icon, e.g. **"Pin Tracker to Screen"** (when off) /
  **"Unpin Tracker"** (when on), with a tooltip explaining it keeps the current task
  floating on top of other apps.
- **Guidance links:** add a small, unobtrusive footer/links area with:
  - link to the **User Guide**,
  - a brief **"How KillADHD works"** explainer (the enforcement philosophy),
  - link to the project repo / report an issue,
  - (optional) a short note pointing to external ADHD support resources, framed
    supportively and kept factual.

---

## 9. Additional UX refinements & edge cases (design for a better experience)

These are recommended to make the experience solid. Implement the MUSTs; the SHOULDs
are strong suggestions.

### 9.1 Time-input robustness (SHOULD)
- Accept typing and stepper/scroll; clamp to valid range; empty field allowed during
  editing, validated on blur.
- Never block deletion or force padding while typing (ties to §2.2).
- Show duration in human form (`1h 20m`) alongside the raw input.

### 9.2 Conflict & confirmation clarity (SHOULD)
- Every conflict dialog (deadline breach, push-back move, stop-active-task) names the
  affected task(s) and the concrete new time(s), and offers Confirm / Cancel. No
  silent moves.
- If a single action causes **multiple** cascading moves, summarise them ("3 tasks
  will shift; last ends 4:40pm") rather than one dialog per task.

### 9.3 Unschedulable / over-full day (SHOULD)
- If roll-over or push-back can't fit a task before its `doneByLatest`, flag it as an
  **unresolvable conflict** for the user to resolve (shorten, drop, or override) —
  never silently break a deadline.
- Surface an at-a-glance indicator when a day is over-committed.

### 9.4 Active-task & timer edge cases (SHOULD)
- App closed/reopened while a task is active: restore the timer's remaining time from
  persisted state (store started-at + duration + extensions, compute remaining on
  load). Decide and document behaviour for time elapsed while closed (default: count
  it as elapsed, then immediately show the expiry dialog if it ran out).
- Prevent two active tasks; "Start now" on a second prompts to handle the first.

### 9.5 Empty & first-run states (SHOULD)
- Friendly empty state on the calendar and list ("No tasks yet — add one to get
  started") and a short first-run explainer of the enforcement loop.

### 9.6 Accessibility (SHOULD)
- Keyboard support for creating/moving tasks (not drag-only), focus states, ARIA
  labels on interactive controls, and AA contrast in both themes.
- Don't rely on colour alone for priority — include the text label/icon too (helps
  colour-blind users and reinforces meaning).

### 9.7 Timezone / DST (SHOULD)
- Store datetimes unambiguously (ISO with offset or UTC + local render). Handle the
  local day boundary and DST changes so a task's time doesn't drift.

### 9.8 Undo (SHOULD)
- Provide **undo** for a reschedule/move (especially cascading ones), since a wrong
  drag can shuffle a whole day. A simple "Undo last change" is enough.

---

## 10. Settings additions (summary)

Add to `Settings` (DESIGN.md §6):
```
dayStartsAt: string;                  // "08:00"  (new)
theme: 'light' | 'dark' | 'system';   // (new, default 'system')
slotMinutes: 5;                       // fixed granularity (documented constant)
```
`dayEndsAt`, `defaultExtensions`, `widgetPinned`, `widgetPosition` already exist.

---

## 11. Testing additions

- **Duration input:** typing `1` yields `1` (not `01`); field can be emptied;
  non-multiples of 5 round correctly on confirm.
- **5-min snapping:** pushed tasks land on the next 5-min block (3:03 + 20m → next
  task to 3:25, per §4.3).
- **Start now:** sets active at now, timer starts, conflicts prompt confirm, cancel
  aborts.
- **Confirm-before-move:** conflict-driven moves show the dialog with correct target
  time; cancel reverts.
- **Day start/end:** roll-over lands within the next day's window; editing the window
  in-calendar updates scheduling.
- **Theme:** toggle persists; contrast holds; colours legible in both modes.
- Existing Phase 2 rules (deadline, push-back, roll-over) still pass when driven from
  the calendar and creation form.
