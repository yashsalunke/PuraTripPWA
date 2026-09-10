# Operational Runbook

## Routine Checks

Run these before a normal release:

```powershell
npm.cmd run build
```

For Cloud Functions syntax:

```powershell
node --check functions\index.js
```

For function dependencies:

```powershell
npm.cmd --prefix functions install
```

## Local Development

```powershell
npm.cmd install
npm.cmd run dev
```

The Vite dev server is configured for:

```text
http://127.0.0.1:3000
```

## Deploy Hosting

Development hosting:

```powershell
npm.cmd run deploy:dev
```

Production hosting:

```powershell
npm.cmd run deploy:prod
```

Current Firebase Hosting targets:

- `dev`: `puratripdev`
- `prod`: `puratrip`

Before each deployment, update `src/config/releaseNotes.ts` with a new `CURRENT_RELEASE.id` and release-note sections. Users see the What's New popup once for each new release id.

After deployment, the PWA service worker checks for updates on app start and every 5 minutes. When a new version is ready, it activates and reloads the app once so users should not need repeated manual refreshes.

## Deploy Functions

```powershell
firebase.cmd deploy --only functions
```

Use `firebase.cmd` on Windows if the PowerShell shim is blocked by execution policy.

## Configure SMTP Secret

```powershell
firebase.cmd functions:secrets:set RUNTIME_CONFIG
```

Use the JSON structure documented in [Backend and Integrations](./05-backend-and-integrations.md). Do not commit secret values.

## Admin Operations

Admin users are stored in Firestore collection:

```text
admin
```

Admin page actions:

- Review users and trips.
- Broadcast the current release notes to configured admins in test mode.
- Broadcast the current release notes to all users in normal mode.
- Rebuild video thumbnails.
- Backfill missing trip created dates.

Test mode requires no recipient entry; it reads unique emails from the `admin` collection and includes the signed-in admin. Use it before any all-user broadcast.

## Rebuild Video Thumbnails

Use `/admin` -> `Rebuild Video Thumbnails`.

Preconditions:

- User is in `admin` collection.
- `downloadFile` function is deployed.
- User has access to trip media or admin authorization passes.

Expected result: videos with missing/outdated thumbnails get new thumbnail metadata.

## Recompute Counts

Callable functions exist for:

- `recomputePhotoCounts`
- `recomputeTotals`
- `migrateTripActiveField`

Use these only during maintenance because they scan all trips.

## Backfill Trip Created Dates

Use `/admin` -> `Backfill Trip Dates`.

Expected behavior:

- Scans all trips.
- Skips trips that already have saved created-date fields.
- Uses older trip date fields or the first dated trip activity when available.
- Leaves trips unchanged when no usable date exists.
- Shows progress in the admin page and browser console.

## Incident Checklist

If users report broken trip data:

1. Check Firebase console for Firestore document existence.
2. Confirm user email is in `trips/{tripId}.users`.
3. Check browser console for permission, index, or network errors.
4. Check Cloud Functions logs for trigger failures.
5. If counters are wrong, run recompute maintenance functions.

If downloads fail:

1. Confirm `downloadFile` is deployed.
2. Confirm `/download` rewrite exists in `firebase.json`.
3. Confirm request has a valid Firebase ID token.
4. Confirm Storage object exists at `storagePath`.
5. Confirm user belongs to the trip or is admin.

If document preview fails:

1. Confirm the document has a valid `url`.
2. Confirm the file type is supported for preview.
3. Use Download as fallback for unsupported or blocked file types.
4. For Office previews, confirm the file URL is reachable by the embedded viewer.

If notifications fail:

1. Confirm browser notification permission.
2. Confirm `users/{uid}.fcmToken` exists.
3. Confirm `notifications` document is created.
4. Check Cloud Functions logs.
5. Confirm SMTP secret only if email delivery is affected.
