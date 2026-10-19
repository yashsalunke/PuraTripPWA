# Functional Documentation

## Authentication

Users can sign in with Google. Returning users who have linked and verified a mobile number can also sign in with phone OTP. Protected pages redirect unauthenticated users to `/login`.

## Current implementation update — October 5, 2026

Finance create/edit actions reject rapid duplicate submissions. Finance PDF export is asynchronous and uses `pdf-lib`; CSV export is unchanged. Home balance labels use `You pay` and `You get`.

The root route `/` is public. Signed-out visitors see app information and login actions. Trip data and other user-specific features remain hidden until sign-in.

Profile setup supports name, profile photo, and verified mobile number. A verified number lets other users add that account to a trip by phone number.

## Dashboard

The dashboard loads active trips where the signed-in user's email appears in the trip `users` array. Each trip card shows member count, media count, expense count, total amount, and a payment summary for the current user.

Dashboard rules:

- Trips sort by `createdAt`, newest first.
- Trips without usable created-date data appear last.
- The dashboard waits for trip data, profile settings, and settled-trip filtering before showing trip cards.
- Users can pin trips to the top of their own dashboard.
- Users can manually mark or reopen a trip using the compact settled icon on the trip card.
- Settled state is stored per user, not on the trip for all members.
- A trip automatically moves to Older Settled Trips for the current user when that user's balance is zero and no expense/payment involving that user happened for 30 days.
- If a new expense/payment involves that user, the trip returns to the current trips section.

## Create Trip

Users create a trip with:

- Trip name.
- Optional participants by email.
- Optional participants by verified phone number.

On submit, the app creates a document in `trips` with initial counters and `isActive: true`.
New trips also save created-date fields for stable dashboard sorting.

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
- Timeline
- Dashboard

The analytics page is available from the trip header and opens `/trip/:tripId/analytics`.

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

Videos use a generated thumbnail frame. The current video thumbnail version is `2`, which allows old videos to be detected and rebuilt.

## Documents

Users can upload supported documents to `trips/{tripId}/documents`. Supported files include common office files, PDF, text, CSV, ZIP, and image formats.

Document capabilities:

- Folder creation and breadcrumb navigation.
- In-app preview for images, PDFs, text files, and Office documents.
- Mobile PDF documents show direct open/download actions when the browser blocks embedded previews.
- Single document download.
- Multi-document and recursive folder ZIP download.
- Per-file and per-folder access controls for trip members.
- Read access allows open and download.
- Write access allows open, download, upload into writable folders, create/import folders in writable folders, and delete.
- Owners can manage access and always retain write access.
- Delete moves files and folders to Recycle Bin.
- Recycle Bin lets users restore documents and folder trees they deleted or can write to.
- Google Drive folder import, including nested folders and supported Google-native file exports.

## Participants

The trip participant list includes signed-in members and trip-only dummy users. The trip creator can add dummy users by username so expenses and payments can be planned before everyone joins. Dummy users cannot sign in or access other trips. The creator can later merge a dummy user into an existing signed-in member; financial records are reassigned to that member.

## Locations

The locations tab uses browser geolocation and stores each user's latest location in:

```text
trips/{tripId}/locations/{userEmail}
```

The map view subscribes to location documents so members can see each other live. Location sharing depends on browser permission and Google Maps configuration.

## Planner

The planner stores rich HTML content in the trip document `planner` field. The app normalizes direction to left-to-right and forces links to open in a new tab with safer link behavior.

## Itinerary

The Itinerary tab stores structured activities under `trips/{tripId}/itinerary`. Activities include date, start/end time, place, owner, status, notes, reminder and within-day order. Members can drag to reorder on desktop or use move controls on mobile, and can open a prefilled Google Calendar event for the trip group.

Scheduled reminders go to the assigned owner, or all trip members when an owner is not selected. Done and cancelled activities are excluded.

## Decision Center

Decision Center provides dedicated destination, hotel, activity, and custom votes. Members rank choices before a deadline. Ranked points remain visible, and the decision creator confirms the final choice. Per-member vote field updates prevent one member's vote from replacing another member's vote.

## Emergency Pack

Emergency Pack stores contacts, insurance, booking references, addresses, notes, and links to existing trip documents. It can download a self-contained HTML summary for offline access or printing. Linked files require a separate download.

Both sections display Firestore cache and pending-write state. Versioned edits that were based on stale offline data display a recoverable conflict warning with earlier/current choices.

## Chat

Trip chat stores messages in:

```text
trips/{tripId}/messages
```

Messages are ordered by timestamp and displayed in realtime. Polls can be created in chat. Polls support single-choice and multiple-selection voting, and options show selected/unselected state clearly.

## Timeline, Recap, and Analytics

Timeline combines expenses, payments, media, and documents into a chronological activity view. Multiple media or document uploads by the same user are grouped as count rows and can expand to show every file.

The Trip Dashboard shows the next three itinerary activities, outstanding settlement total, open and confirmed decisions, checklist completion, emergency-pack readiness, recent activity, spending highlights, shared-content totals, and quick links to Planner, Locations, Chat, and all primary sections.

The collapsed Trip Assistant can be expanded from the dashboard to answer common questions about personal balances, total trip cost, equal share estimates, biggest expenses, spending categories, payments, the next itinerary activity, pending decisions, incomplete tasks, members, documents, and recent changes. Answers use member names when profile data is available and can open the related trip section.

The trip workspace uses six main navigation sections: Dashboard; Plan for Itinerary, Planner, Checklist, and Decisions; Finances; Files for Media and Documents; Updates for Chat and Timeline; and Trip Info for People, Locations, and Emergency Pack. Merged sections use compact internal tabs while existing deep links continue opening the requested tool.

Archived trips remain available for reference in read-only mode. Members can review and export trip information, media, and documents, but cannot add or modify expenses, payments, files, or other trip content until the trip is reopened.

Search beside the trip notification bell searches only the current trip. Account-wide Search in the main navigation searches every trip the signed-in user belongs to. Both include trip details, planner, finances, media, documents, chat, itinerary, decisions, emergency-pack entries, and checklist items. Content-type filters narrow results; selecting a result opens the relevant trip section.

Analytics visualizes total expense, each member's contribution, owed amounts, and owes amounts.

## What's New

The app shows a What's New popup once per release to signed-in users. Release content is configured in `src/config/releaseNotes.ts`. Logged-in users save the last seen release id in their profile document; the browser also stores the last seen release id locally. Signed-out first visits go directly to the public landing experience.

If the release-status profile read fails, the popup remains visible for signed-in users so a failed status lookup does not incorrectly suppress an update.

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
- Itinerary reminder
- Payment added or updated
- Manual and automatic payment reminders for unpaid settlements
- Debt settled
