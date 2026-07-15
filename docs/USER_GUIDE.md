# KillADHD — User Guide

This guide explains how to use KillADHD day to day. It assumes the app is installed
and running. For build/development instructions, see the [README](../README.md).

---

## The idea in one minute

KillADHD is not a passive to-do list. You give each task a **duration**, and
KillADHD runs a **timer** against the task you're working on. When the timer runs
out, it **interrupts you** and makes you choose: mark the task **done**, or take
**more time**. If you take more time, everything else in your day shifts back to
match. The current task stays visible at all times so you can't lose track of it.

The point is to keep you honest about where your time is going, without relying on
you to remember to check a list.

---

## Creating a task

When you add a task you can set:

- **Title** — what the task is.
- **Duration** — how long you intend to spend on it, entered as hours + minutes
  (e.g. `1 h 20 m`). This drives the timer. **Your value is kept exactly** — a
  29-minute task stays 29 minutes. The 15-minute grid only applies when the
  app places things automatically (pushes, suggestions, the calendar grid).
- **Priority** — which Eisenhower quadrant it belongs to (see below).
- **Start time** *(optional)* — pick a day and a 15-minute slot right in the form.
  With a start, the task lands on the calendar; **without one it goes to the
  backlog**, ready to drag onto the calendar later or start immediately.
- **Deadline** — a hard time it must be done by. **Required for every priority
  except Whenever**: if you don't pick one it defaults to the end of the task's
  day (its start day, or today for backlog tasks). Quick presets — *End of
  today*, *In 3 / 5 / 7 days* — sit next to the custom picker. KillADHD warns
  you if the schedule ever pushes the task past its deadline.
- **Start now** — create the task and start its timer in one go.
- **Schedule…** — create the task and immediately pick a start time (set the
  end by duration or by typing an end — they stay consistent).
- **Done ✓** — already did it in a spare moment? Record the completion
  instantly, no timer required. Both actions are also on every task row and
  in the detail card.

You never *have* to type an end time — it's always **start + duration**. If you
prefer thinking in end times, type one and the duration adjusts to match.

## Priorities: the Eisenhower quadrants

Every task is placed in one of four quadrants, shown as a colour (hover any
quadrant label for a reminder of what belongs there):

| Quadrant | Meaning | Colour |
|---|---|---|
| **Do First** | Important *and* time-sensitive — a deadline is close and it matters | Red |
| **Schedule** | Important but not yet time-sensitive — give it planned time | Blue |
| **Quick / Delegate** | Time-sensitive but not very important — do fast, batch, or hand off | Amber |
| **Whenever** | Not important and not time-sensitive — spare-time material, or drop it | Grey |

("Important" = it matters, it has real consequences. "Urgent" = the deadline is
near.)

As a task's deadline approaches (within 24 hours), KillADHD may **automatically
escalate** its priority, and **when a scheduled task's deadline day arrives it
jumps straight to Do First**. Escalated tasks carry a small blue **"what
changed" badge** — open the task and you'll see a plain explanation ("Deadline
is today — moved to Do First"); the badge then clears. Escalation only ever
raises urgency; it never lowers it, and choosing a priority yourself resets the
baseline.

## The calendar

Switch between **List** and **Calendar** with the tabs. The calendar has
**Day**, **Week**, and **Month** views with Prev / Next / Today navigation and a
red "now" line. Everything works in 15-minute slots. The view you pick
(Day / Week / Month) is **remembered** — it stays put across state changes and
app restarts.

- **Drag a block** to move a task; **drag its edges** (Day/Week) to change its
  duration. In Month view, drag a task to another day — its time of day stays.
- **Backlog**: unscheduled tasks appear under the calendar. Drag one onto the
  grid, or use its **Auto** (next free slot) / **Now** (start immediately)
  buttons if you'd rather not drag.
- **Tasks may overlap freely**, like a normal calendar: dropping or creating a
  task on a time where another already sits just lets both coexist — no prompt.
  If you'd rather be asked, turn on **"prompt on overlap"** in the footer; then
  a conflict offers **Push** (move the other task to the next free 15-min
  block), **Overlap** (keep both), or **Cancel**.
- **Deadlines are always enforced**, whichever way that setting is. If a move
  makes a task miss its own hard deadline, KillADHD tells you separately so it
  never slips silently.
