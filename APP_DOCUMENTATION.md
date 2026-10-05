# PuraTrip PWA - Application Documentation

## 1. Overview

PuraTrip is a collaborative trip management PWA. It gives every trip a shared workspace for members, expenses, payments, media, documents, live locations, chat, planner content, and notifications.

## Current implementation notes — October 5, 2026

- Finance writes use a ref-backed lock to reject rapid duplicate submissions.
- Finance PDF reports are generated asynchronously with `pdf-lib`; CSV export remains supported.
- HTML sanitization uses `DOMPurify`, phone normalization uses `libphonenumber-js`, and route metadata uses `react-helmet-async`.
- Admin preview remains read-only and preserves `?viewAs=<email>`.
- Local checks do not prove deployed Firebase, PWA lifecycle, push, consent, or browser/device behavior.

Primary users:

- Trip organizers
- Trip participants
- Invited users

Main workflow:

1. Sign in.
2. Create or join a trip.
3. Add participants.
4. Track expenses and payments.
5. Share media, documents, locations, chat, and planner updates.
6. Receive notifications.

## 2. Technology Stack

| Layer | Technology |
| --- | --- |
| Frontend | React 19, TypeScript, Vite |
| UI | Material UI, Emotion |
| Routing | React Router |
| State | React state, DataCacheContext, Firestore listeners |
| Backend | Firebase Auth, Firestore, Storage, Cloud Messaging, Cloud Functions |
| PWA | vite-plugin-pwa, manifest, service worker |
| Notifications | React Toastify, FCM, notification documents |
| Email | Nodemailer in Cloud Functions |
| Downloads | Browser blob downloads, JSZip, authenticated Cloud Function proxy |
| Ads | Google AdSense banner components |

## 3. Application Shell

Important files:

- `src/main.tsx`: creates React root.
- `src/App.tsx`: theme, route setup, protected routes, SEO manager, toast containers, data provider, footer.
- `src/firebase/config.ts`: Firebase app initialization and FCM helpers.
- `vite.config.ts`: React plugin, PWA plugin, build chunks, local server settings.
- `src/config/releaseNotes.ts`: current release id and What's New content.
- `src/components/WhatsNewDialog.tsx`: once-per-release popup.

## 4. Routes

| Route | Component | Notes |
| --- | --- | --- |
| `/login` | `Login` | Google sign-in and linked-phone OTP login |
| `/invite/:tripId` | `Invite` | Adds authenticated user to trip |
| `/support` | `Support` | Public support page |
| `/privacy-policy` | `PrivacyPolicy` | Public legal page |
| `/terms-of-service` | `TermsOfService` | Public legal page |
| `/` | `Home` | Public app info when signed out; trip dashboard when signed in |
| `/profile` | `Profile` | Protected profile and phone linking |
| `/create-trip` | `CreateTrip` | Protected trip creation |
| `/trip/:tripId` | `TripDetails` | Protected trip workspace |
| `/trip/:tripId/analytics` | `TripAnalytics` | Protected expense analytics |

## 5. Authentication and Profiles

Authentication uses Firebase Auth.

Supported login:

- Google popup with redirect fallback.
- Phone OTP for users who already linked and verified a phone number.

Profile page supports:

- Display name.
- Profile photo upload.
- Verified mobile number linking.
- Sign out.

Verified phone numbers are stored on the user profile and can be used to add people to trips.

## 6. Dashboard and Trip Creation

`Home.tsx` loads active trips where the current user's email is in `trips.users`.

Signed-out visitors can open `/` and see public app information with login entry points. User-specific trip data is hidden until authentication.

Dashboard behavior:

- Trips sort by `createdAt`, newest first.
- Trips without usable created-date data sort last.
- The dashboard waits for trip data, profile data, and settled-trip filtering before rendering the trip list.
- Users can pin trips to the top of their own dashboard.
- Trip cards prioritize the trip name, member count, and the signed-in user's balance once, without repeating the same amount in a second status panel.
- Pin, unpin, settle, and reopen actions are available from each card's overflow menu, with visible success or failure feedback. The rest of the card opens the trip and remains keyboard accessible.
- Trips that are settled for the current user and have no finance activity involving that user for 30 days move to the collapsed Older Settled Trips section.
- Manual settled/reopen markers are stored per user under `users/{uid}.settledTrips`.
- New expenses/payments involving that user make the trip appear as a current trip again.
- Signed-in Home uses a fixed, safe-area-aware Create trip floating action button. Support, Privacy Policy, and Terms of Service remain available from the global Help & legal footer on signed-out and signed-in routes; these routes are outside `ProtectedRoute`.
- Home also provides an Add expense FAB. It first asks for a trip from the signed-in user's member trips, then opens the existing expense form scoped to that trip; participant choices come from that trip only. Saving an expense opens the trip's Finances section.
- Each dashboard trip row also shows a compact snapshot of total spend, expense count, and media count.

