# Troubleshooting and known risks

## Current implementation update — October 5, 2026

- PDF export is asynchronous; callers must await `buildFinancePdf`.
- Sanitization, phone parsing, and metadata depend on their libraries being bundled.
- The client lock reduces rapid-click duplicates but does not replace backend authorization.

## Common issues

- Auth popup/CSP problems: inspect deployed Hosting headers and authorized domains, not only local config.
- Stale PWA assets: verify version metadata, service worker update behavior, and cache headers; preserve Auth storage.
- Missing names: normalize email casing and load only profiles referenced by the trip.
- Incorrect balances: inspect `balanceSummary`, expense/payment triggers, and recompute tools.
- Notification failures: verify consent, token registration, provider credentials, deployed Functions, and rules.
- Build access errors on Windows: retry after checking file locks around Vite config and inspect `git status` for generated changes.

## Known engineering risks

- Some older data may not have server-maintained summaries.
- Large trip/media reads need continued pagination and on-demand loading work.
- Local source/build checks cannot prove deployed Hosting, Firebase rules, Functions, email, push, CMP, analytics, or device behavior.
- Scheduled jobs and cleanup require production monitoring and rollback planning.

Record new issues with reproduction steps, affected environment, logs without secrets, suspected boundary, fix, and verification status.
