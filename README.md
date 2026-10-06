# PuraTrip PWA

PuraTrip is a Firebase-backed Progressive Web App for group trip planning, shared expenses, payments, media, documents, live locations, chat, and notifications.

The app is built as one working checkout with separate Firebase Hosting targets for development, staging, and production. Releases promote one built artifact through those environments.

## Current Capabilities

- Create and join trips with invite links.
- View a public home page before login.
- Add members by email or verified mobile number.
- Sign in with Google or phone OTP for linked accounts.
- Track expenses, payments, balances, group-wide settlement suggestions, advanced expense filters, and downloadable CSV/PDF finance reports.
- Sort dashboard trips by created date, pin priority trips, collapse settled/inactive trips per user, and avoid showing unsorted trips while loading.
- Upload photos and videos with generated thumbnails.
- Preview media inside the app.
- Download single media files or selected media as a ZIP with mobile-friendly controls and progress.
- Upload, organize, preview, download, soft-delete, and restore trip documents.
- Control read/write access for trip documents and folders.
- Create folders in the trip documents area and import nested folders from Google Drive.
- Share live locations on a Google Map.
- Edit rich trip planner content.
- Build a shared day-by-day itinerary with times, places, owners, statuses, ordering, reminders, and Google Calendar export.
- Chat inside each trip with poll support.
- Compare destinations, hotels, and activities with ranked voting, deadlines, and a confirmed final choice.
- Keep emergency contacts, insurance, bookings, addresses, and key documents in a downloadable offline trip pack.
- See cached, pending-sync, and edit-conflict states for offline-capable Decision and Emergency Pack changes.
- Review trip timelines, live dashboards, and expense analytics.
- Open a live Trip Dashboard with upcoming itinerary activities, settlements, decisions, checklist progress, emergency-pack readiness, activity, spending highlights, and shortcuts to key sections.
- Use the collapsed Trip Assistant to ask about balances, trip cost, shares, biggest expenses, payments, itinerary, decisions, checklist items, documents, members, and recent changes.
- View assistant answers with member names, formatted totals, progress indicators, and links to the related trip section.
- Navigate through six main trip sections: Dashboard, Plan, Finances, Files, Updates, and Trip Info, with compact internal tabs for grouped tools.
- Search the current trip beside its notification bell, or search every joined trip from the main navigation, then open matching content in its trip section.
- Use offline cache and a visible connection status indicator.
- Show versioned What's New release notes after deployments.
- Receive in-app, push, and optional email notifications.
- Send payment reminders manually or receive automatic reminders for unpaid settlements.
- Install the app as a PWA.
- Show low-impact AdSense banners only on public Support, Privacy Policy, and Terms pages.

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
staging -> puratripstaging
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

For controlled promotion, use the GitHub Actions `Promote release` workflow. It requires protected `development`, `staging`, and `production` environments and deploys the same artifact sequentially.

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
- Send scheduled itinerary reminders to activity owners or the full trip group.
- Send timely payment reminders for unpaid settlements.
- Send notification emails when SMTP is configured.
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

`npm.cmd run test` runs the local regression tests. `npm.cmd run build` verifies TypeScript and frontend bundle health. Neither proves deployed Cloud Functions, SMTP email delivery, Firestore rules, FCM delivery, Maps key configuration, or live AdSense fill.

## Recent implementation notes

- Finance writes guard against rapid duplicate submissions.
- Finance PDF export uses `pdf-lib`; CSV export remains available.
- Sanitization, phone validation, and route metadata use maintained libraries.
- Home balance wording uses `You pay` and `You get`.
- Local checks do not prove deployed Firebase, PWA, push, consent, or device behavior.
# Developer handoff

Engineering onboarding, coding standards, implementation methods, Firebase architecture, infrastructure, testing, security, and troubleshooting are maintained in [DeveloperDocumentation](./DeveloperDocumentation/README.md). Product and operations documentation remains in [Documentations](./Documentations/README.md).
