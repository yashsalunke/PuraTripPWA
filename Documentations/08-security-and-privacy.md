# Security and Privacy

## Current implementation update — October 5, 2026

User HTML continues to use a narrow allow-list through `DOMPurify`. Phone normalization uses `libphonenumber-js`; unverified numbers remain ineligible for lookup. Admin preview remains read-only.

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

The `downloadFile` function requires an ID token and checks trip membership before streaming Storage objects. This protects media/document downloads even when browser direct fetch is blocked by CORS.

## Google Drive Access

Google Drive import is initiated by the signed-in user and uses OAuth permission to read selected folder contents. Imported files are copied into PuraTrip Storage and metadata is stored under the trip documents collection. Drive OAuth scopes and Google app verification should be reviewed before production rollout.

## Privacy Considerations

Location sharing requires browser permission and writes latest location into a trip subcollection. Users should understand that trip members can see shared locations while sharing is active.

Archived trips are presented as read-only in the client, including finance and document actions. This is a user-interface safeguard; deployed Firestore and Storage rules must still enforce authorization independently.

Phone numbers are used for account linking and participant lookup. Only verified numbers should be considered valid for lookup.

## Security Gaps to Review

Review Firebase Security Rules separately. This repository documentation is based on app code and Cloud Functions. Final production security depends on deployed Firestore and Storage rules.

Current compatibility rule state:

- Authenticated users can currently read and write trip documents and subcollections so legacy email-based memberships do not break existing TripDetails listeners.
- Authenticated users can read profile documents, notifications, admin records, and announcements; profile writes remain owner-only and admin records remain write-protected.
- This compatibility state is broader than least-privilege access and should be hardened after trip membership is migrated to normalized member UIDs.

Recommended hardening checks:

- Only authenticated users can read the minimum public profile fields needed for trip display; private payment fields should remain owner-only.
- User dashboard fields such as `pinnedTripIds`, `settledTrips`, and `lastSeenReleaseId` remain user-specific.
- Only normalized trip members can read trip documents and subcollections.
- Only trip members can create expenses, payments, media, documents, chat, planner updates, and location records for that trip.
- Storage writes are restricted to authenticated trip members.
- Storage reads are either restricted by rules or routed through `downloadFile`.
