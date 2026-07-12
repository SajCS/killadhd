# KillADHD — User Guide

This guide explains how to use KillADHD day to day. It assumes the app is installed
and running. For build/development instructions, see the [README](README.md).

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
- **Duration** — how long you intend to spend on it. This drives the timer.
- **Priority** — which Eisenhower quadrant it belongs to (see below).
- **Done-by-latest** *(optional)* — a hard deadline. KillADHD will warn you if the
  schedule ever pushes the task past this time.

## Priorities: the Eisenhower quadrants

Every task is placed in one of four quadrants, shown as a colour:

| Quadrant | Meaning | Colour |
|---|---|---|
| Urgent & Important | Do first | Red |
| Important, not urgent | Schedule it | Blue |
| Urgent, not important | Do quickly / delegate | Amber |
| Neither | Consider dropping | Grey |

As a task's deadline approaches (within 24 hours), KillADHD may **automatically
escalate** its priority — for example, an *important-but-not-urgent* task becomes
*urgent-and-important*. When this happens the colour changes and the task is marked
as escalated, so you know why it moved up. Escalation only ever raises urgency; it
never lowers it.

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

Whenever you add time, every task scheduled **after** the current one shifts later by
the same amount, so your plan stays realistic.

## Deadlines and the end of your day

- **Done-by-latest:** if rescheduling would push a task past its deadline, KillADHD
  raises a conflict and asks you to reschedule, shorten, or reprioritise — it won't
  silently let a deadline slip.
- **End of day:** set a daily end time (for example, when you go to sleep). If your
  tasks get pushed past that boundary, the overflow automatically rolls over to the
  next day.

## The CurrentTaskView widget

CurrentTaskView is a small floating window showing the task you're on and its timer.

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
