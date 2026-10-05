# Data Model

## Current implementation update — October 5, 2026

No Firestore schema changes were introduced by the current finance safeguards or utility-library migrations.

This document describes the logical Firestore and Storage model used by the current codebase.

## Firestore Collections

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
```

## users

User profile documents are keyed by Firebase Auth UID.

Common fields:

| Field | Type | Purpose |
| --- | --- | --- |
| `uid` | string | Firebase Auth UID |
| `email` | string | User email, used in trip membership arrays |
| `name` | string | Display name |
| `photoURL` | string | Profile image URL |
| `mobileNumber` | string | Linked phone number |
| `phoneNumber` | string | Verified phone number used for lookup |
| `phoneLinked` | boolean | Whether phone number is verified |
| `fcmToken` | string | Push notification token |
| `notificationsEnabled` | boolean | User push preference |
| `autoPaymentReminders` | boolean | Whether automatic payment reminders are enabled |
| `pinnedTripIds` | string[] | User-specific dashboard pinned trip order |
| `settledTrips` | object | User-specific settled trip markers keyed by trip id |
| `lastSeenReleaseId` | string | Last release-note popup acknowledged by the user |
| `updatedAt` | timestamp | Profile update time |

## trips

Trip documents are the root object for collaboration.

| Field | Type | Purpose |
| --- | --- | --- |
| `name` | string | Trip name |
| `users` | string[] | Member emails |
| `createdBy` | string | Creator email |
| `photoCount` | number | Media count |
| `expenseCount` | number | Expense count |
| `totalAmount` | number | Total expense amount |
| `paymentCount` | number | Number of recorded payments |
| `balanceSummary` | map | Server-maintained per-member balances used by dashboard and reminders |
| `isActive` | boolean | Whether the trip is open for changes; `false` means archived/read-only in the client |
| `isActive` | boolean | Dashboard visibility |
| `autoPaymentReminders` | boolean | Whether automatic payment reminders are enabled for the trip |
| `paymentReminderState` | object | Reminder history and next reminder time by settlement pair |
| `planner` | string | Rich HTML planner content |
| `createdAt` | timestamp | Trip creation time for dashboard sorting |
| `createdAtMillis` | number | Millisecond copy of trip creation time for stable client sorting |

Important note: membership is email-based in the trip document. Profile documents are UID-based, so user lookup often maps email to user profile data.

## expenses

Path:

```text
trips/{tripId}/expenses/{expenseId}
```

| Field | Type | Purpose |
| --- | --- | --- |
| `description` | string | Expense description |
| `amount` | number | Expense amount |
| `paidBy` | string | Payer email |
| `splitWith` | string[] | Emails included in split |
| `category` | string | Expense category |
| `timestamp` | timestamp | Creation time |

## payments

Path:

```text
trips/{tripId}/payments/{paymentId}
```

| Field | Type | Purpose |
| --- | --- | --- |
| `fromUser` | string | Sender email |
| `toUser` | string | Receiver email |
| `amount` | number | Payment amount |
| `method` | string | Payment method |
| `timestamp` | timestamp | Creation time |

## photos

Despite the collection name, this stores both images and videos.

Path:

```text
trips/{tripId}/photos/{photoId}
```

| Field | Type | Purpose |
| --- | --- | --- |
| `url` | string | Original media download URL |
| `storagePath` | string | Storage path for original file |
| `thumbnailUrl` | string/null | Thumbnail download URL |
| `thumbnailStoragePath` | string/null | Storage path for thumbnail |
| `thumbnailWidth` | number/null | Thumbnail width |
| `thumbnailHeight` | number/null | Thumbnail height |
| `thumbnailVersion` | number | Thumbnail generation version |
| `uploadedBy` | string/null | Uploader email |
| `uploadedAt` | timestamp | Upload time |
| `type` | `photo` or `video` | Media type |
| `size` | number | File size in bytes |
| `name` | string | Original filename |

## documents

Path:

```text
trips/{tripId}/documents/{documentId}
```

| Field | Type | Purpose |
| --- | --- | --- |
| `url` | string | Download URL |
| `storagePath` | string | Storage path |
| `folderId` | string/null | Optional folder grouping |
| `uploadedBy` | string/null | Uploader email |
| `uploadedAt` | timestamp | Upload time |
| `type` | string | Usually `document` |
| `contentType` | string/null | MIME type |
| `size` | number | File size in bytes |
| `name` | string | Original filename |
| `parentId` | string/null | Parent folder id for folder records |
| `createdBy` | string/null | Folder/document creator email |
| `access` | object | Optional per-user access map keyed by email with `none`, `read`, or `write` |
| `deletedAt` | timestamp/null | Set when the item is moved to Recycle Bin |
| `deletedBy` | string/null | Email of the user who moved the item to Recycle Bin |
| `source` | string | Optional import source, such as `google-drive` |
| `sourceId` | string | Optional source system id |

Folder records use `type: "folder"` and `parentId`. Document records use `type: "document"` and `folderId`.

Document access behavior:

- Owners are identified by `uploadedBy` or `createdBy` and always have write access.
- Missing `access` means normal trip-member read access.
- `read` allows opening and downloading.
- `write` allows opening, downloading, and deleting. It also allows upload/create/import inside writable folders.
- `none` hides the item from that user in the documents tab.
- Folder access is inherited by children unless a child document or folder has its own access value.
- Deleted documents and folders remain in Firestore and Storage with `deletedAt`/`deletedBy` so they can be restored from Recycle Bin.

## messages

Path:

```text
trips/{tripId}/messages/{messageId}
```

Used by chat. Messages are ordered by timestamp. Fields include the sender identity, text content, poll metadata when applicable, and timestamp based on `ChatTab.tsx`.

## locations

Path:

```text
trips/{tripId}/locations/{userEmail}
```

Stores each participant's latest shared location. Fields include coordinates and update metadata based on `LocationsTab.tsx`.

## notifications

| Field | Type | Purpose |
| --- | --- | --- |
| `userEmail` | string | Notification recipient |
| `tripId` | string | Related trip |
| `type` | string | Event type |
| `title` | string | Notification title |
| `message` | string | Notification body |
| `read` | boolean | Read state |
| `createdAt` | timestamp | Creation time |
| `relatedData` | object | Optional event metadata |


## Firebase Storage Paths

```text
trips/{tripId}/media/{generatedId}-{filename}
trips/{tripId}/thumbnails/{generatedId}.jpg
trips/{tripId}/documents/{generatedId}-{filename}
users/{uid}/profile-photo.{extension}
```

## Derived Data

`trips.totalAmount`, `trips.expenseCount`, `trips.paymentCount`, `trips.photoCount`, and `trips.balanceSummary` are denormalized for dashboard performance. Cloud Functions maintain totals and balances from expense/payment changes; the admin repair action can rebuild them for legacy data.
