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
  (e.g. `1 h 20 m`). This drives the timer. Durations snap to 5-minute steps.
- **Priority** — which Eisenhower quadrant it belongs to (see below).
- **Start time** *(optional)* — pick a day and a 5-minute slot right in the form.
  With a start, the task lands on the calendar; **without one it goes to the
  backlog**, ready to drag onto the calendar later or start immediately.
- **Done-by-latest** *(optional)* — a hard deadline. KillADHD will warn you if the
  schedule ever pushes the task past this time.
- **Start now** — create the task and start its timer in one go.

You never type an end time: it's always **start + duration**, computed for you.

## Priorities: the Eisenhower quadrants

Every task is placed in one of four quadrants, shown as a colour (hover any
quadrant label for a reminder of what belongs there):

| Quadrant | Meaning | Colour |
|---|---|---|
| **Do First** | Time-critical and high-impact — before anything else | Red |
| **Schedule** | High-impact but not time-critical — plan dedicated time | Blue |
| **Quick / Delegate** | Time-sensitive but low-impact — do fast, batch, or hand off | Amber |
| **Whenever** | Low urgency, low impact — do when there's slack, or drop | Grey |

As a task's deadline approaches (within 24 hours), KillADHD may **automatically
escalate** its priority — for example, an *important-but-not-urgent* task becomes
*urgent-and-important*. When this happens the colour changes and the task is marked
as escalated, so you know why it moved up. Escalation only ever raises urgency; it
never lowers it.

## The calendar

Switch between **List** and **Calendar** with the tabs. The calendar has
**Day**, **Week**, and **Month** views with Prev / Next / Today navigation and a
red "now" line. Everything works in 5-minute slots.

- **Drag a block** to move a task; **drag its edges** (Day/Week) to change its
  duration. In Month view, drag a task to another day — its time of day stays.
- **Backlog**: unscheduled tasks appear under the calendar. Drag one onto the
  grid, or use its **Auto** (next free slot) / **Now** (start immediately)
  buttons if you'd rather not drag.
- **Nothing moves without asking.** If a drop or resize collides with other
  tasks, a dialog names each affected task and its new time ("Moves to
  3:25pm") — **Confirm** applies it, **Cancel** snaps everything back. Cascades
  are summarised ("3 tasks will shift…").
- **Undo**: after any reschedule, an *Undo last change* bar appears — one click
  restores the previous schedule.
- **Day window**: your day's start and end times are editable both in the
  header and directly above the calendar. Views open at your day start, and
  pushed tasks that would cross your day end roll over to tomorrow morning.
- Click a scheduled (not-yet-started) block to send it back to the backlog.

## Start now

**Start now** (on any pending task, in the form, list, or backlog) starts the
task at the current minute — not rounded — and begins its timer. If the current
time collides with something you had scheduled, that task is pushed to the
**next 5-minute block** after your new task ends (started 3:03 for 20 minutes?
A 3:00 task moves to **3:25**) — always behind a confirmation. Only one task
runs at a time: starting a second one first asks whether to pause the current
one (its progress is kept).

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

Whenever you add time, anything the longer task now collides with is pushed to
the **next 5-minute block** after it (cascading if needed), so your plan stays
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

## The tracker (CurrentTaskView widget)

The tracker is a small floating window showing the task you're on and its
timer. Toggle it with **Pin Tracker to Screen / Unpin Tracker** in the header;
it also appears automatically whenever a task starts.

- It stays **on top of your other applications** so it's always visible.
- **Drag** it anywhere on screen.
- **Pin** it to a fixed position so it always sits in the same spot.
- Optionally expand it to see your **next task** or the rest of your list.

> Platform note: always-on-top behaviour depends on your operating system and, on
> Linux, your desktop environment/compositor. If your system doesn't support it,
> the widget falls back to a normal window.

## Smart suggestions (optional)

If you've scheduled more than fits before your deadlines or end-of-day, KillADHD can
look at your priorities and **propose a plan** — keeping the most important tasks and
suggesting which lower-priority ones to move to tomorrow. Suggestions are always
proposed for you to **accept or adjust**; nothing is changed automatically.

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
