<div align="center">

# KillADHD

**An enforcing, local-first task tracker built for ADHD.**

Tasks have timers. When time runs out, KillADHD makes you decide: *done, or more time?*
Adding time pushes everything else back. Nothing gets quietly ignored.

[Design](DESIGN.md) · [User Guide](USER_GUIDE.md) · [Contributing](CONTRIBUTING.md)

</div>

---

## Why

Most to-do apps are passive — they list tasks and wait. For people with ADHD, a
passive list is easy to ignore. KillADHD is **active**: it keeps your current task
in front of you, runs a timer, and interrupts you when time is up to force a small,
concrete decision. It reschedules the rest of your day automatically when things run
over. It's the tool the author needed to get through the workday, shared freely for
anyone who struggles the same way.

- **Local-first** — your data lives on your device. No account, no signup, works offline.
- **Enforcing, not nagging** — an unmissable decision when a timer expires, not a
  reminder you can swipe away.
- **Private** — nothing leaves your machine.
- **Cross-platform** — macOS, Linux, and Windows from one codebase.
- **Open source** — MIT licensed.

## Features

- ⏱️ **Timed tasks** with an enforcement loop: time's up → alarm → *Done* or
  *+5 / +10 / +15 / custom*, re-prompting until you decide.
- 🔀 **Automatic push-back** — extend one task and whatever it collides with snaps
  to the next 5-minute block, after you confirm.
- 🗓️ **Calendar** — Day / Week / Month views with 5-minute slots; drag to move,
  drag edges to resize, drag backlog tasks onto the grid. Every move is confirmed
  before other tasks shift, and there's a one-click **undo**.
- ▶️ **Start now** — start any task at the current minute; conflicting tasks are
  pushed to the next 5-minute block (with a confirmation first).
- 🎯 **Eisenhower priorities** — *Do First* (red), *Schedule* (blue),
  *Quick / Delegate* (amber), *Whenever* (grey), with hover explanations.
- 📅 **Deadlines, day window & roll-over** — set when your day starts and ends;
  overflow rolls to tomorrow morning; deadline conflicts are surfaced, not buried.
- ⬆️ **Priority escalation** — important-but-not-urgent tasks become urgent as their
  deadline approaches.
- 🌗 **Light / dark / system theme** — persisted, WCAG-AA-checked in both modes.
- 🪟 **Pin Tracker to Screen** — an always-on-top floating tracker that keeps the
  current task visible over every other app, and survives an app restart.
- 🤖 **Smart suggestions** *(optional)* — when the day is over-full, KillADHD
  proposes what to defer.

> See [DESIGN.md](DESIGN.md) for the full specification and the phased roadmap.

## Status

Phases 1–4 of the [design](DESIGN.md) plus the
[calendar addendum](DESIGN_CALENDAR.md) (Phase 2.5) are implemented: the
enforcing core (timers, enforcement dialog, push-back), scheduling intelligence
(deadlines, end-of-day roll-over, priority escalation), the calendar with
drag-to-reschedule and Start now, light/dark theming, the always-on-top
CurrentTaskView widget, and greedy day-plan suggestions. A mobile companion with a lock-screen
task view and optional end-to-end-encrypted multi-device sync are planned for a
later phase and are **not** part of the current build.

> **Linux/Wayland note:** always-on-top for the widget depends on your
> compositor (Hyprland and friends may refuse it). The widget falls back to a
> normal floating window when the platform doesn't allow it.

## Tech stack

Tauri 2 · React · TypeScript · Vite · Tailwind CSS · SQLite · Zustand · date-fns · Vitest

## Getting started (development)

> Requires [Node.js](https://nodejs.org) (LTS), [Rust](https://rustup.rs) (for Tauri),
> and the Tauri [platform prerequisites](https://tauri.app/start/prerequisites/) for
> your OS.

```bash
# clone
git clone https://github.com/SajCS/killadhd.git
cd killadhd

# install dependencies
npm install

# run in development
npm run tauri dev

# run the logic tests
npm test

# build a production binary for your platform
npm run tauri build
```

Installers for all three platforms are produced automatically by CI on tagged
releases (see [`.github/workflows`](.github/workflows)).

## Contributing

Contributions are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md) and the
[Code of Conduct](CODE_OF_CONDUCT.md). Good first areas: the pure logic modules
(scheduler, priority, suggestions) are well-specified in the design doc and
well-suited to test-driven contributions.

## License

[MIT](LICENSE) © 2026 SajCS
