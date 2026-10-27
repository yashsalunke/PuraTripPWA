# Developer onboarding

Read [.codex-context.md](../.codex-context.md) before changes. This folder is the technical source of truth; [Documentations](../Documentations/README.md) is written for users.

## Prerequisites

Use Node/npm compatible with the lockfile, Node.js 22 for Functions, Git and Firebase CLI. Emulator tests also require Java compatible with the installed Firebase tooling. On Windows use PowerShell with `npm.cmd`, `npx.cmd` and `firebase.cmd`.

## Setup and local checks

```powershell
npm.cmd install
npm.cmd --prefix functions install
Copy-Item .env.example .env
npm.cmd run typecheck
npm.cmd test
npx.cmd vite build
git diff --check
```

Use approved development values. Never commit secrets or assume the dev Hosting target has an isolated database: both Hosting targets use the same Firebase project. Keep `VITE_ADSENSE_CONSENT_READY=false` until the external consent setup is verified.

`npm.cmd run dev` starts development. `npm.cmd run build` typechecks/bundles without changing the version. Maintain only `package.json.version` in `YYYY.MM.DD.N` form; Vite injects it into the app and generates the update manifest in `dist`. Hosting/full deployment scripts run the date-aware bump script once and synchronise lockfile metadata. Functions-only deployment does not bump it.

## Code-reading path

Start with `src/main.tsx`, `src/App.tsx`, `src/contexts/PrivacyContext.tsx`, `src/contexts/DataCacheContext.tsx`, `src/pages/Home.tsx` and `src/pages/TripDetails.tsx`. Then read Firebase configuration, `functions/index.js`, `functions/privacy.js`, `functions/privacyPolicy.js`, both rules files and `firebase.json`.

Privacy choices is public and remains usable before eligibility and after withdrawal. Full user-profile collection reads are forbidden; use the scoped callables described in [data access](./05-firebase-and-data-access.md).

## Validation and release

See [testing](./08-testing-and-release-checklist.md) and [privacy operations](./PrivacyAndDPDP.md). Run syntax checks for changed Functions modules and lint changed source. Track unrelated full-repository lint failures separately.

Changes must leave implementation, relevant tests, user/developer documentation, consent/version behavior and release requirements consistent. Local checks do not verify live configuration. Do not deploy without a request or existing release authorisation.
