# Troubleshooting

## Current implementation update — October 5, 2026

Finance PDF export is asynchronous and should be awaited. If local checks pass but live behavior fails, verify deployment and browser/device state separately.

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
- The trip may be under Older Settled Trips if the signed-in user is balanced and has no user-involving finance activity for 30 days.
- The trip may be pinned, which keeps it in the current section even if settled.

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


Check:

- `downloadFile` is deployed.
- Video has a valid `storagePath` or Storage URL.
- User belongs to the trip.
- Browser can fetch the proxy URL.

## Downloads Fail

Check:

- Hosting rewrite `/download` exists.
- Function `downloadFile` is deployed.
- Request has Firebase ID token.
- Storage file exists.
- User belongs to the trip.

## Document Preview Does Not Open

Check:

- The document has a `url`.
- The file type is previewable in-app: image, PDF, text, or Office file.
- Unsupported files should still download.
- Office previews depend on the embedded Google document viewer being able to reach the file URL.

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
- Cloud Function logs for notification delivery functions.
- Confirm both Hosting and Functions were deployed after notification changes.
- Spam/junk folder.

## Google Maps Does Not Load

Check:

- `VITE_GOOGLE_API_KEY` is configured.
- API key has Maps JavaScript API enabled.
- Browser geolocation permission is allowed.
- Domain restrictions include the deployed hosting domain.

## Google Drive Import Fails

Check:

- `VITE_GOOGLE_API_KEY` is configured.
- Picker API and Drive API are enabled in Google Cloud.
- OAuth client has the correct web origin and redirect configuration.
- The user granted Drive permission.
- Google app verification may be required for broad Drive read access.

## What's New Popup Does Not Show

Check:

- `CURRENT_RELEASE.id` changed in `src/config/releaseNotes.ts`.
- Browser local storage does not already contain that release id.
- Logged-in user's `users/{uid}.lastSeenReleaseId` is not already the current release id.

If the profile status read fails, a signed-in user should still see the popup. Check the browser console and deployed Firestore rules if it does not appear; local storage is not the only release-status source.

## Ads Do Not Show

Check:

- `public/ads.txt` is deployed.
- AdSense account and site are approved.
- Slot IDs are configured.
- Browser ad blockers are disabled.
- Ad component is not intentionally rendering null because config is missing.
