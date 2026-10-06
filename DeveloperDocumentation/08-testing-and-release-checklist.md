# Testing and release checklist

## Current implementation update — October 5, 2026

- Test rapid finance double-clicks and invalid-form retry behavior.
- Test CSV export and async PDF export.
- Test phone normalization, sanitized HTML, and route metadata.
- Record live Firebase, PWA, push, consent, and device checks separately.

## Before merge

- `npm.cmd run lint`
- `npm.cmd test`
- `npm.cmd run test:rules`
- `npm.cmd run smoke:deployment` against the deployed environment

E2E browser suite:

```powershell
$env:E2E_BASE_URL='https://test.example.com'
$env:E2E_AUTH_STATE='e2e/.auth/member.json'
$env:E2E_TRIP_URL='https://test.example.com/trip/seeded-trip'
$env:E2E_INVITE_URL='https://test.example.com/invite/seeded-trip'
$env:E2E_NON_MEMBER_TRIP_URL='https://test.example.com/trip/seeded-trip'
npm.cmd run test:e2e
```

Use disposable accounts for E2E. Set `E2E_ALLOW_DESTRUCTIVE=true` only when testing the account-deletion confirmation flow.

GitHub Actions runs these checks automatically for pushes to `main` and pull requests. The dependency audit fails on high or critical vulnerabilities, and the rules job requires Java 21+ for Firebase Emulators.
- `npx.cmd tsc -b --pretty false`
- `npm.cmd run build`
- `git diff --check`
- `node --check functions/index.js` when Functions changed
- Review rules, `.env.example`, docs, release notes, and generated version changes.

## Manual smoke test

Login, create/open a trip, invite/join, edit itinerary, add expense, record payment, open Finances, upload/download media, use chat/notifications, test offline/online recovery, sign out, and check mobile navigation.

For security-sensitive changes, test unauthorized user, non-member, admin preview, expired/deleted data, duplicate submission, and direct URL access.

## Release record

Document the release id, user-visible changes, migration/function/rules impact, deployment targets, rollback plan, local checks, and what remains unverified. Do not claim live success from local checks.
