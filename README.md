# PuraTrip PWA

PuraTrip is a Firebase-backed Progressive Web App for group trip planning, shared expenses, payments, media, documents, live locations, chat, and notifications.

The app is built as one working checkout with separate Firebase Hosting targets for development and production.

## Current Capabilities

- Create and join trips with invite links.
- View a public home page before login.
- Add members by email or verified mobile number.
- Sign in with Google or phone OTP for linked accounts.
- Track expenses, payments, balances, and settlement suggestions.
- Sort dashboard trips by created date, pin priority trips, collapse settled/inactive trips per user, and avoid showing unsorted trips while loading.
- Upload photos and videos with generated thumbnails.
- Preview media inside the app.
- Download single media files or selected media as a zip.
- Upload, organize, preview, download, soft-delete, and restore trip documents.
- Control read/write access for trip documents and folders.
- Create folders in the trip documents area and import nested folders from Google Drive.
- Share live locations on a Google Map.
- Edit rich trip planner content.
- Chat inside each trip with poll support.
- Review trip timelines, trip recaps, and expense analytics.
- Use offline cache and a visible connection status indicator.
- Show versioned What's New release notes after deployments.
- Receive in-app, push, and optional email notifications.
- Use an admin dashboard for data review, broadcast emails, video thumbnail maintenance, and trip date backfill.
- Install the app as a PWA.
- Show low-impact AdSense banner placements.

## Tech Stack

- React 19
- TypeScript
- Vite
- React Router
- Material UI
- React Toastify
- Firebase Authentication
- Firestore
- Firebase Storage
- Firebase Cloud Messaging
- Firebase Cloud Functions
- Firebase Hosting
- vite-plugin-pwa
- JSZip

## Project Structure

```text
src/
  main.tsx                  App entry
  App.tsx                   Theme, providers, routes
  firebase/config.ts        Firebase app, Auth, Firestore, Storage, Messaging
  contexts/                 Shared data cache
  pages/                    Route-level screens
  components/               Tabs, dialogs, layout, notifications
  services/UploadManager.ts Uploads, thumbnails, document uploads
  utils/                    Downloads, zip, notifications, finance logic, SEO
functions/
  index.js                  Cloud Functions
public/
  manifest.json             PWA manifest
  firebase-messaging-sw.js  FCM service worker
  ads.txt                   AdSense seller file
Documentations/
  README.md                 Full documentation index
```

## Routes

| Route | Access | Purpose |
| --- | --- | --- |
| `/login` | Public | Google and phone OTP login |
| `/invite/:tripId` | Public with auth handoff | Join a trip |
| `/support` | Public | Support page |
| `/privacy-policy` | Public | Privacy policy |
| `/terms-of-service` | Public | Terms |
| `/` | Public/protected | Public app information when signed out, trip dashboard when signed in |
| `/profile` | Protected | Profile, photo, verified phone |
| `/admin` | Protected and admin-gated | Admin dashboard |
| `/create-trip` | Protected | Create trip |
| `/trip/:tripId` | Protected | Trip workspace |
| `/trip/:tripId/analytics` | Protected | Trip expense analytics |

## Setup

```powershell
npm.cmd install
npm.cmd --prefix functions install
```

Create local environment values in `.env` as needed. Do not commit real secrets.

Common environment/config values:

```text
VITE_GOOGLE_API_KEY=
VITE_ADSENSE_CLIENT=
VITE_ADSENSE_BANNER_SLOT=
VITE_ADSENSE_HOME_BOTTOM_SLOT=
VITE_ADSENSE_TRIP_BOTTOM_SLOT=
VITE_ADSENSE_SUPPORT_BOTTOM_SLOT=
VITE_ADSENSE_LEGAL_BOTTOM_SLOT=
```

## Development

```powershell
npm.cmd run dev
```

The Vite dev server is configured for:

```text
http://127.0.0.1:3000
```

## Build

```powershell
npm.cmd run build
```

This runs TypeScript build and Vite production bundling into `dist`.

## Deployment

Firebase project:

```text
pura-trip-firebase
```

Hosting targets:

```text
dev  -> puratripdev
prod -> puratrip
```

Deploy dev:

```powershell
npm.cmd run deploy:dev
```

Deploy production:

```powershell
npm.cmd run deploy:prod
```

Deploy functions:

```powershell
npm.cmd run deploy:functions
```

Use `firebase.cmd` directly if the Firebase PowerShell shim is blocked.

## Firebase Cloud Functions

Main backend jobs:

- Recompute trip expense totals.
- Maintain media counts.
- Send push notifications for trip events.
- Send notification emails when SMTP is configured.
- Send admin broadcast emails.
- Provide authenticated `/download` proxy for Storage files.
- Run maintenance callables for counts and legacy trip fields.

SMTP is configured through Firebase Secret Manager secret `RUNTIME_CONFIG`.

## Documentation

Full documentation lives in [Documentations/README.md](Documentations/README.md).

Key root docs:

- [APP_DOCUMENTATION.md](APP_DOCUMENTATION.md)
- [RELEASE_NOTES.md](RELEASE_NOTES.md)
- [architecture.md](architecture.md)
- [DEPLOYMENT.md](DEPLOYMENT.md)
- [memory.md](memory.md)

## Verification Notes

`npm.cmd run build` verifies TypeScript and frontend bundle health. It does not prove deployed Cloud Functions, SMTP email delivery, Firestore rules, FCM delivery, Maps key configuration, or live AdSense fill.