Trip creation writes a new document to `trips` with:

- `name`
- `users`
- `createdBy`
- `photoCount`
- `expenseCount`
- `totalAmount`
- `isActive`
- `createdAt`
- `createdAtMillis`

Members can be added by email or verified phone number.

## 7. Trip Workspace

`TripDetails.tsx` owns the main trip state. It does an initial fetch for fast cold loads, then subscribes to realtime Firestore listeners.

Main sections:

- Dashboard
- Plan: Itinerary, Planner, Checklist, Decisions
- Finances
- Files: Media, Docs
- Updates: Chat, Timeline
- Trip Info: People, Locations, Emergency Pack

Mobile uses a compact horizontal selector. Desktop shows six main Material UI tabs. Both screen sizes use the same canonical order and labels: Dashboard, Finances, Plan, Files, Updates, and Trip Info. Merged sections expose a second compact row for their tools. On mobile, the active section header is shown at the upper-left of the selector; visible left/right arrow controls indicate additional off-screen sections and scroll the row when tapped. The selected group and child tool automatically scroll into view, scroll edges remain discoverable, and the selector compacts after scrolling. Existing section URL slugs remain available for direct links.

The small-screen trip header keeps Back, Search, Notifications, and Trip actions visible. Share and Analytics remain directly visible on larger screens and move into Trip actions on phones. Header, navigation, download, upload, install, offline, selection, and finance progress controls use shared safe-area offsets for notched devices and installed-PWA display modes.

On phones and small tablets, each task-heavy section provides a fixed contextual action: Add Expense in Finances, plus Upload Media, Add Activity, Write Message, or Upload Document in their matching sections. Add Payment is placed contextually in the expanded How to Settle Up and Payment History sections instead of floating. Duplicate header and empty-state actions are hidden at these sizes while remaining available on desktop. Floating actions sit above safe-area and bottom UI, disappear during conflicting dialogs or selection workflows, respect folder permissions, and each section reserves enough bottom space to keep its final item visible.

Search is available beside the notification bell in the trip navigation and is scoped to the current trip there. The main app navigation retains account-wide search across every joined trip. Both use the signed-in user's member-trip cache, then load searchable content on demand. Results cover trips, planner, finances, media, documents, chat, itinerary, decisions, emergency-pack entries, and checklist items; selecting a result opens its matching trip section.

## 8. Finances

Expenses support add, edit, delete, category, payer, split participants, description/date/person/category filters, filtered totals, and whole-rupee validation.

Payments support add, edit, delete, sender, receiver, amount, and method. The action stays disabled until all fields are valid.

On phones, Add Expense and Add Payment use a full-screen form layout with a sticky title and action footer. Expense entry is grouped into Details, Payer, and Split sections with participant Select all/Clear controls and visible split totals. Payment entry excludes the selected sender from recipient options, offers common payment-method suggestions with custom entry, and clearly identifies settlement-prefilled payments. Tablets and desktop retain centered dialogs.

Current Balances hides zero-value rows. How to Settle Up displays compact suggestions for the whole group, highlights rows involving the signed-in user, and confirms payer, receiver, and amount before opening the payment form. Clicking an expense shows every participant's whole-rupee share for equal, percentage, and custom splits. Full finance data can be downloaded as CSV or PDF.

The finance page follows a settlement-first hierarchy: the signed-in member's summary and Settle Up action appear first, followed by all group settlement suggestions, non-zero balances with the signed-in member first, and then payment and expense history. The all-settled state remains visible when no transfer is required.

On large screens, settlements, balances, and payment history occupy the left half while expenses occupy the right half. Smaller screens preserve the single-column settlement-first order. Every finance section remains independently collapsible on all screen sizes; desktop sections start expanded while compact screens retain their focused defaults.

Finance section headers show their counts and use distinct icons and accent borders for settlements, balances, payments, and expenses. CSV and PDF downloads are grouped under one Export menu aligned with the Trip Finances heading.

Expense and payment history use compact three-column rows with the amount and overflow actions aligned at the top-right. Descriptions are limited to two lines, payer/method and date are secondary, rows involving the signed-in member use “You” and a subtle highlight, and keyboard activation still opens details. Expense details retain the complete per-person share breakdown.

On compact screens, expense filters open from a count-aware Filter button into a bottom sheet with draft values, Clear all, and Apply actions. Applied filters appear as individually removable chips while the filtered count and total stay visible above results. Desktop keeps the filters inline.

Validation rules:

- Amount must be a positive whole-rupee value.
- Expense requires description, payer, and at least one split participant.
- Payment sender and receiver cannot be the same.

Duplicate submission protection:

- Finance writes use a ref-backed in-progress lock.
- Dialogs close after validation.
- A fixed progress panel remains visible until Firestore writes and notifications finish.

