# PuraTrip PWA — Project Context

Shared project context for PuraTrip, a group trip-planning PWA. Read into context each session; keep current when architecture, routes, data model, or deployment commands change. This avoids re-reading many files.

## Session rules (token efficiency)

- **Read this file first** at session start; do not re-read the whole repo unless this file is stale.
- **Update this file on every change** that affects architecture, routes, data model, scripts, deployment, or conventions — so future sessions skip re-exploration.
- **Process only necessary files.** Read the specific files needed for the task; do not scan or summarize everything. Use targeted Grep/Glob instead of broad reads.
- **Show only important messages.** Keep responses concise: state what changed, what to verify, and any blocker. Skip progress narration and restatements.
- **Minimize output tokens:** prefer short summaries, bullet lists, and no duplicated file dumps.

## Project identity

- **Project:** PuraTrip PWA
- **Operator:** YS Digi Solutions ([puratripapp@gmail.com](mailto:puratripapp@gmail.com))
- **Purpose:** Group trip planning: shared expenses, media, chat, itinerary, decisions, emergency packs, notifications, PWA install. 18+ only.
- **Key contract:** App records settlements; does not hold money. Adults only.
- **Branch:** `main` (clean at session start).
- **Git user:** Yash Salunke

## Tech stack

- React 19, TypeScript, Vite, React Router 7, Material UI (MUI), React Toastify
- Firebase Authentication, Firestore, Firebase Storage, FCM, Cloud Functions, Hosting
- vite-plugin-pwa (service worker + manifest)
- JSZip (ZIP media download), pdf-lib (finance PDF export), dompurify, libphonenumber-js
- Tests: `node --test` (`.cjs`), Playwright e2e
- Build output: `dist/`

## Main entry points & architecture

| File | Purpose |
| ---- | ------- |
| `src/main.tsx` | React entry |
| `src/App.tsx` | Theme, providers, route table, SEO, analytics, error tracking |
| `src/firebase/config.ts` | Firebase init (Auth, Firestore persistent cache, Storage, Functions, App Check) |
| `src/contexts/PrivacyContext.tsx` | Privacy/eligibility provider |
| `src/contexts/DataCacheContext.tsx` | Warms common trip data |
| `src/contexts/FeatureFlagContext.tsx` | Feature flags from `adminbroadcasts/feature-flags` |
| `src/pages/Home.tsx` | Landing + dashboard, trip sorting/pinning/settled grouping |
| `src/pages/TripDetails.tsx` | Main trip workspace (lazy-loads all tabs) |
| `src/pages/TripAnalytics.tsx` | Trip finance analytics |
| `src/pages/Login.tsx` | Google popup + phone OTP, 18+ gate |
| `src/pages/CreateTrip.tsx` | Trip creation |
| `src/pages/Profile.tsx` | Profile, photo, verified phone |
| `src/pages/Admin.tsx` | Admin panel |
| `src/pages/Invite.tsx` | Invite preview + join |
| `src/pages/Support.tsx`, `PrivacyPolicy.tsx`, `TermsOfService.tsx`, `PrivacyChoices.tsx` | Public legal/support/rights pages |
| `src/pages/NotFound.tsx` | Unknown routes |
| `functions/expenseMath.mjs` | Shared balance/settlement math for web + Functions; suggestions follow the **released** Play Store Android method (largest debtor to largest creditor) |
| `src/utils/tripUtils.ts` | Re-exports expenseMath; expense payer/split editor helpers |
| `src/utils/financeRecords.ts`, `src/hooks/useTripFinance.ts` | Live full-history finance listeners; publish only server-confirmed records |
| `src/utils/financeExport.ts` | CSV/PDF finance reports |
| `src/utils/transactionActivity.ts` | Append-only transaction activity log |
| `src/utils/writeGate.ts` | `runWriteOnce` write duplication guard |
| `src/services/UploadManager.ts` | Media/document uploads, thumbnails |
| `src/utils/zipDownload.ts` | ZIP media download |
| `src/utils/memberProfiles.ts` | Shared-trip name/photo/email projections |
| `src/utils/profile.ts` | Phone normalization/validation |
| `src/utils/seo.ts` | Route metadata |
| `src/utils/analytics.ts` | Consent-gated analytics |
| `src/utils/clientPrivacy.ts` | Client privacy data clearing on sign-out |
| `src/utils/download.ts` | Authenticated downloads |
| `src/utils/notificationManager.ts` | In-app notification creation |
| `src/config/privacy.ts` | Notice version `2026-10-26`, operator, email, defaults |
| `src/config/privacyNotice.ts` | Public privacy notice content |
| `src/config/releaseNotes.ts` | What's New release payload |
| `src/config/appVersion.ts` | `APP_VERSION = __APP_VERSION__` |
| `src/config/ads.ts` | AdSense config |
| `src/firebase/ai.ts` | Guarded Firebase AI Logic client |
| `src/firebase/aiChats.ts` | Saved AI chat CRUD |
| `src/firebase-messaging-sw.ts` | FCM service worker |
| `src/pwaUpdate.ts` | Service-worker update check |
| `functions/index.js` | Cloud Functions (notifications, totals, reminders, download proxy) |
| `functions/privacy.js` | Privacy lifecycle (consent, export, erasure) |
| `functions/privacyPolicy.js` | Pure privacy validation helpers |
| `firestore.rules` | Firestore security rules |
| `storage.rules` | Storage security rules |
| `firestore.indexes.json` | Firestore indexes |
| `firebase.json` | Hosting targets, headers, rewrites |
| `.firebaserc` | Firebase project aliases |

