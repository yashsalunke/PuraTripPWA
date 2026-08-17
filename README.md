# PuraTrip PWA

PuraTrip is a Firebase-backed Progressive Web App for group trip planning, shared expenses, payments, media, documents, live locations, chat, and notifications.

The app is built as one working checkout with separate Firebase Hosting targets for development and production.

## Current Capabilities

- Create and join trips with invite links.
- Add members by email or verified mobile number.
- Sign in with Google or phone OTP for linked accounts.
- Track expenses, payments, balances, and settlement suggestions.
- Upload photos and videos with generated thumbnails.
- Preview media inside the app.
- Download single media files or selected media as a zip.
- Upload, organize, open, download, and delete trip documents.
- Create folders in the trip documents area.
- Share live locations on a Google Map.
- Edit rich trip planner content.
- Chat inside each trip.
- Receive in-app, push, and optional email notifications.
- Use an admin dashboard for data review, broadcast emails, and video thumbnail maintenance.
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
| `/` | Protected | Trip dashboard |
| `/profile` | Protected | Profile, photo, verified phone |
| `/admin` | Protected and admin-gated | Admin dashboard |
| `/create-trip` | Protected | Create trip |
| `/trip/:tripId` | Protected | Trip workspace |

## Setup

```powershell
npm.cmd install
npm.cmd --prefix functions install
```

Create local environment values in `.env` as needed. Do not commit real secrets.

Common environment/config values:

```text
VITE_GOOGLE_MAPS_API_KEY=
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
- [architecture.md](architecture.md)
- [DEPLOYMENT.md](DEPLOYMENT.md)
- [memory.md](memory.md)

## Verification Notes

`npm.cmd run build` verifies TypeScript and frontend bundle health. It does not prove deployed Cloud Functions, SMTP email delivery, Firestore rules, FCM delivery, Maps key configuration, or live AdSense fill.

