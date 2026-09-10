# PuraTrip PWA - Application Documentation

## 1. Overview

PuraTrip is a collaborative trip management PWA. It gives every trip a shared workspace for members, expenses, payments, media, documents, live locations, chat, planner content, and notifications.

Primary users:

- Trip organizers
- Trip participants
- Invited users
- Admin users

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
| `/admin` | `Admin` | Admin allowlist protected |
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
- Trips that are settled for the current user and have no finance activity involving that user for 30 days move to the collapsed Older Settled Trips section.
- Manual settled/reopen markers are stored per user under `users/{uid}.settledTrips`.
- New expenses/payments involving that user make the trip appear as a current trip again.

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

Mobile uses a compact horizontal selector. Desktop shows six main Material UI tabs. Merged sections expose a second compact row for their tools. Existing section URL slugs remain available for direct links.

Search is available beside the notification bell in the trip navigation and is scoped to the current trip there. The main app navigation retains account-wide search across every joined trip. Both use the signed-in user's member-trip cache, then load searchable content on demand. Results cover trips, planner, finances, media, documents, chat, itinerary, decisions, emergency-pack entries, and checklist items; selecting a result opens its matching trip section.

## 8. Finances

Expenses support add, edit, delete, category, payer, and split participants.

Payments support add, edit, delete, sender, receiver, amount, and method.

Validation rules:

- Amount must be positive.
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

Timeline combines finance, payment, media, and document activity into one chronological view. Multiple media or document uploads by the same user are grouped into expandable count rows.

The Trip Dashboard summarizes upcoming itinerary activities, outstanding settlements, open and confirmed decisions, checklist progress, emergency-pack readiness, recent transaction activity, spending highlights, members, media, documents, expenses, and payments. Every operational card links to its full trip section. Account-wide Search is available in the main navigation bar.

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
- Debt settled.
- Media/document uploaded.
- User joined.
- Trip name changed.
- Planner changed.
- Itinerary reminder.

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
- `sendAdminBroadcastEmail`
- `updateTripTotals`
- `notifyExpenseAdded`
- `notifyExpenseUpdated`
- `notifyPhotoAdded`
- `updatePhotoCountOnDelete`
- `notifyTripNameChanged`
- `notifyUserAddedToTrip`
- `notifyPaymentMade`
- `notifyTripPlanChanged`
- `sendItineraryReminders`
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
2. Validates trip membership or admin status.
3. Streams the Storage object.
4. Forces attachment download.

This is used to avoid Storage CORS issues and to protect downloads.

## 18. Admin

Admin access is controlled by the `admin` collection.

Admin page supports:

- User/trip data review.
- Nested trip data review.
- Broadcast the current `CURRENT_RELEASE` notes with formatted HTML email content.
- Test mode automatically sends to all configured admin emails.
- Video thumbnail rebuild for missing or stale thumbnails.
- Trip created-date backfill for older trips missing saved created-date fields.
- Operational Health filters frontend, upload, Function, and notification delivery events by status, source, and severity. Admins can resolve and reopen events.

Broadcast logs are stored in:

```text
adminBroadcasts
```

Operational events are written through authenticated/admin-gated Functions and stored in:

```text
operationalEvents
```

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
admin/{adminDocId}
adminBroadcasts/{broadcastId}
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
