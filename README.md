# PuraTrip PWA

PuraTrip is a Firebase-backed Progressive Web App for group trip planning, shared expenses, payments, media, documents, live locations, chat, and notifications.

YS Digi Solutions operates PuraTrip for adults aged 18 and over. Privacy/grievance contact: **puratripapp@gmail.com**. The app records settlements; it does not transfer or hold money.

The app uses one checkout with two Firebase Hosting targets sharing the same Auth, Firestore, Storage and Functions backend.

## Current Capabilities

- Create and join trips with invite links.
- View a public home page before login.
- Add members by email, invite, or verified mobile number when that person has separately enabled phone discovery.
- Sign in with Google or phone OTP for linked accounts.
- Track expenses, payments, balances, group-wide settlement suggestions, advanced expense filters, and downloadable CSV/PDF finance reports.
- Sort dashboard trips by created date, pin priority trips, collapse settled/inactive trips per user, and avoid showing unsorted trips while loading.
- Upload photos and videos with generated thumbnails.
- Preview media inside the app.
- Download single media files or selected media as a ZIP with mobile-friendly controls and progress.
- Upload, organize, preview, download, soft-delete, and restore trip documents.
- Manage document/folder access choices in the UI; server rules currently enforce trip membership rather than independent per-file ACLs.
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
- Ask Gemini for itinerary ideas in the Itinerary tab, resume saved private chats, then review and add useful activities yourself. AI accepts trip-planning questions only; unsafe, abusive, sexual and adult-rated requests are blocked and reported with minimal safety metadata.
- View assistant answers with member names, formatted totals, progress indicators, and links to the related trip section.
- Navigate through Dashboard, Finances, Plan, Files, Updates and Trip Info, with compact internal tabs for grouped tools.
- Search the current trip beside its notification bell, or search every joined trip from the main navigation, then open matching content in its trip section.
- Use offline cache and a visible connection status indicator.
- Show versioned What's New release notes after deployments.
- View in-app activity and opt into trip push/email; product announcements require a separate choice.
- Send payment reminders manually or receive automatic reminders for unpaid settlements.
- Install the app as a PWA.
- Manage default-off analytics, notifications, marketing and advertising from public Privacy choices.
- Confirm adult eligibility and the current notice before trip access, including for existing accounts; the declared birth date is not saved or government-ID verified.
- Export available account/trip records, submit tracked rights requests, withdraw consent and request queued account deletion without requiring settled balances.
- Keep full profiles owner-private and use scoped member, settlement and Admin projections.
- Gate advertising on the external consent-readiness setup, eligible access and separate opt-in; keep the readiness flag false until verified.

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
  firebase/ai.ts            Guarded Firebase AI Logic itinerary chat
  contexts/                 Privacy/eligibility, shared data cache, app state
  pages/                    Route-level screens
  components/               Tabs, dialogs, layout, notifications
  services/UploadManager.ts Uploads, thumbnails, document uploads
  utils/                    Downloads, zip, notifications, finance logic, SEO
