<div align="center">

# KillADHD

**An enforcing, local-first task tracker built for ADHD.**

Tasks have timers. When time runs out, KillADHD makes you decide: *done, or more time?*
Adding time pushes everything else back. Nothing gets quietly ignored.

[User Guide](docs/USER_GUIDE.md) · [Contributing](.github/CONTRIBUTING.md)

</div>

---

## Download

Grab the installer for your platform from the
[**latest release**](https://github.com/SajCS/killadhd/releases/latest):

| Platform | File | Where |
|---|---|---|
| **macOS** (Apple Silicon) | `.dmg` | [latest release](https://github.com/SajCS/killadhd/releases/latest) |
| **Windows** | `.exe` installer (or `.msi`) | [latest release](https://github.com/SajCS/killadhd/releases/latest) |
| **Linux** | `.AppImage` (or `.deb`) | [latest release](https://github.com/SajCS/killadhd/releases/latest) |

Release assets are named `KillADHD_<version>_<arch>.<ext>` (e.g.
`KillADHD_0.4.0_aarch64.dmg`, `KillADHD_0.4.0_x64-setup.exe`,
`KillADHD_0.4.0_amd64.AppImage`), so direct links can target a specific
version if needed. Once installed, the app keeps itself current via signed
auto-updates.

> Unsigned builds show a one-time OS warning: macOS — right-click the app →
> Open; Windows — “More info” → “Run anyway”. (Code signing comes later.)

Developers: clone-and-build instructions live in
[CONTRIBUTING.md](.github/CONTRIBUTING.md) and below.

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
  to the next 15-minute block, after you confirm.
- 🗓️ **Calendar** — Day / Week / Month views with 15-minute slots; drag to move,
  drag edges to resize, drag backlog tasks onto the grid. Every move is confirmed
  before other tasks shift, and there's a one-click **undo**.
- ▶️ **Start now** — start any task at the current minute; conflicting tasks are
  pushed to the next 15-minute block (with a confirmation first).
- 🔍 **Task detail & edit** — click any task (list or calendar) for a full card;
  the pencil edits every field, and edits re-run the scheduling rules.
- ⚡ **Three ways to act** — *Start now*, *Schedule* (pick a start; end via
  duration or typed end), or *Done* ("I just did it" — no timer needed).
- 🤝 **Overlap by default** — tasks may share a time like a normal calendar;
  flip on *prompt on overlap* to be asked Push / Overlap / Cancel instead.
  Deadlines are enforced either way.
- ⏲️ **Exact durations** — a 29-minute task stays 29 minutes; the 15-minute
  grid only applies to automated placement.
- 🗂️ **Interactive tracker** — the floating widget expands into a mini board:
  quick-add, mark done, edit duration/start/priority, drag to reorder, start,
  delete, and pause/reset the timer — plus an Open App/Tab button.
- 📆 **Google Calendar sync** *(optional, web)* — read-only, one-way INTO the
  app: KillADHD reads your busy times (free/busy only — never titles or
  details, and it never writes anything to Google) and blocks them off so
  scheduling avoids your meetings. Opt-in, on-device, disconnect anytime.
- 🆕 **Click-to-create** — click any empty calendar slot to create a task there,
  start pre-filled, end always derived from start + duration.
- 🧠 **Smart free slots** — KillADHD proposes bookable, task-sized gaps in your
  day; one tap schedules. You still choose.
- 🎯 **Eisenhower priorities** — *Do First* (red), *Schedule* (blue),
  *Quick / Delegate* (amber), *Whenever* (grey), with hover explanations.
- 📅 **Deadlines that keep you honest** — required for everything except
  *Whenever* (defaulting to the end of the task's day), with quick presets;
  deadline-day tasks jump to *Do First* with a "what changed" note.
- ↩️ **Session undo** — every schedule change since opening the calendar can be
  walked back one step at a time.
- 🌗 **Light / dark / system theme** — persisted, WCAG-AA-checked in both modes.
- 🪟 **Pin Tracker to Screen** — a floating tracker with the current task and
  timer: true always-on-top on desktop; a Document picture-in-picture window on
  the web build.
- 📈 **Progress review** — a weekly score (optional) with history and small
  charts: completions, on-time vs late, and focus time. Encouraging by design.
- 🔄 **Auto-update** — signed updates install in the background (or ask first —
  your choice); your local data is never touched.
- 🤖 **Smart suggestions** *(optional)* — when the day is over-full, KillADHD
  proposes what to defer.

## Status

The enforcing core is implemented: timers with a non-dismissable enforcement
dialog, automatic push-back, scheduling intelligence (required deadlines,
same-day escalation, end-of-day roll-over), a 15-minute calendar with
drag-to-reschedule, click-to-create, smart free-slot suggestions and
session-scoped undo, task detail/edit everywhere, light/dark theming, the
floating tracker (native always-on-top on desktop, picture-in-picture on web),
signed auto-updates, and a weekly progress review. A mobile companion with a lock-screen task view and
optional end-to-end-encrypted multi-device sync are planned for a later phase
and are **not** part of the current build.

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

## Google Calendar sync setup (maintainers)

The optional free/busy sync (web build) needs a Google Cloud project:

1. Create a project and **enable the Google Calendar API**.
2. Create an **OAuth 2.0 Client ID** of type *Web application*; add
   `http://localhost:5173` and your production web origin to *Authorized
   JavaScript origins*.
3. Put the client ID in `.env` as `VITE_GOOGLE_CLIENT_ID` (see
   `.env.example`). The Google Identity Services script is loaded lazily
   when the user first clicks Sync — no head tag needed.
4. Only the `calendar.freebusy` scope is requested; tokens live in memory
   and busy blocks in the user's own localStorage. There is no server side.

> New Google apps start **unverified**: users see an "unverified app" notice
> on the consent screen. That's fine for personal/small use; Google's
> verification process is a later step if the user base grows.

## Contributing

Contributions are welcome — see [CONTRIBUTING.md](.github/CONTRIBUTING.md) and the
[Code of Conduct](.github/CODE_OF_CONDUCT.md). Good first areas: the pure logic
modules (`scheduler`, `priority`, `suggestions`) are self-contained, side-effect-free,
and well-suited to test-driven contributions.

## License

[MIT](LICENSE) © 2026 SajCS
