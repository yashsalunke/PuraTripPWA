# PuraTrip PWA architecture

PuraTrip is a React 19/TypeScript/Vite/MUI PWA with Firebase Auth, Firestore, Storage, Cloud Functions and messaging. It records shared expenses and payments; it does not transfer or hold funds.

## Frontend and eligibility

`src/main.tsx` mounts `src/App.tsx`, routes, providers, theme, SEO and notifications. `PrivacyProvider` follows Auth, hydrates the owner's profile and controls eligibility/optional processing. `DataCacheContext` and trip pages load eligible membership-scoped data.

Trip access requires adult confirmation, account/trip consent, the current notice version and no erasure lock. Server callables and rules enforce access independently of UI guards. Age assurance checks a declared birth date without storing it; no government identity verification or parental-consent route is implemented.

Google login is popup-only. Linked-phone OTP is a returning-account path. A phone token without an email claim resolves the immutable linked profile email; initial owner-only profile hydration remains available before onboarding.

## Routes

| Route | Access |
| --- | --- |
| `/` | Public landing; eligible users see their dashboard |
| `/login` | Public |
| `/support`, `/privacy-policy`, `/terms-of-service` | Public |
| `/privacy-choices` | Public entry; authenticated owner tools before eligibility/after withdrawal |
| `/invite/:tripId` | Auth/eligibility handoff and limited invite preview |
| `/profile`, `/create-trip` | Protected |
| `/trip/:tripId`, `/trip/:tripId/analytics` | Eligible authorised access |

The workspace groups Dashboard, Finances, Plan, Files, Updates and Trip Info. Tools include itinerary, planner, checklist, decisions, photos/videos, documents, chat/polls, timeline, people, locations and emergency packs.

## Data flow and private profiles

A user action reaches a React handler, SDK/callable, rules or trusted validation, stored records, applicable triggers and realtime listeners. Offline caches and optimistic changes are not confirmed server writes.

`users/{uid}` is private: owner get/restricted create/update, no client list/cross-user reads/delete. Shared names/photos/emails use `getMemberProfiles`; settlement details use `getTripSettlementProfiles` with last-four bank display. Phone discovery needs verified linking plus a separate opt-in. Admin account views use a logged trusted projection, while broad Admin trip reads need an Auth claim.

Trip membership is email-based in `trips.users`. Dummy participants are trip-local records, not accounts. File/folder access UI does not independently establish server-level ACL enforcement.

## Backend

`functions/index.js` runs on Node.js 22 and handles summaries, notifications, reminders, conflicts, maintenance, auth helpers and the authenticated `/download` proxy. It registers `functions/privacy.js` for consent, scoped reads, privacy requests, export and erasure; pure helpers live in `functions/privacyPolicy.js`.

Optional account-linked/native analytics, trip push/email and marketing require separate choices. Advertising additionally needs `VITE_ADSENSE_CONSENT_READY=true` after verified external consent setup; it stays false by default.

## Storage and retention

| Path | Purpose |
| --- | --- |
| `trips/{tripId}/media/`, `thumbnails/`, `documents/` | Trip files; metadata in nested Firestore records |
| `users/{uid}/profile-photo.*` | Own profile upload |
| `users/{uid}/privacy-exports/` | Server-generated owner JSON; read access expires after 24 hours |
| `privacy-retained/{uid}/` | Restricted retained files; no client access |
| `privacyRequests`, own `consentHistory` | Rights workflow and consent evidence |
| `erasureJobs/{uid}`, `privacyArchives/{uid}` | Internal job/tombstone and restricted retained records |

Recent-auth deletion locks processing and queues work without requiring settled balances. Repeatable leased workers remove active data, anonymise shared finance references without losing amounts, transfer creation when possible and delete Auth last. Daily schedules retry work and expire records/files. Retention uses 366 days with documented legal holds; original binaries, provider backups, downloaded copies, former-trip/free-text data and legacy orphan files require scoped/manual handling.

## PWA and dependencies

The PWA/messaging workers support installation, caching and updates. Clear only PuraTrip-owned state/upload stores on sign-out; preserve Firebase Auth/Firestore persistence during app updates. Queued uploads belong to their eligible owner.

App version comes only from `package.json.version` in `YYYY.MM.DD.N` form. Vite injects it into the app and emits `dist/app-version.json`, while development serves the same update endpoint. The manifest stays outside precache and has no-cache Hosting headers. Ordinary builds do not bump versions; Hosting/full deployment scripts increase the same-day release number or reset it to `1` on a new India-calendar day, and synchronise package/lock metadata without Git tagging. Functions-only deployment does not bump the frontend version.

DOMPurify sanitises constrained HTML; pdf-lib exports async finance reports; libphonenumber-js normalises phone input; Helmet supplies metadata. In-process write guards limit repeated clicks, not cross-device races.

## Infrastructure and verification

Project `pura-trip-firebase` serves Hosting targets `puratripdev` and `puratrip`, sharing one backend. Canonical URL is `https://puratrip.web.app`; Auth remains on `pura-trip-firebase.firebaseapp.com`. Host redirects must exempt Firebase `/__/` routes.

See [deployment](./DEPLOYMENT.md), [engineering guides](./DeveloperDocumentation/README.md) and [privacy operations](./DeveloperDocumentation/PrivacyAndDPDP.md). Matching frontend/Functions/both rules require a coordinated release. Local unit/emulator/browser/build checks are separate from live auth, provider/device delivery and operational compliance.
