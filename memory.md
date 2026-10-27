# Project Memory for PuraTrip PWA

> Legacy reference. Current project memory is [.codex-context.md](.codex-context.md); current engineering contracts are in [DeveloperDocumentation](DeveloperDocumentation/README.md). The older notes below are retained as history and may describe superseded behavior. Do not use them as current access, privacy, command or deployment instructions.

## Current Project Summary

PuraTrip is a React, TypeScript, Vite, and Firebase PWA for group trip planning. It supports trips, participants, shared finances, payments, media, documents, live locations, planner content, chat, polls, timeline, recap, analytics, notifications, offline cache, release notes, and PWA installation.

## Current Working Model

- Use `C:\Users\yash3\OneDrive\Documents\PuraTripPWA` as the single working checkout.
- Do not use the old Dev-to-PWA copy workflow for normal changes.
- Firebase project is `pura-trip-firebase`.
- Hosting target `dev` maps to `puratripdev`.
- Hosting target `prod` maps to `puratrip`.
- Use `firebase.cmd` if PowerShell blocks the Firebase CLI shim.

## Important Commands

```powershell
npm.cmd run dev
npm.cmd run build
npm.cmd run deploy:dev
npm.cmd run deploy:prod
npm.cmd run deploy:functions
```

## Main Architecture

- `src/main.tsx`: React entry.
- `src/App.tsx`: routes, theme, providers, SEO updates, toasts.
- `src/firebase/config.ts`: Firebase initialization.
- `src/pages/TripDetails.tsx`: main trip workspace.
- `src/pages/Home.tsx`: public home, dashboard sorting, pinning, and per-user settled grouping.
- `src/pages/TripAnalytics.tsx`: trip finance analytics.
- `src/config/releaseNotes.ts`: What's New release id and content.
- `src/services/UploadManager.ts`: media/document upload, thumbnails, download proxy fetches.
- `src/utils/tripUtils.ts`: balance and settlement calculations.
- `functions/index.js`: Cloud Functions.
- `firebase.json`: Hosting targets, cache headers, `/download` rewrite.
- `Documentations/`: full documentation pack.

## Product Areas

- Google login and linked-phone OTP login.
- Profile name, photo, verified phone number.
- Public home for signed-out visitors.
- Dashboard of active trips with newest-first sorting, per-user pins, and per-user settled grouping.
- Trip creation with email or phone participant lookup.
- Invite link join flow.
- Finances with guarded expense/payment writes.
- Media upload, thumbnails, in-app preview, sort/group, bulk download/delete.
- Documents with folders, Google Drive folder import, selection, in-app preview, downloads, and owner-only delete.
- Participants management.
- Live locations with Google Maps and throttled writes.
- Planner rich HTML content.
- Chat messages and polls.
- Trip timeline, recap, and analytics.
- Offline status and Firestore persistent local cache.
- Versioned What's New popup after deployments.
- In-app, push, and optional email notifications.
- Bottom-of-content AdSense banners.

## Firestore Shape

```text
users/{uid}
trips/{tripId}
trips/{tripId}/expenses/{expenseId}
trips/{tripId}/payments/{paymentId}
trips/{tripId}/photos/{photoId}
trips/{tripId}/documents/{documentId}
trips/{tripId}/messages/{messageId}
trips/{tripId}/locations/{userEmail}
notifications/{notificationId}
admin/{adminDocId}
```

## Implementation Notes

- Trip membership is email-based in `trips.users`.
- User profiles are UID-keyed in `users`.
- Firestore realtime listeners are the main sync mechanism.
- `DataCacheContext` warms common trip data.
- Finance submit handlers use an in-progress ref and visible progress label.
- Finance UI leads with extra-compact settlement lines for every suggested payment involving the logged-in user; detailed balances, controls, and history remain secondary.
- Expenses in `FinancesTab` render directly from the real-time `expenses` prop from `TripDetails`; do not shadow it with a paginated fetch.
- Finance count chips focus their matching Expenses or Payments section, expand it on compact screens, and briefly highlight it.
- Cloud Functions maintain `totalAmount`, `expenseCount`, and `photoCount`.
- Media thumbnails are stored under `trips/{tripId}/thumbnails`.
- Video thumbnail version is `VIDEO_THUMBNAIL_VERSION = 2`.
- Documents live in `trips/{tripId}/documents`; folders use `type: "folder"`.
- User dashboard preferences live on `users/{uid}` as `pinnedTripIds`, `settledTrips`, and `lastSeenReleaseId`.
- Authenticated downloads use the `/download` rewrite to `downloadFile`.
- SMTP email uses Firebase Secret Manager secret `RUNTIME_CONFIG`.

## Verification Notes

- Run `npm.cmd run build` after frontend changes.
- `npm.cmd run build` passed on 2026-08-21 after the Finance chip focus, real-time Expenses list, and compact settlement UI updates.
- A successful build does not verify deployed Cloud Functions, SMTP, FCM, Firestore rules, Storage rules, Google Maps, or AdSense fill.
- For video thumbnail rebuild failures, verify `downloadFile` is deployed and inspect proxy errors.
- For deployment, verify dev target before prod target when possible.

## Documentation

Root docs:

- `README.md`
- `APP_DOCUMENTATION.md`
- `architecture.md`
- `DEPLOYMENT.md`
- `memory.md`

Detailed docs:

- `Documentations/README.md`
