# Technical Architecture

## High-Level Design

PuraTrip is a client-heavy Firebase PWA. The browser handles most user workflows and writes directly to Firestore/Storage using Firebase SDKs. Cloud Functions handle derived values, notifications, email, maintenance, and authenticated file proxying.

## Current implementation update — October 5, 2026

Client utilities use `DOMPurify`, `libphonenumber-js`, `pdf-lib`, and `react-helmet-async` for sanitization, phone normalization, finance PDF bytes, and document metadata. Finance writes retain a ref-backed duplicate-submit guard.

```text
Browser PWA
  React + MUI + React Router
  Firebase Web SDK
        |
        | Authenticated SDK calls
        v
Firebase
  Authentication
  Firestore
  Storage
  Cloud Messaging
  Cloud Functions
        |
        v
  Email SMTP, AdSense, Google Maps, Google Drive Picker
```

## Frontend Entry Points

- `src/main.tsx`: creates the React root and loads global CSS/PWA update handling.
- `src/App.tsx`: defines theme, providers, notifications, router, protected routes, SEO updates, and footer.
- `src/firebase/config.ts`: initializes Firebase app, Auth, Firestore, Storage, Messaging, and notification permission helpers.
- `src/config/releaseNotes.ts`: stores the current release id and release-note content.
- `src/components/WhatsNewDialog.tsx`: shows release notes once per release.

## Routing

Routes are lazy-loaded in `src/App.tsx`.

| Route | Access | Purpose |
| --- | --- | --- |
| `/login` | Public | Google and phone OTP sign-in |
| `/invite/:tripId` | Public with auth handoff | Join trip by invite |
| `/support` | Public | Support page |
| `/privacy-policy` | Public | Privacy policy |
| `/terms-of-service` | Public | Terms |
| `/` | Public/protected | Public information when signed out; user trip dashboard when signed in |
| `/profile` | Protected | Profile and phone linking |
| `/create-trip` | Protected | Create trip |
| `/trip/:tripId` | Protected | Trip workspace |
| `/trip/:tripId/analytics` | Protected | Trip finance analytics |

## State Management

The app uses:

- React local state for form and tab state.
- Firestore realtime listeners for persistent collaborative data.
- Firestore persistent local cache for offline-friendly reads.
- `DataCacheContext` for lightweight warm-cache trip data.
- Singleton `UploadManager` for upload lifecycle and aggregate upload toasts.

There is no global Redux-style store. Firestore is the main source of truth.

## Realtime Data Pattern

Trip pages use a two-step load strategy:

1. One-time `getDoc`/`getDocs` fetches recent data quickly for cold loads.
2. `onSnapshot` listeners subscribe to the trip document and subcollections.

This keeps direct URL refreshes responsive while preserving realtime collaboration.

## Component Structure

| Path | Responsibility |
| --- | --- |
| `src/pages` | Route-level screens |
| `src/components` | Tabs, dialogs, layout, notifications, protected route |
| `src/contexts` | Shared React context |
| `src/services` | Upload and media processing services |
| `src/utils` | Business logic and helpers |
| `functions` | Firebase Cloud Functions |
| `public` | Manifest, service worker, icons, robots, sitemap, ads.txt |

## Trip Workspace Composition

`TripDetails.tsx` owns the trip-level state and passes focused props into tab components:

- `FinancesTab`: financial lists, balances, settlements, actions.
- `MediaTab`: media grid, preview, sort/group, selection, downloads.
- `DocumentsTab`: document upload/list/preview/download/delete and Google Drive folder import.
- `ParticipantsTab`: members and member mutations.
- `LocationsTab`: live location sharing and map.
- `PlannerTab`: rich trip planning content.
- `ChatTab`: realtime trip messages.
- `TripTimelineTab`: chronological activity feed with grouped media/document batches.
- `TripRecapTab`: trip recap summary.
- `TripAnalytics`: expense and balance charts.

## Build Design

Vite builds the app with manual chunks:

- React/router vendor chunk.
- MUI vendor chunk.
- Utility chunk for toast/zip.
- Separate page chunks for lazy routes.
- Grouped component chunks for tabs and dialogs.

Production build runs:

```powershell
npm.cmd run build
```

The build command runs TypeScript project build and Vite bundling.

## PWA Design

`vite-plugin-pwa` registers an auto-updating service worker. Workbox precaches common asset types. Firebase Hosting headers disable caching for app shell and service worker files while allowing long-term immutable caching for hashed assets.

## Backend Design

Cloud Functions use the Firebase Functions v1 compatibility API with Node.js 22 runtime. Main responsibilities:

- Maintain aggregate trip totals.
- Maintain media count.
- Send push and email notifications.
- Send manual and automatic payment reminders.
- Run maintenance callables.
- Proxy authenticated downloads for Storage files.

## External Integrations

- Firebase Authentication for identity.
- Firestore for primary data.
- Firebase Storage for media, documents, thumbnails, and profile photos.
- Firebase Cloud Messaging for push notifications.
- Nodemailer SMTP for emails.
- Google Maps JavaScript API for live location map.
- Google Drive Picker and Drive API for folder import.
- Google AdSense for non-intrusive banner ads.
