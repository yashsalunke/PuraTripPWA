# Functional Documentation

## Authentication

Users can sign in with Google. Returning users who have linked and verified a mobile number can also sign in with phone OTP. Protected pages redirect unauthenticated users to `/login`.

Profile setup supports name, profile photo, and verified mobile number. A verified number lets other users add that account to a trip by phone number.

## Dashboard

The dashboard loads active trips where the signed-in user's email appears in the trip `users` array. Each trip card shows member count, media count, expense count, total amount, and a payment summary for the current user.

## Create Trip

Users create a trip with:

- Trip name.
- Optional participants by email.
- Optional participants by verified phone number.

On submit, the app creates a document in `trips` with initial counters and `isActive: true`.

## Invite Flow

Trip invite URLs follow:

```text
/invite/:tripId
```

If the visitor is not signed in, they are sent to login and then returned to the invite path. If signed in, their email is added to the trip `users` array with `arrayUnion`, then they are redirected to the trip workspace.

## Trip Workspace

`/trip/:tripId` is the main working screen. It has tabs for:

- Finances
- Media
- Docs
- People
- Locations
- Planner
- Chat

The page performs a quick initial fetch for current trip data and then attaches realtime Firestore listeners.

## Finances

Expenses include:

- Description
- Amount
- Paid by
- Split with
- Category
- Timestamp

Payments include:

- From user
- To user
- Amount
- Method
- Timestamp

Business rules:

- Amount must be positive.
- Expense must have a payer and at least one split participant.
- Payment sender and receiver cannot be the same.
- Duplicate submissions are guarded with an in-progress ref.
- Dialogs close after validation, while a fixed progress panel remains visible until the write finishes.
- Cloud Functions recompute `totalAmount` and `expenseCount` from expenses.

Balance logic:

- Payer gets credited by the expense amount.
- Split participants are debited by equal share.
- Payments adjust balances between sender and receiver.
- Settlement suggestions greedily match largest debtors to largest creditors and round to two decimals.

## Media

Users can upload images and videos. Uploads go to Firebase Storage under trip-specific paths. Metadata is written to `trips/{tripId}/photos`.

Media capabilities:

- Upload progress toast.
- Image/video thumbnail generation.
- In-app preview dialog/player.
- Single download.
- Selection mode.
- Bulk zip download.
- Bulk delete.
- Sorting and grouping.
- Admin video thumbnail rebuild for missing or outdated video thumbnails.

Videos use a generated thumbnail frame. The current video thumbnail version is `2`, which allows old videos to be detected and rebuilt.

## Documents

Users can upload supported documents to `trips/{tripId}/documents`. Supported files include common office files, PDF, text, CSV, ZIP, and image formats. Documents can be listed and deleted from the trip document tab.

## Participants

The trip participant list is derived from the trip `users` array and user profile documents. Members can be added by email or linked phone number. Members can leave a trip. Trip owners can remove participants depending on UI permissions in the participant tab.

## Locations

The locations tab uses browser geolocation and stores each user's latest location in:

```text
trips/{tripId}/locations/{userEmail}
```

The map view subscribes to location documents so members can see each other live. Location sharing depends on browser permission and Google Maps configuration.

## Planner

The planner stores rich HTML content in the trip document `planner` field. The app normalizes direction to left-to-right and forces links to open in a new tab with safer link behavior.

## Chat

Trip chat stores messages in:

```text
trips/{tripId}/messages
```

Messages are ordered by timestamp and displayed in realtime.

## Notifications

The frontend creates notification documents for several user actions. Cloud Functions also send push notifications for Firestore events. If SMTP is configured, creating an in-app notification can also send an email.

Common notification events:

- Expense added
- Expense updated
- Expense deleted
- Media uploaded
- Document uploaded
- User joined trip
- Trip name changed
- Planner changed
- Payment added or updated
- Debt settled

## Admin

Admin access is controlled by the Firestore `admin` collection, where allowed emails are stored. Admin users can:

- View users and trips data.
- View nested trip expenses, payments, media, and messages.
- Send rich HTML email broadcasts to test recipients or all users.
- Rebuild missing/outdated video thumbnails.

