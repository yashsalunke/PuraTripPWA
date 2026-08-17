# Deployment Guide

## Prerequisites

- Node.js compatible with the project dependencies.
- Firebase CLI.
- Access to Firebase project `pura-trip-firebase`.
- Required environment variables in `.env` for local-only configuration.
- SMTP `RUNTIME_CONFIG` secret if email delivery is required.

## Install

```powershell
npm.cmd install
npm.cmd --prefix functions install
```

## Build

```powershell
npm.cmd run build
```

This runs TypeScript build and Vite production bundling. Output goes to `dist`.

## Firebase Configuration

`.firebaserc` maps:

```text
default project: pura-trip-firebase
hosting target dev: puratripdev
hosting target prod: puratrip
```

`firebase.json` defines two Hosting targets with the same `dist` public folder, cache headers, `/download` rewrite, and SPA fallback to `/index.html`.

## Deploy Development Hosting

```powershell
npm.cmd run deploy:dev
```

Equivalent flow:

```powershell
npm.cmd run build
firebase.cmd deploy --only hosting:dev
```

## Deploy Production Hosting

```powershell
npm.cmd run deploy:prod
```

Equivalent flow:

```powershell
npm.cmd run build
firebase.cmd deploy --only hosting:prod
```

## Deploy Functions

```powershell
firebase.cmd deploy --only functions
```

To deploy only the download proxy:

```powershell
firebase.cmd deploy --only functions:downloadFile
```

## Post-Deploy Verification

Verify:

- App loads on the hosting URL.
- Login works.
- Dashboard loads trips.
- Trip details loads direct URL refresh.
- Create expense and payment works once per click.
- Media upload shows progress and creates thumbnails.
- Media preview opens in-app.
- Single and bulk downloads work.
- Invite link adds the signed-in user.
- Admin page blocks non-admin users.
- Admin broadcast test email sends if SMTP is configured.
- PWA install prompt/manifest is available.

## Release Notes Template

```markdown
# Release: YYYY-MM-DD

## Changed
- 

## Verified
- `npm.cmd run build`
- 

## Not Verified
- 

## Deployment
- Hosting target:
- Functions:
```

