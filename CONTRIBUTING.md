# Contributing to KillADHD

Thanks for your interest in KillADHD. This is a small open-source project built to
help people with ADHD get through their day. Contributions of all kinds are welcome —
code, docs, bug reports, and ideas.

Please note this is maintained in spare time. Reviews and responses may not be
immediate, and not every feature request will fit the project's scope. That's okay —
open an issue and let's talk.

## Ways to contribute

- **Report bugs** — open an issue with steps to reproduce, your OS, and what you
  expected.
- **Suggest features** — open an issue describing the problem you're trying to solve
  (not just the solution). Check [DESIGN.md](DESIGN.md) first to see if it's already
  planned or intentionally out of scope.
- **Improve docs** — fixes to the README, user guide, or design doc are always
  welcome.
- **Write code** — see below.

## Good first contributions

The **pure logic modules** (`scheduler`, `priority`, `suggestions`) are the best
place to start. They're well-specified in [DESIGN.md §7](DESIGN.md), have no UI or
database entanglement, and are ideal for test-driven contributions. Adding edge-case
tests to these modules is genuinely valuable.

## Development setup

See the [README](README.md#getting-started-development) for prerequisites and how to
run the app and tests.

```bash
npm install
npm run tauri dev     # run the app
npm test              # run the logic tests
```

## Code guidelines

- **TypeScript strict mode.** Avoid `any`, especially in logic modules.
- **Keep logic pure.** Scheduling, priority, and suggestion logic must be pure
  functions (state in → new state out) with no side effects. UI, database, and
  timers stay out of these modules.
- **Test the logic.** Any change to a logic module should come with tests.
- **Match the existing style.** Keep components small and readable.

## Commit style

This project uses [Conventional Commits](https://www.conventionalcommits.org/) and
commits in small, self-contained units — ideally one commit per new module, method,
or feature:

```
feat(scheduler): add cascading end-of-day roll-over
fix(timer): correct elapsed time after pause
test(priority): cover 24h escalation boundary
docs(user-guide): clarify the enforcement loop
```

## Pull requests

1. Fork the repo and create a branch from `main`.
2. Make your change with tests where relevant.
3. Ensure `npm test` passes and the app builds.
4. Open a PR describing **what** changed and **why**. Link any related issue.

## Code of Conduct

By participating you agree to abide by the [Code of Conduct](CODE_OF_CONDUCT.md).

## License

By contributing, you agree that your contributions will be licensed under the
project's [MIT License](LICENSE).