Balance logic is in `src/utils/tripUtils.ts`.

Settlement logic:

1. Credit the payer for each expense.
2. Debit split participants equally.
3. Apply payments as balance adjustments.
4. Match largest debtors to largest creditors.
5. Suggest rounded payments.

## 9. Media

`MediaTab.tsx` and `UploadManager.ts` handle images and videos.

Media downloads are optimized for mobile: individual downloads are available from cards and the full-screen preview, selected downloads show preparation progress, and mobile ZIP creation uses lower parallelism and no compression to reduce battery and CPU use. Selection actions remain in a bottom action bar while browsing. Download failures on touch devices keep the selection for retry instead of starting many browser downloads.
On phones that support file sharing, multi-file downloads use the native Share / Save sheet and skip client-side ZIP assembly; ZIP remains the fallback.

Capabilities:

- Multi-file upload.
- Resumable Firebase Storage upload.
- Aggregate upload toast.
- Image thumbnail generation.
- Video thumbnail generation.
- Thumbnail backfill for missing or stale thumbnails.
- In-app image/video preview.
- Sort by date, size, or uploader.
- Group by date or uploader.
- Selection mode.
- Single download.
- Bulk zip download.
- Bulk delete.

Storage paths:

```text
trips/{tripId}/media/{generatedId}-{filename}
trips/{tripId}/thumbnails/{generatedId}.jpg
```

Firestore metadata lives in:

```text
trips/{tripId}/photos
```

The `photos` collection currently stores both photos and videos.

## 10. Documents

`DocumentsTab.tsx` supports trip document sharing.

Capabilities:

- Supported office/PDF/text/CSV/ZIP/image uploads.
- Multiple file upload.
- Folder creation.
- Breadcrumb navigation.
- Selection.
- Single download.
- Multi-file zip download.
- In-app preview for images, PDFs, text files, and Office documents.
- Mobile PDF previews use direct open/download actions because some mobile browsers block embedded PDF frames.
- Google Drive folder import with recursive nested folder contents.
- Folder selection and recursive folder download.
- Per-file and per-folder access controls for trip members.
- Read access allows open and download.
- Write access allows open, download, upload into writable folders, create/import folders in writable folders, and delete.
- Folder access is inherited by child files and folders unless a child item has its own access setting.
- Owners can manage access and always keep write access.
- Delete moves documents and folders to Recycle Bin instead of removing the file immediately.
- Recycle Bin lets users restore documents and folder trees they deleted or can write to.

Firestore path:

```text
trips/{tripId}/documents
```

Document uploads use:

```text
UploadManager.startDocumentUpload(tripId, file, folderId)
```

Folder records use:

```text
type: "folder"
parentId: string | null
```

Document records use:

```text
type: "document"
folderId: string | null
access: object keyed by user email with values "none", "read", or "write"
deletedAt: timestamp when moved to Recycle Bin
deletedBy: email of user who moved it to Recycle Bin
```

## 11. Participants

Participant data comes from:

- `trips/{tripId}.users`
- `users` profile collection

People can be added by email or verified phone number. Invite links use:

```text
/invite/:tripId
```

## 12. Live Locations

`LocationsTab.tsx` uses browser geolocation and Google Maps.

Firestore path:

```text
trips/{tripId}/locations/{userEmail}
```

Location writes are throttled by time and movement:

- Minimum write interval: 10 seconds.
- Minimum movement: 20 meters.
- Active location window: 2 minutes.

Required environment value:

```text
VITE_GOOGLE_API_KEY
```

## 13. Chat, Polls, Timeline, Recap, and Analytics

Chat messages are stored in `trips/{tripId}/messages`. Poll messages support single or multiple selection. Poll options render as clear toggle controls so users can see selected state.

Timeline combines finance, payment, trip-name, media, and document activity into one chronological view. Trip renames retain the actor and old/new names. Multiple media or document uploads by the same user are grouped into expandable count rows.

The Trip Dashboard summarizes upcoming itinerary activities, outstanding settlements, open and confirmed decisions, checklist progress, emergency-pack readiness, recent transaction activity, spending highlights, members, media, documents, expenses, and payments. Every operational card links to its full trip section. The collapsed Trip Assistant answers common questions about balances, spending, payments, itinerary, decisions, checklist items, documents, members, and recent changes, then links to the relevant section. Account-wide Search is available in the main navigation bar.
Its snapshot uses compact statistic tiles and its Planner, Locations, and Chat shortcuts are compact action rows; the trip name is left to the surrounding trip header to avoid repetition.
On mobile, lower-priority snapshot statistics can be expanded when needed, and the dashboard provides an Add expense action that opens the existing expense dialog.

Analytics at `/trip/:tripId/analytics` visualizes total expenses, each participant's contributions, owed amounts, and owes amounts.