functions/
  index.js                  Existing Functions and privacy registration
  privacy.js                Consent, scoped profiles, rights, export, erasure
  privacyPolicy.js          Pure privacy validation and policy helpers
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
| `/invite/:tripId` | Auth/eligibility handoff | Limited invite preview and join |
| `/support` | Public | Support page |
| `/privacy-policy` | Public | Privacy policy |
| `/privacy-choices` | Public entry | Owner consent, export and rights tools before eligibility/after withdrawal |
| `/terms-of-service` | Public | Terms |
| `/` | Public/protected | Public landing; eligible signed-in trip dashboard |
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
VITE_ADSENSE_CONSENT_READY=false
```

### Firebase AI Logic and App Check

The Firebase JavaScript SDK already includes AI Logic. Enable **AI Logic** with the Gemini Developer API in the Firebase console and verify **Security > App Check > APIs > Firebase AI Logic** is enforced.

For local development on `127.0.0.1:3000`, start the app and copy the App Check debug token printed in the browser console. Register it under **Security > App Check > Apps > Manage debug tokens** for this web app. Keep the token private. The debug provider is enabled only in a local Vite development build.

For production, register this web app with reCAPTCHA Enterprise, set its **public site key** as `VITE_FIREBASE_APPCHECK_ENTERPRISE_SITE_KEY`, and verify production attestation before release. Never put the reCAPTCHA secret key or an App Check debug token in a `VITE_` variable. The model defaults to `gemini-3.5-flash`; `VITE_FIREBASE_AI_MODEL` can override it. The Itinerary tab sends only messages the user types after starting AI chat. Conversations are saved per user and trip in `users/{uid}/aiChats/{chatId}`; existing chats appear as a compact dropdown and load after **Resume chat**. They can be reopened or deleted and are not shared with trip members. Suggestions are not added to the itinerary automatically. The Admin feature flag **AI itinerary planner** can hide the feature.

If a live request reports depleted prepayment credits, check this Firebase project's billing plan and available Gemini API credits in [Google AI Studio](https://aistudio.google.com/billing). AI replies resume only after the linked billing account has a positive usable balance.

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

This runs TypeScript and Vite into `dist` without changing the version. `package.json.version` is the single maintained app version. Vite uses it for the footer and generates `dist/app-version.json` for PWA update checks; no separate public version file needs editing.

Hosting/full deployment scripts automatically increment the release number once and keep lockfile metadata in sync. `npm.cmd run version:bump` performs that increment explicitly: `2026.10.27.2` becomes `2026.10.27.3` on the same India-calendar day, or `2026.10.28.1` on the next day. Functions-only deployment does not bump the frontend version.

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

Review and approve production deployment after development validation and the deployment smoke test.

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

Plain-language user help lives in [Documentations/README.md](Documentations/README.md). Engineering contracts and operator work live in [DeveloperDocumentation/README.md](DeveloperDocumentation/README.md).

Key root docs:

- [APP_DOCUMENTATION.md](APP_DOCUMENTATION.md)
- [RELEASE_NOTES.md](RELEASE_NOTES.md)
- [architecture.md](architecture.md)
- [DEPLOYMENT.md](DEPLOYMENT.md)
- [.codex-context.md](.codex-context.md): current project memory
- [Privacy and DPDP operations](DeveloperDocumentation/PrivacyAndDPDP.md)

Public pages: [Support](https://puratrip.web.app/support), [Privacy Policy](https://puratrip.web.app/privacy-policy), [Terms](https://puratrip.web.app/terms-of-service), [Privacy choices](https://puratrip.web.app/privacy-choices).

## Verification Notes

`npm.cmd test` runs unit regressions. `npm.cmd run test:privacy-rules` runs isolated Auth/Firestore/Storage emulator and trusted-handler checks. `e2e/privacy.e2e.spec.ts` checks public/synthetic privacy flows. Typecheck and direct Vite build validate source/bundling. None proves live Google/OTP, deployed Functions/rules, SMTP/FCM delivery, provider settings or operational compliance.

Do not deploy restricted profile rules against a legacy frontend. Matching Functions, frontend and both rules require a coordinated release across both active Hosting sites. See [DEPLOYMENT.md](DEPLOYMENT.md). Source edits and prepared release copy are not live deployment evidence.

## Recent implementation notes

- Finance writes guard against rapid duplicate submissions.
- Finance PDF export uses `pdf-lib`; CSV export remains available.
- Sanitization, phone validation, and route metadata use maintained libraries.
- Home balance wording uses `You pay` and `You get`.
- Local checks do not prove deployed Firebase, PWA, push, consent, or device behavior.
# Developer handoff

Engineering onboarding, coding standards, implementation methods, Firebase architecture, infrastructure, testing, security, and troubleshooting are maintained in [DeveloperDocumentation](./DeveloperDocumentation/README.md). Product and operations documentation remains in [Documentations](./Documentations/README.md).
