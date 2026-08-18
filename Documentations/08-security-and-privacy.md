# Security and Privacy

## Authentication

The app uses Firebase Authentication.

Supported sign-in methods:

- Google sign-in.
- Phone OTP for users who already linked a verified phone number.

Protected routes require a signed-in Firebase user.

## Authorization

Trip access is based on email membership:

```text
trips/{tripId}.users includes currentUser.email
```

Admin access is based on the Firestore `admin` collection. The frontend checks admin access for the admin page, and the backend checks admin access before privileged callable actions like broadcast email.

## Sensitive Data

Sensitive or personal data includes:

- User email.
- User name.
- Profile photo URL.
- Phone number.
- Trip membership.
- Location coordinates.
- Expense/payment history.
- Uploaded media and documents.
- Notification content.
- Email broadcast content.
- Google Drive file metadata and imported document contents when a user imports a Drive folder.
- Per-user dashboard preferences such as pinned trips, settled trip markers, and last seen release id.

## Secrets

Do not commit:

- SMTP passwords.
- Firebase service account keys.
- Private API keys.
- Local `.env` secrets.

SMTP configuration should use Firebase Secret Manager through `RUNTIME_CONFIG`.

## Download Protection

The `downloadFile` function requires an ID token and checks trip membership or admin access before streaming Storage objects. This protects media/document downloads even when browser direct fetch is blocked by CORS.

## Google Drive Access

Google Drive import is initiated by the signed-in user and uses OAuth permission to read selected folder contents. Imported files are copied into PuraTrip Storage and metadata is stored under the trip documents collection. Drive OAuth scopes and Google app verification should be reviewed before production rollout.

## Privacy Considerations

Location sharing requires browser permission and writes latest location into a trip subcollection. Users should understand that trip members can see shared locations while sharing is active.

Phone numbers are used for account linking and participant lookup. Only verified numbers should be considered valid for lookup.

## Security Gaps to Review

Review Firebase Security Rules separately. This repository documentation is based on app code and Cloud Functions. Final production security depends on deployed Firestore and Storage rules.

Recommended rule checks:

- Only authenticated users can read/write their own `users/{uid}` profile.
- User dashboard fields such as `pinnedTripIds`, `settledTrips`, and `lastSeenReleaseId` remain user-specific.
- Only trip members can read trip documents and subcollections.
- Only trip members can create expenses, payments, media, documents, chat, planner updates, and location records for that trip.
- Only admins can read all users/trips or write `adminBroadcasts`.
- Storage writes are restricted to authenticated trip members.
- Storage reads are either restricted by rules or routed through `downloadFile`.
