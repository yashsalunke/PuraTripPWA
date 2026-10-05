# PuraTrip PWA Architecture

## System Overview

PuraTrip is a Firebase-backed React PWA. The browser handles most product workflows with Firebase SDKs. Cloud Functions provide derived data, notifications, email, maintenance, and authenticated file proxying.

## Current implementation notes — October 5, 2026

The frontend uses `DOMPurify` for constrained HTML sanitization, `pdf-lib` for async finance PDF generation, `libphonenumber-js` for phone validation, and `react-helmet-async` for route metadata. Finance create/edit handlers also use a ref-backed duplicate-submit lock. These are client safeguards; deployed behavior still requires live verification.

```text
React PWA
  |
  | Firebase Web SDK
  v
Firebase Auth
Firestore
Storage
Cloud Messaging
Cloud Functions
  |
  +-- SMTP email
  +-- Google Maps
  +-- Google Drive Picker
  +-- AdSense
```

## Frontend Architecture

Core files:

- `src/main.tsx`: React entry.
- `src/App.tsx`: app shell, theme, routes, providers, SEO updates, toast containers.
- `src/firebase/config.ts`: Firebase initialization and FCM helper functions.
- `src/contexts/DataCacheContext.tsx`: warm cache for trip data.
- `src/pages/TripDetails.tsx`: main trip workspace orchestrator.
- `src/config/releaseNotes.ts`: versioned release notes for the What's New popup.

The app uses lazy-loaded routes and trip sections. Firebase services are separated into core, Firestore, Storage, and messaging/Functions vendor chunks.

## Routing

| Route | Component | Access |
| --- | --- | --- |
| `/login` | `Login` | Public |
| `/invite/:tripId` | `Invite` | Public with auth handoff |
| `/support` | `Support` | Public |
| `/privacy-policy` | `PrivacyPolicy` | Public |
| `/terms-of-service` | `TermsOfService` | Public |
| `/` | `Home` | Public app info when signed out; protected dashboard when signed in |
| `/profile` | `Profile` | Protected |
| `/create-trip` | `CreateTrip` | Protected |
| `/trip/:tripId` | `TripDetails` | Protected |
| `/trip/:tripId/analytics` | `TripAnalytics` | Protected |

## Data Flow

```text
User action
  -> React handler
  -> Firebase SDK write
  -> Firestore/Storage
  -> Cloud Function trigger when applicable
  -> Firestore realtime listener
  -> React state update
  -> UI rerender
```

Trip pages use both one-time fetches and realtime listeners. The one-time fetch gives faster direct URL loads. Realtime listeners keep participants synchronized.

## Trip Workspace

`TripDetails.tsx` owns trip data and passes it to tab components:

- `FinancesTab`
- `MediaTab`
- `DocumentsTab`
- `ParticipantsTab`
- `LocationsTab`
- `PlannerTab`
- `ChatTab`
- `TripTimelineTab`
- `TripRecapTab`
- `TripAnalytics`

Desktop navigation uses MUI tabs. Mobile uses compact icon buttons with the active section label.

## Backend Architecture

Cloud Functions are in `functions/index.js` and run on Node.js 22.

Responsibilities:

- Recompute expense totals.
- Maintain media counts.
- Send push notifications.
- Send notification emails.
- Send manual and automatic payment reminders for unpaid settlements.
- Run migration/recompute callables.
- Stream protected Storage files through `/download`.

## Storage Architecture

```text
trips/{tripId}/media/{generatedId}-{filename}
trips/{tripId}/thumbnails/{generatedId}.jpg
trips/{tripId}/documents/{generatedId}-{filename}
users/{uid}/profile-photo.{extension}
```

Media and document metadata live in Firestore. Large binary files live in Storage.

## Firestore Model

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
operationalEvents/{eventId}
```

Important design choice: trip membership is stored as user email strings in `trips.users`. User profile documents are keyed by Firebase Auth UID.

## PWA Architecture

`vite-plugin-pwa` provides:

- Web app manifest.
- Auto-updating service worker.
- Workbox precache.

Firebase Hosting sets no-cache headers for the app shell and service worker, and long immutable caching for hashed assets.

Firestore persistent local cache supports offline-friendly reads for recently loaded data. `WhatsNewDialog` stores the last seen release id locally and, for logged-in users, on `users/{uid}`.

## Deployment Architecture

Single working checkout:

```text
C:\Users\yash3\OneDrive\Documents\PuraTripPWA
```

Firebase project:

```text
pura-trip-firebase
```

Hosting targets:

- `dev` -> `puratripdev`
- `prod` -> `puratrip`

Normal flow:

```powershell
npm.cmd run build
npm.cmd run deploy:dev
npm.cmd run deploy:prod
```

## Scaling Notes

- Cloud Function recompute tasks scan all trips and should run during maintenance windows.
- The `photos` collection stores both images and videos; future schema cleanup could rename it to `media`.
- Firestore and Storage security depend on deployed rules, which should be reviewed separately.
