# Deployment Guide

## Current implementation update — October 5, 2026

The current code includes finance duplicate-submit protection and maintained libraries for PDF export, sanitization, phone validation, and route metadata. These changes do not confirm successful deployment.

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

## Release Notes

Before deploying a user-facing release:

1. Update `src/config/releaseNotes.ts`.
2. Change `CURRENT_RELEASE.id` to a new release id.
3. Add major enhancements, minor enhancements, and bug fixes to the release sections.
4. Update `RELEASE_NOTES.md` for the permanent changelog.

The app shows the What's New dialog once per release id. Logged-in users store `lastSeenReleaseId` on `users/{uid}` and the browser also stores the seen release id locally. If the profile lookup fails, signed-in users still see the popup.

The deploy pre-step automatically bumps the website version manifest. Keep `src/config/appVersion.ts` and `public/app-version.json` consistent when making a manual version change; do not bump the version during ordinary local development.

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
- Signed-out home page loads without exposing user data.
- Login works.
- Dashboard loads trips.
- Dashboard sorting, pinning, and per-user settled grouping work.
- Trip details loads direct URL refresh.
- Trip analytics opens from trip header.
- Create expense and payment works once per click.
- Media upload shows progress and creates thumbnails.
- Media preview opens in-app.
- Timeline and recap tabs render.
- Single and bulk downloads work.
- Documents preview inside the app.
- Google Drive folder import works in the configured OAuth environment.
- Invite link adds the signed-in user.
- What's New popup appears for a new release id and does not repeat after dismissal.
- PWA install prompt/manifest is available.

## Release Notes Template

```markdown
# Release: YYYY-MM-DD

## Major Enhancements
- 

## Minor Enhancements
-

## Bug Fixes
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
