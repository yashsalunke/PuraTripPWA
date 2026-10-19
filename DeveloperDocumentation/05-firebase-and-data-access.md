# Firebase and data access

## Current implementation update — October 5, 2026

The current utility migrations do not replace Firebase authorization, Firestore rules, or read/write boundaries. Admin preview remains read-only.

## Services

- Firebase Auth: Google/email identity and session persistence.
- Firestore: users, trips, trip subcollections, notifications, operational records, and summaries.
- Storage: trip media and files.
- Cloud Functions: trusted writes, notifications, scheduled work, download authorization, maintenance, and summaries.
- Hosting: dev/prod SPA delivery, headers, rewrites, and `/download`.

## Data rules

Firestore paths and fields are maintained in the implementation and this developer documentation. Read the rules and relevant source before changing a collection. Expense/payment changes maintain trip totals and `balanceSummary` through backend triggers; legacy records may require recomputation tools.

Use trip-scoped reads. Avoid global `users` listeners and unbounded subcollection reads. For large datasets, add pagination or server-maintained summaries before shipping.

Dummy participants live at `trips/{tripId}/dummyUsers/{dummyId}` and are never global accounts. Finance records reference stable dummy IDs until the creator calls `mergeDummyTripUser`; the trusted Function rewrites expense and payment references, records the merge marker, and marks the dummy document as merged.

## Cache and offline behavior

`DataCacheContext` and page-level listeners provide shared data and realtime updates. Preserve Firebase Auth persistence when clearing PWA caches. A refresh must not delete IndexedDB broadly because Auth may use it.

## Error handling

Translate expected Firebase errors into user-safe messages. Keep the technical error in controlled operational logging, with sensitive values removed. Do not silently treat permission errors as empty data.
