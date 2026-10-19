# Security rules and privacy

## Current implementation update — October 5, 2026

Client sanitization and duplicate-submit protection are defense-in-depth only; deployed Firestore and Storage rules remain authoritative.

## Required review

Review `firestore.rules`, `storage.rules`, callable authorization, Hosting headers, and secret configuration together. Client-side route protection is UX; it is not authorization.

## Sensitive areas

- Trip membership and creator permissions.
- Creator-only dummy-user management; dummy users cannot authenticate or access another trip.
- User profiles and email identity matching.
- Media/file paths and the authorized `/download` proxy.
- Admin-only operational and broadcast data.
- Account deletion, sessions, notifications, analytics, and consent.

Never widen a rule only to fix a client error without documenting the ownership model and testing a non-member request. Compatibility rules must be treated as a known risk until least-privilege behavior is verified in the deployed project.

## Privacy

Collect the minimum data needed, avoid sensitive logs, honor consent categories, and document retention/deletion behavior. Live Firebase Console settings, App Check enforcement, provider credentials, and deployed rules require separate verification.
