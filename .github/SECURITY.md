# Security Policy

KillADHD is a local-first app: your tasks live only on your device (SQLite on
desktop, browser storage on web). There is no KillADHD server and no account
system, which keeps the attack surface small — but bugs are still possible.

## Reporting a vulnerability

Please **do not open a public issue for security problems**. Instead, use
GitHub's private reporting: go to the repository's **Security** tab →
**Report a vulnerability** (GitHub Security Advisories). You'll get a
response as soon as possible, normally within a week.

Please include steps to reproduce, the platform (desktop OS or browser), and
the app version (shown in the footer).

## Scope notes

- Auto-updates are signature-verified (minisign) and fetched over HTTPS from
  this repository's GitHub Releases. Reports about update integrity are
  especially welcome.
- The optional Google Calendar integration is read-only free/busy, client-side
  only, and stores busy times locally. It never writes to Google Calendar.
