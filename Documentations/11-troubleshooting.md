# Troubleshooting

## Build Fails

Run:

```powershell
npm.cmd install
npm.cmd run build
```

Check for:

- Missing imports.
- TypeScript errors.
- Deleted files referenced by lazy route chunks.
- Dependency mismatch after package updates.

## Firebase CLI Fails on Windows

Use:

```powershell
firebase.cmd
```

instead of `firebase` if PowerShell blocks the shim.

## Trip Does Not Appear on Dashboard

Check:

- User is signed in.
- `trips/{tripId}.isActive` is `true`.
- `trips/{tripId}.users` contains the signed-in user's email exactly.
- Firestore rules allow the query.

## Invite Link Does Not Join User

Check:

- Invite path is `/invite/:tripId`.
- Trip document exists.
- User is signed in after redirect.
- Firestore rules allow `arrayUnion` update to `users`.

## Expense Totals Are Wrong

Check Cloud Function `updateTripTotals` logs. If needed, run `recomputeTotals` during a maintenance window.

## Media Count Is Wrong

Check `notifyPhotoAdded` and `updatePhotoCountOnDelete` logs. If needed, run `recomputePhotoCounts`.

## Video Thumbnails Missing

Use admin action `Rebuild Video Thumbnails`.

Check:

- `downloadFile` is deployed.
- Video has a valid `storagePath` or Storage URL.
- User is admin or belongs to the trip.
- Browser can fetch the proxy URL.

## Downloads Fail

Check:

- Hosting rewrite `/download` exists.
- Function `downloadFile` is deployed.
- Request has Firebase ID token.
- Storage file exists.
- User belongs to trip or is admin.

## Push Notifications Do Not Arrive

Check:

- Browser notification permission is granted.
- Service worker is active.
- FCM token exists on the user document.
- User has not disabled notifications.
- Cloud Function logs do not show messaging errors.

## Emails Do Not Arrive

Check:

- `RUNTIME_CONFIG` secret exists.
- SMTP credentials are valid.
- `from` address is accepted by the SMTP provider.
- Cloud Function logs for `emailNotificationCreated` or `sendAdminBroadcastEmail`.
- Spam/junk folder.

## Google Maps Does Not Load

Check:

- `VITE_GOOGLE_MAPS_API_KEY` is configured.
- API key has Maps JavaScript API enabled.
- Browser geolocation permission is allowed.
- Domain restrictions include the deployed hosting domain.

## Ads Do Not Show

Check:

- `public/ads.txt` is deployed.
- AdSense account and site are approved.
- Slot IDs are configured.
- Browser ad blockers are disabled.
- Ad component is not intentionally rendering null because config is missing.