## 14. Planner

Planner content is stored as HTML on the trip document:

```text
trips/{tripId}.planner
```

The app normalizes content direction and ensures links open in a new tab.

### Structured Itinerary

The Itinerary tab stores live day-by-day activities in:

```text
trips/{tripId}/itinerary
```

Each activity includes its date, start/end time, location, owner, status, notes, display order, and optional reminder. Members can reorder activities within a day by dragging them or using mobile-safe arrow controls. Google Calendar export opens a prefilled event with the trip members included as guests.

`sendItineraryReminders` runs every five minutes and sends the reminder to the assigned owner, or to all trip members when no owner is assigned. Completed and cancelled activities do not send reminders.

### Decision Center

Decision records live in:

```text
trips/{tripId}/decisions
```

Members rank destination, hotel, activity, or custom choices before a deadline. Results use ranked points, while the decision creator selects and confirms the final choice. Voting updates only the current member's vote field so concurrent members do not replace one another.

### Emergency Pack

Emergency details live in:

```text
trips/{tripId}/emergencyPack
```

The pack holds emergency contacts, insurance, bookings, important addresses, references, notes, and links to existing trip documents. Members can download one self-contained HTML summary for offline access and printing; linked document files must be downloaded separately for offline use.

Both sections read from Firestore's persistent local cache and show Synced, Pending sync, or Cached offline. Versioned edits are checked by Cloud Functions; when a stale offline edit reaches the server, the UI offers Restore earlier and Keep current actions.

## 15. Notifications

Notification channels:

- In-app notification documents.
- Toast feedback.
- Firebase Cloud Messaging push notifications.
- Optional email notifications through SMTP.

Main events:

- Expense added/updated/deleted.
- Payment added/updated.
- Manual and automatic payment reminders for unpaid settlements.
- Debt settled.
- Media/document uploaded.
- User joined.
- Trip name changed.
- Planner changed.
- Itinerary reminder.

Payment reminders can be sent manually from an unpaid settlement. Automatic reminders begin after one day, repeat every few days with a limit, and stop when the balance is settled. Users can disable automatic payment reminders from Profile settings.

Notification documents live in:

```text
notifications
```

## 16. Cloud Functions

Main file:

```text
functions/index.js
```

Functions:

- `emailNotificationCreated`
- `pushNotificationCreated`
- `updateTripTotals`
- `notifyPhotoAdded`
- `updatePhotoCountOnDelete`
- `sendItineraryReminders`
- `sendPaymentReminders`
- `sendPaymentReminder`
- `detectDecisionConflict`
- `detectEmergencyPackConflict`
- `migrateTripActiveField`
- `recomputePhotoCounts`
- `recomputeTotals`
- `downloadFile`
- `reportClientOperationalEvent`
- `getOperationalEvents`
- `updateOperationalEventStatus`

Runtime:

```text
nodejs22
```

## 17. Authenticated Download Proxy

Hosting rewrites:

```text
/download -> downloadFile
```

The function:

1. Requires a Firebase ID token.
2. Validates trip membership.
3. Streams the Storage object.
4. Forces attachment download.

This is used to avoid Storage CORS issues and to protect downloads.

## 19. PWA

PWA setup is in `vite.config.ts`.

Features:

- Installable manifest.
- Auto-updating service worker.
- Service worker update checks run on app start and every 5 minutes.
- When a new app version is ready, the app asks the service worker to activate and reloads once so users do not need repeated manual refreshes.
- App shell caching.
- Firebase Messaging service worker.

Important public files:

- `public/manifest.json`
- `public/firebase-messaging-sw.js`
- `public/ic_launcher.webp`

## 20. AdSense

AdSense is configured for low-impact banner placements.

Files:

- `src/components/AdSenseAd.tsx`
- `src/components/PageBottomAd.tsx`
- `src/config/ads.ts`
- `public/ads.txt`
- `index.html`

Placements:

- Home bottom.
- Trip details bottom.
- Support bottom.
- Privacy policy bottom.
- Terms bottom.

## 21. Data Model Summary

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
```

## 22. Build and Deploy

Install:

```powershell
npm.cmd install
npm.cmd --prefix functions install
```

Local dev:

```powershell
npm.cmd run dev
```

Build:

```powershell
npm.cmd run build
```

Deploy:

```powershell
npm.cmd run deploy:dev
npm.cmd run deploy:prod
npm.cmd run deploy:functions
```

Firebase targets:

- `dev` -> `puratripdev`
- `prod` -> `puratrip`

## 23. Verification Limits

Build verifies code shape. It does not verify:

- Deployed Cloud Functions.
- SMTP delivery.
- FCM delivery.
- Firestore/Storage rules.
- Google Maps key in production.
- AdSense approval or fill.

See `Documentations/` for detailed runbooks, demo guide, troubleshooting, and security notes.