- **A day-derived deadline follows the task.** If a task's deadline was just the
  default "end of its day" and you move it to another day, the deadline moves to
  the new day's end. A deadline you set yourself is left alone (and you're
  warned if the move would break it).
- **Undo, as many times as you need**: every schedule change since you opened
  the calendar stacks up; *Undo last change* walks them back one at a time, all
  the way to how things were when you arrived.
- **Click an empty slot** to create a task right there — the dialog opens with
  that start time filled in and a one-slot duration to adjust.
- **Free-slot suggestions**: when picking a start (or using a backlog item's
  **Auto** button), KillADHD offers task-sized gaps from your day — one tap
  books one. Larger gaps are sliced to fit (a free 1–2pm offers a 30-minute
  task 1:00–1:30 and 1:30–2:00).
- **Day window**: your day's start and end times are editable both in the
  header and directly above the calendar. Views open at your day start, and
  pushed tasks that would cross your day end roll over to tomorrow morning.
- **Click any task** (calendar block or list row) to open its **detail card**:
  every field, plus any escalation note. The pencil (top right) edits — title,
  priority, duration, start, deadline, notes — and edits follow the same
  scheduling rules as drags, confirmations included. *Send to backlog* lives
  there too.
- **Backlog nudges**: items that sit unscheduled for a couple of days get a
  gentle amber outline and a reminder that scheduling, starting, or dropping
  all count as decisions.

## Start now

**Start now** (on any pending task, in the form, list, or backlog) starts the
task at the current minute — not rounded — and begins its timer. By default it
simply overlaps whatever else was scheduled then; with **"prompt on overlap"**
on, you're asked whether to push the other task to the next 15-minute block
instead. Only one task runs at a time: starting a second one first asks whether
to pause the current one (its progress is kept).

## Working a task: the enforcement loop

1. Start a task. Its timer begins counting down and it appears in the
   **CurrentTaskView**.
2. When the timer reaches zero, an **alarm sounds** and a dialog appears.
3. The dialog asks: **Done?** or **Need more time?**
   - **Done** — the task is completed and marked in your history.
   - **More time** — choose **+5**, **+10**, **+15** minutes, or enter a custom
     amount. The timer restarts with the added time.
4. If you take more time, the loop repeats: when the extension runs out, the dialog
   appears **again**. There's no way to dismiss it without deciding — that's the
   enforcement.

While a task runs you can **Pause** it (it goes back to pending; elapsed time is
kept) and **Reset** the timer — Reset clears this session's elapsed time and
extensions and starts the full duration over (it asks first, and never deletes
the task). Both are in the active-task panel and in the tracker.

Whenever you add time, anything the longer task now collides with is pushed to
the **next 15-minute block** after it (cascading if needed), so your plan stays
realistic. Free gaps you left on the calendar are used up first.

## Deadlines and the end of your day

- **Done-by-latest:** if rescheduling would push a task past its deadline, KillADHD
  raises a conflict and asks you to reschedule, shorten, or reprioritise — it won't
  silently let a deadline slip.
- **Day window:** set when your day starts and ends (for example 08:00–23:00).
  If tasks get pushed past the end boundary, the overflow rolls over to the next
  day, starting at your day-start time.

## Light and dark themes

Use the **Theme** button in the header to cycle **System → Light → Dark**.
*System* follows your OS preference automatically. The choice is remembered.

## If you close the app mid-task

Reopen KillADHD and a running timer picks up where the wall clock says it
should — time that passed while the app was closed counts as spent. If the
timer ran out while you were away, the decision dialog (*done, or more time?*)
appears immediately.

## The tracker (Pin Tracker to Screen)

The tracker is a small floating window showing the task you're on and its
timer. Toggle it with the **📌 pin button** in the header; it also appears
automatically whenever a task starts.

**On the desktop app** it is a true always-on-top window — it floats above
every other application. Drag it anywhere and pin it to a fixed position.

**It's interactive now.** Collapsed, it shows the running timer plus the rest
of today's tasks at a glance. Hit **⤢** to expand it into a mini board where
you can:

- **quick-add** tasks and **mark them done** (✓),
- **edit a task fully** — click its title to change the title, **priority**,
  exact duration, and start time; edits follow the same scheduling rules as
  the main window,
- **drag tasks to reorder** — dropping onto a scheduled task takes its slot,
  dropping onto a backlog task just reorders the plan,
