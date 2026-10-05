# Developer onboarding

## Current implementation update — October 5, 2026

Review the current release notes and testing checklist for finance duplicate-submit protection and maintained utility libraries before making changes.

## Prerequisites

- Node.js compatible with the repository lockfile and Firebase Functions Node 22.
- npm, Git, Firebase CLI, and a Firebase account with the required project access.
- PowerShell on Windows. Use `npm.cmd`, `npx.cmd`, and `firebase.cmd`.

## First setup

```powershell
npm.cmd install
Copy-Item .env.example .env
npm.cmd run build
npm.cmd run lint
npm.cmd test
```

Fill `.env` only with approved development values. Never copy production secrets into local files or source control.

## Daily commands

```powershell
npm.cmd run dev
npm.cmd run build
npm.cmd run lint
npm.cmd test
git status --short
git diff --check
```

Functions syntax check:

```powershell
node --check functions/index.js
```

## First code-reading path

Start at `src/main.tsx`, then `src/App.tsx`, `src/contexts/AuthContext.tsx`, `src/contexts/DataCacheContext.tsx`, `src/pages/Home.tsx`, and `src/pages/TripDetails.tsx`. Then read `src/firebase/config.ts`, `functions/index.js`, `firestore.rules`, `storage.rules`, and `firebase.json`.

## Definition of done

The change is complete only when the implementation, tests, relevant documentation, release notes, versioning behavior, and deployment notes agree.
