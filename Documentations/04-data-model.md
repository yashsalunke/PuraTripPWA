# Data Model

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
admin/{adminDocId}
adminBroadcasts/{broadcastId}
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
| `isActive` | boolean | Dashboard visibility |
| `planner` | string | Rich HTML planner content |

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

## messages

Path:

```text
trips/{tripId}/messages/{messageId}
```

Used by chat. Messages are ordered by timestamp. Fields include the sender identity, text content, and timestamp based on `ChatTab.tsx`.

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

## admin

Stores admin email allowlist entries. Both frontend and backend check this collection before admin-only actions.

## adminBroadcasts

Created after admin broadcast sends. Stores subject, sanitized HTML, plain text, send counts, failures, mode, sender, and timestamp.

## Firebase Storage Paths

```text
trips/{tripId}/media/{generatedId}-{filename}
trips/{tripId}/thumbnails/{generatedId}.jpg
trips/{tripId}/documents/{generatedId}-{filename}
users/{uid}/profile-photo.{extension}
```

## Derived Data

`trips.totalAmount`, `trips.expenseCount`, and `trips.photoCount` are denormalized for dashboard performance. Cloud Functions maintain them from subcollection changes.