- **start a task** with ▶ — the timer always runs in the main window, which
  pops up if the start needs a decision,
- **delete a task** with 🗑 (it asks first).

The header of the tracker also carries the timer controls when a task is
running: **⏸ pause**, **▶ resume**, and **↺ reset** (reset asks for
confirmation in the main window). Completing, deleting, or editing anywhere
shows up in the tracker immediately — it's the same data as the main window,
always in sync. The **↗** button brings the main app (or tab) back to the front.

**On the web build** it opens as a small floating browser window (Document
picture-in-picture where supported, a popout otherwise). Expanding or
collapsing it keeps it where you put it — it no longer jumps back to a corner.
Web pages can't float above other applications — if you want that, use your
browser's picture-in-picture pinning, an OS always-on-top utility, or the
desktop app.

> Platform note: on Linux, always-on-top depends on your desktop
> environment/compositor. If your system refuses it, the tracker falls back to
> a normal window.

## Smart suggestions (optional)

If you've scheduled more than fits before your deadlines or end-of-day, KillADHD can
look at your priorities and **propose a plan** — keeping the most important tasks and
suggesting which lower-priority ones to move to tomorrow. Suggestions are always
proposed for you to **accept or adjust**; nothing is changed automatically.

## Google Calendar sync (optional, web app)

If you use Google Calendar, you can let KillADHD schedule around your
meetings. **This is strictly one-way and read-only: Google Calendar →
KillADHD.** KillADHD never adds to, changes, or writes anything to your
Google Calendar — it only reads when you're busy and blocks that time off
inside the app. It's **off until you connect it**, and before anything talks
to Google you'll see a plain-language consent prompt. What it does, honestly:

- KillADHD sees **when you're busy** — the start and end times of your events
  — nothing else. It cannot see titles, descriptions, attendees, or locations
  (it only asks Google for "free/busy" access).
- Busy times are stored **only on this device** and are never sent to any
  KillADHD server (there isn't one). They're still personal information — they
  show when you're occupied — which is why connecting is your explicit choice.
- KillADHD does not request, use, or store your email or profile. You'll see
  Google's own consent screen, where you control exactly what's granted.
- **Disconnect & clear data** removes the connection and deletes every stored
  busy block, any time.

Once synced, meetings appear as hatched, non-editable **"Busy (Google
Calendar)"** blocks, and pushed tasks and free-slot suggestions automatically
flow around them. If you try to place a task on top of one, KillADHD warns
you first (it can only move its own tasks — never the Google event).
"Sync now" refreshes silently while the short-lived session lasts; later
refreshes may flash a brief Google popup (no re-approval needed). This
feature is web-only — Google doesn't allow sign-in inside embedded desktop
webviews.

## Progress review

The **Progress** tab shows your last few weeks: tasks completed, on-time vs
late, and focused hours, plus an optional **weekly score** out of 100. The
formula is deliberately simple — half for finishing things (five a week is full
marks), half for finishing them before their deadline — and past weeks are kept
so you can look back. If numbers stress you out, untick *show the weekly
score*; the charts stay. It's there to show you what's working, never to grade
you.

## Staying up to date

KillADHD keeps itself current. With **auto-update** on (the default, toggle in
the footer), new versions download in the background — signed and verified —
and apply when you next restart; a small notice offers *Restart now*. With it
off, you're asked first: "A new version is available — update now?" with
**Update** / **Later**. On the web build the same setting governs a simple
page reload when a new deployment is detected. **Updates never touch your
data** on either platform.

## Your data and privacy

- All your tasks are stored **locally on your device**. There is no account and
  nothing is uploaded anywhere.
- The app works fully **offline**.
- You can keep months of tasks without any cloud service.

---

## Tips for getting the most out of it

- **Be realistic with durations.** The enforcement loop only helps if your estimates
  mean something. It's normal to be wrong at first — the loop teaches you.
- **Use done-by-latest for real deadlines only.** Let escalation handle urgency for
  the rest.
- **Let it push back.** The push-back is a feature, not a failure — seeing your day
  shift is the honest picture of where your time went.

A tool like this can genuinely help, and it works best alongside the other support
that exists for ADHD — workplace adjustments, and for some people professional or
medical support. Think of KillADHD as one helpful piece, not the whole solution.
