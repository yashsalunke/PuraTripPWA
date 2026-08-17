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

## 4. Routes

| Route | Component | Notes |
| --- | --- | --- |
| `/login` | `Login` | Google sign-in and linked-phone OTP login |
| `/invite/:tripId` | `Invite` | Adds authenticated user to trip |
| `/support` | `Support` | Public support page |
| `/privacy-policy` | `PrivacyPolicy` | Public legal page |
| `/terms-of-service` | `TermsOfService` | Public legal page |
| `/` | `Home` | Protected trip dashboard |
| `/profile` | `Profile` | Protected profile and phone linking |
| `/admin` | `Admin` | Admin allowlist protected |
| `/create-trip` | `CreateTrip` | Protected trip creation |
| `/trip/:tripId` | `TripDetails` | Protected trip workspace |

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

Trip creation writes a new document to `trips` with:

- `name`
- `users`
- `createdBy`
- `photoCount`
- `expenseCount`
- `totalAmount`
- `isActive`

Members can be added by email or verified phone number.

## 7. Trip Workspace

`TripDetails.tsx` owns the main trip state. It does an initial fetch for fast cold loads, then subscribes to realtime Firestore listeners.

Tabs:

- Finances
- Media
- Docs
- People
- Locations
- Planner
- Chat

Mobile uses a compact icon selector. Desktop uses Material UI tabs.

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
- Open document in a new tab after user confirmation.
- Delete only documents uploaded by the current user.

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
VITE_GOOGLE_MAPS_API_KEY
```

## 13. Planner

Planner content is stored as HTML on the trip document:

```text
trips/{tripId}.planner
```

The app normalizes content direction and ensures links open in a new tab.

## 14. Chat

Trip chat uses:

```text
trips/{tripId}/messages
```

Messages are loaded in timestamp order and updated in realtime.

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
- `migrateTripActiveField`
- `recomputePhotoCounts`
- `recomputeTotals`
- `downloadFile`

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
- Rich HTML broadcast email.
- Test-recipient broadcast mode.
- Video thumbnail rebuild for missing or stale thumbnails.

Broadcast logs are stored in:

```text
adminBroadcasts
```

## 19. PWA

PWA setup is in `vite.config.ts`.

Features:

- Installable manifest.
- Auto-updating service worker.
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

