# Implementation Prompt — KillADHD

Paste this to Claude Fable 5 (or Claude Code) to drive the build. It assumes
`DESIGN.md` is present in the repo and should be read first.

---

## Role and objective

You are implementing **KillADHD**, a local-first, enforcing ADHD task tracker
desktop app. The full specification is in `DESIGN.md` in this repository. **Read
`DESIGN.md` in full before writing any code**, and treat it as the source of truth.
Build **Phases 1 through 4** as defined there. **Do not** implement Phase 5 (mobile,
sync, CRDTs, encryption, accounts) — it is explicitly out of scope.

## Stack (per DESIGN.md §4)

Tauri 2 + React + TypeScript + Vite + Tailwind CSS. Local storage via SQLite
(`tauri-plugin-sql`). State via Zustand. Dates via date-fns. Tests via Vitest.

## How to work

Proceed **phase by phase, in order**. Within a phase, build in this sequence:
data model & migrations → pure logic modules → state stores → UI → tests. Do not
start a later phase until the earlier one builds, runs, and its logic tests pass.

### Commit discipline (required)

Make a **separate git commit for each new class, method, module, or self-contained
feature**, with a clear message. Use Conventional Commits:

- `feat(scope): ...` new functionality
- `test(scope): ...` tests
- `fix(scope): ...` fixes
- `chore(scope): ...` tooling/config
- `docs(scope): ...` documentation

Commit as you go, not in one large batch. The git history should read as a clear
narrative of the build. Never commit secrets; respect `.gitignore`.

### Quality bar

- **Pure logic must be pure.** All scheduling, priority-escalation, and suggestion
  logic goes in standalone modules of pure functions (state in → new state out),
  with no UI/DB/timer side effects. These are the most important things to get
  right and to unit-test (see DESIGN.md §7, §10).
- TypeScript strict mode on. No `any` in logic modules.
- Handle edge cases explicitly (empty schedules, deadline exactly at a boundary,
  cascading roll-overs, escalation never de-escalating).
- Keep the UI simple and legible; priority quadrants render as the colours in
  DESIGN.md §6.

## Phase-by-phase deliverables

**Phase 1 — Enforcing core.** Task CRUD with duration; single active task + timer;
the enforcement loop exactly as specified (DESIGN.md §7.1) including the
non-dismissable dialog and the extension re-prompt loop; push-back on extension
(§7.2); Eisenhower colour categories; SQLite persistence; a plain main window. This
phase alone must be a usable app.

**Phase 2 — Scheduling intelligence.** Start/end/done-by-latest fields; deadline
constraint enforcement (§7.3); end-of-day roll-over (§7.4); priority auto-escalation
with the explicit rule table (§7.5).

**Phase 3 — CurrentTaskView widget.** Always-on-top, frameless, draggable,
pinnable mini-window (§8). Implement per-platform window handling and a graceful
fallback where always-on-top is unavailable. Note the Linux/Wayland/Hyprland risk
called out in the design.

**Phase 4 — Auto-suggestions (greedy).** The simple greedy planner of §7.6 that
proposes deferrals for accept/adjust. Do not build a multi-day optimiser.

## Build & open-source requirements

- Ensure the app **builds for macOS, Linux, and Windows** (DESIGN.md §9).
- Add a **GitHub Actions** workflow with a build matrix (`macos-latest`,
  `ubuntu-latest`, `windows-latest`) that builds the app and produces installers on
  tag pushes.
- Keep `README.md`, `USER_GUIDE.md`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`,
  the `LICENSE`, and issue templates accurate as the app evolves. Update the README
  build/run instructions to match reality.
- Provide `.gitignore` appropriate to a Tauri + Node project.

## When you finish a phase

Summarise what was built, list the commits made, state how to run and test it, and
note anything deferred or any platform-specific caveat discovered (especially for
the Phase 3 widget). Then continue to the next phase.

## First actions

1. Read `DESIGN.md`.
2. Scaffold the Tauri + React + TypeScript + Vite project and commit the scaffold.
3. Wire Tailwind, Zustand, date-fns, SQLite plugin, Vitest; commit config.
4. Begin Phase 1: data model + migrations first.
