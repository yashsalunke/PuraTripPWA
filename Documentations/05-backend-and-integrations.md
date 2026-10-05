# Backend and Integrations

## Current implementation update — October 5, 2026

The utility migrations do not change Firestore schemas or Cloud Function contracts. Live Functions, rules, push, and Hosting behavior still require deployment verification.

## Firebase Services

| Service | Usage |
| --- | --- |
| Authentication | Google sign-in, phone OTP login, route protection |
| Firestore | Trips, users, expenses, payments, media metadata, documents, chat, locations, notifications |
| Storage | Media, thumbnails, documents, profile photos |
| Cloud Messaging | Browser push notifications |
| Cloud Functions | Aggregates, notifications, email, maintenance, download proxy |
| Hosting | Vite SPA deployment with rewrites and cache headers |
| Google Drive | Folder picking and Drive API reads for document import |

## Cloud Functions

All functions are defined in `functions/index.js`.

| Function | Trigger | Purpose |
| --- | --- | --- |
| `emailNotificationCreated` | Firestore create on `notifications/{notificationId}` | Sends an email for an in-app notification when SMTP is configured |
| `pushNotificationCreated` | Firestore create on `notifications/{notificationId}` | Sends the matching push independently for every persisted email/in-app notification |
| `updateTripTotals` | Firestore write on expenses or payments | Recomputes trip `totalAmount`, `expenseCount`, `paymentCount`, and `balanceSummary` |
| `notifyPhotoAdded` | Firestore create on photos | Increments `photoCount` and sends push notification |
| `updatePhotoCountOnDelete` | Firestore delete on photos | Decrements `photoCount` safely |
| `monitorProductionHealth` | Scheduled function | Aggregates recent operational events and errors into `operationalHealth/current` |
| `sendPaymentReminders` | Scheduled function | Scans trips for unpaid balances and sends deduplicated reminders |
| `sendItineraryReminders` | Scheduled every five minutes | Sends due itinerary reminders to the owner or trip group |
| `sendPaymentReminders` | Scheduled hourly | Sends limited reminders for unpaid settlements |
| `sendPaymentReminder` | Callable HTTPS | Sends a manual reminder for an unpaid settlement |
| `detectDecisionConflict` | Firestore update on decisions | Preserves the earlier version when a stale edit is synchronized |
| `detectEmergencyPackConflict` | Firestore update on emergency pack | Preserves the earlier version when a stale edit is synchronized |
| `migrateTripActiveField` | Callable HTTPS | Migrates legacy active field names to `isActive` |
| `recomputePhotoCounts` | Callable HTTPS | Rebuilds trip media counters |
| `recomputeTotals` | Callable HTTPS | Rebuilds trip expense totals |
| `downloadFile` | HTTP request | Authenticated Storage download proxy |

## Email Configuration

SMTP settings are read from the `RUNTIME_CONFIG` JSON secret or matching environment variables.

Expected secret shape:

```json
{
  "smtp": {
    "host": "smtp.example.com",
    "port": "587",
    "user": "user@example.com",
    "pass": "smtp-password",
    "from": "PuraTrip <notifications@example.com>"
  },
  "app": {
    "base_url": "https://puratrip.web.app"
  }
}
```

If SMTP is missing, notification emails are skipped and a warning is logged.

## Download Proxy

Route:

```text
/download?path=<storage-path>&filename=<name>&tripId=<tripId>
```

Hosting rewrites `/download` to `downloadFile`. The function:

1. Handles CORS preflight.
2. Requires a Firebase ID token.
3. Verifies the user belongs to the trip.
4. Reads the Storage object.
5. Streams the file with `Content-Disposition: attachment`.

This avoids browser CORS issues and forces download behavior.

## Push Notifications

The frontend stores notification records and FCM tokens. Backend functions resolve user emails to FCM tokens from `users` and send multicast push notifications when enabled.

Push notification delivery depends on:

- Browser permission.
- Valid FCM token.
- Firebase Cloud Messaging setup.
- Service worker availability.
- User not disabling notifications.

Itinerary reminder timestamps are calculated when activities are saved. The scheduler clears each due reminder after creating the in-app notification and sending the push, preventing later runs from repeating it.

Decision and Emergency Pack snapshots use `includeMetadataChanges` to expose cached and pending-write state. Edit tokens plus base/version fields let backend triggers detect a stale synchronized edit and retain the previous server copy for user resolution. Ranked votes update only `votes.{email}` and do not participate in whole-record conflict detection.

## Google APIs

The location tab and Google Drive Picker use:

```text
VITE_GOOGLE_API_KEY
```

Location sharing requires the Maps JavaScript API and browser geolocation permission.

Google Drive folder import uses Google Picker plus Drive API access. Recursive folder import currently needs Drive read access to enumerate and download/export selected folder contents. If the Google OAuth app is unverified, Google may show an unverified-app warning until verification is completed.

## Document Access Controls

Document and folder access is stored on each document metadata record. Owners can assign `none`, `read`, or `write` access for trip members.

Current app behavior:

- Read access can open and download.
- Write access can also delete and can add files/folders inside writable folders.
- Folder access is inherited by nested files/folders unless a child item has its own setting.

Security note: the UI checks these rules before showing actions. Firestore and Storage rules should also be reviewed so deployed backend permissions match the UI model.

## Google AdSense

AdSense integration includes:

- `<meta name="google-adsense-account" ...>` in the Vite shell.
- `public/ads.txt`.
- `src/config/ads.ts` for client and slot configuration.
- `PageBottomAd` / `AdSenseAd` components.

Ads are intended to stay low-impact, mainly bottom-of-content banners.