## Routes (src/App.tsx)

| Route | Access | Notes |
| ---- | ----- | ---- |
| `/login` | Public | Google popup + phone OTP, 18+ gate |
| `/invite/:tripId` | Auth + flag `invites` | Invite preview + join |
| `/support` | Public | |
| `/privacy-policy` | Public | |
| `/privacy-choices` | Public entry | Consent, export, rights, deletion |
| `/terms-of-service` | Public | |
| `/` | Protected (`allowSignedOut`) | Home dashboard |
| `/profile` | Protected | |
| `/admin` | Protected | Admin (admin custom claim) |
| `/create-trip` | Protected + flag `createTrip` | |
| `/trip/:tripId` | Protected | Trip workspace |
| `/trip/:tripId/analytics` | Protected + flag `analytics` | |
| `*` | NotFound | noindex |

## Firestore shape

```text
users/{uid}
trips/{tripId}
trips/{tripId}/expenses/{expenseId}
trips/{tripId}/payments/{paymentId}
trips/{tripId}/photos/{photoId}
trips/{tripId}/documents/{documentId}
trips/{tripId}/messages/{messageId}
trips/{tripId}/locations/{userEmail}
trips/{tripId}/itinerary/{docId}
trips/{tripId}/decisions/{docId}
trips/{tripId}/emergencyPack/{docId}
trips/{tripId}/checklist/{docId}
trips/{tripId}/dummyUsers/{dummyId}
trips/{tripId}/transactionActivity/{docId}
users/{uid}/aiChats/{chatId}
notifications/{notificationId}
analyticsEvents/{id}
operationalEvents/{eventId}
admin/{adminId}
announcements/{announcementId}
adminbroadcasts/{broadcastId}
releaseNotifications/{notificationId}
privacyRequests/{id}
erasureJobs/{uid}
privacyArchives/{uid}
privacy-retained/{uid}/...
operationalHealth/current
```

Trip membership is email-based in `trips.users`. Profiles are UID-keyed in `users`.

## Privacy / adult eligibility

- Notice version: `2026-10-26` (frontend `src/config/privacy.ts`, backend rules — bump together).
- Eligibility = `adultConfirmed === true && privacyConsent === true && privacyNoticeVersion === '2026-10-26' && !erasureRequested`.
- Login requires adult declaration first; birth date self-declared, not stored or ID-verified.
- `hasPrivacyAccess(profile)` gates signed-in Home, protected routes, invites.
- Analytics/notifications/marketing/advertising are separate choices; defaults `{ analytics: false, notifications: true, marketing: true, advertising: false }`.
- Advertising off unless `VITE_ADSENSE_CONSENT_READY=true`, adult access, and separate ad consent.

## Cloud Functions (functions/index.js)

Key exports:

- `checkPhoneLoginEligibility` — anonymous rate-limited phone existence check
- `reportClientOperationalEvent`, `getOperationalEvents`, `updateOperationalEventStatus`
- `monitorProductionHealth` (every 15 min), `purgeExpiredPrivacyData` (every 24 h)
- `logAnalyticsEvent`, `getAdminAnalytics`
- `sendMediaBatchPush`, `sendPaymentReminder`, `sendPaymentReminders` (every 1 h)
- `sendItineraryReminders` (every 5 min)
- `updateTripSummaryOnExpense`, `updateTripSummaryOnPayment` (maintain `totalAmount`, `expenseCount`, `paymentCount`, `balanceSummary`)
- `notifyPhotoAdded`, `updatePhotoCountOnDelete`
- `emailNotificationCreated`, `pushNotificationCreated` (Firestore triggers)
- `detectDecisionConflict`, `detectEmergencyPackConflict` (offline edit-conflict detection)
- `revokeMySessions`, `migrateTripActiveField`, `recomputePhotoCounts`, `recomputeTotals`
- `downloadFile` (HTTPS `/download` proxy, auth-gated)
- `mergeDummyTripUser`, `generateMediaThumbnail` (admin, ffmpeg)
- Privacy endpoints registered from `functions/privacy.js`.

Security note: `admin/{adminId}`, `announcements`, `adminbroadcasts`, `releaseNotifications` allow public client read — keep free of private data/tokens/secrets.

## Deployment

Firebase project: `pura-trip-firebase`

- Hosting dev → `puratripdev` (`https://puratripdev.web.app`)
- Hosting prod → `puratrip` (`https://puratrip.web.app`)

Commands (use `npm.cmd` if PowerShell shim is blocked):

- `npm.cmd run dev` — Vite dev server on `http://127.0.0.1:3000`
- `npm.cmd run build` — `tsc -b && vite build` into `dist/` (no version bump)
- `npm.cmd run typecheck` — `tsc -b --pretty false`
- `npm.cmd test` — unit regressions (`tests/*.test.cjs`)
- `npm.cmd run test:privacy-rules` — emulator + rules tests
- `npm.cmd run version:bump` — `2026.11.19.2` → next (same-day N++ or India-midnight reset to `.1`)
- `npm.cmd run deploy:dev` — version:bump + build + `firebase deploy --only hosting:dev`
- `npm.cmd run deploy:prod` — version:bump + build + `firebase deploy --only hosting:prod`
- `npm.cmd run deploy:functions` — functions only (no version bump)
- `npm.cmd run deploy:all` — version:bump + build + full deploy
- `npm.cmd run smoke:deployment` — deployment smoke test
- `node --check functions/index.js` — syntax check

Version format: `YYYY.MM.DD.N`. Build leaves versions unchanged. Deployment scripts bump once; Functions-only deploy does not bump.

## Testing status (last verification)

- `npm.cmd test`: one failure in `notificationPushParity.test.cjs`; 47 others pass.
- Privacy emulator: 16 backend tests pass; 45 unit + 4 browser privacy tests pass.
- Typecheck and production build pass.

## Security posture snapshot

- Firestore/Storage rules deny unmatched paths; require adult membership/creator/admin for private trips/files.
- Client Firebase config values are public by design; they do not grant Admin SDK access.
- `.env` tracked despite `.gitignore` — treat as exposed client config; no server credentials.
- `npm audit` (2026-10-28): 19 dependency findings (5 low, 5 moderate, 9 high, 0 critical) — risk signal, not proven exploit.
- Main residual risks: stolen sessions, vulnerable deps, callable authorization mistakes, weak admin controls, rule regressions.
- Local validation does not prove deployed Firebase/Auth/App Check/IAM/Hosting safety.

## Important conventions

- Do not commit secrets or real `.env` values.
- Settlement math changes must ship identically on web, Functions and Android. `tests/fixtures/androidSettlements.json` holds outputs recorded from compiled Android code; do not regenerate it from web code.
- Play Store Android (labelled 5.0-native) uses the old `financeSettlements(balances)` from Android commit `e004a1a`. Android HEAD uses `SettlementPlanner.kt`, mirrored here as unused `calculateReplaySettlements`. Do not trust a local build's version name as proof of what Play serves.
- Never calculate balances from limited (`limit(n)`) or cached finance queries; use `watchFinanceRecords`/`useTripFinance`.
- Do not deploy without owner approval.
- Every change should include tests or a written reason why testing is not practical.
- Record deployment/live-verification status honestly; local build success ≠ deployed behavior.
- If code and docs disagree, treat code + deployed Firebase config as the implementation to verify, then update docs in the same change.
- Both Hosting sites share the backend; coordinated release across both active sites required.
- Firebase Auth/Firestore persistence must never be globally cleared; sign-out clears only PuraTrip keys.
- Secrets stay outside source control (env / Secret Manager).

## Key docs

- `README.md` — product overview, setup, deployment, routes, verification
- `APP_DOCUMENTATION.md` — application-level technical/functional docs
- `architecture.md` — system architecture summary
- `memory.md` — local project memory (historical)
- `DEPLOYMENT.md` — deployment operations
- `DeveloperDocumentation/README.md` — engineering onboarding + standards (read `.codex-context.md` first)
- `Documentations/README.md` — plain-language user help (not engineering instructions)
- `STYLE_GUIDE.md` — MUI theme tokens, branding, spacing
- `CHANGE_MANAGEMENT.md`, `RELEASE_NOTES.md`, `ANNOUNCEMENT.md` — release/announcement records
