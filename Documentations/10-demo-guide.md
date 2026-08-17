# Demo Guide

## Short Pitch

PuraTrip is a shared trip workspace. A group can create a trip, invite members, track expenses and settlements, upload media/documents, share live locations, chat, and receive notifications from one installable web app.

## Recommended Demo Setup

Prepare:

- Two test user accounts.
- One existing demo trip.
- A small image, one short video, and one PDF.
- Admin account access if showing admin dashboard.
- Browser notification permission already allowed if showing push notifications.

## Five-Minute Demo Flow

1. Open PuraTrip and sign in.
2. Show dashboard with trip cards and summary chips.
3. Create a new trip or open the demo trip.
4. Share the invite link and explain `/invite/:tripId`.
5. Open Finances and add an expense split between members.
6. Show balance and settlement suggestion.
7. Add a payment from the settlement suggestion.
8. Open Media and upload/preview an image or video.
9. Open Docs and show document upload/list.
10. Open Planner and show trip plan editing.
11. Open Chat and send a message.
12. Open Locations and explain live sharing.
13. Show Profile with verified phone linking.
14. Show Admin dashboard if audience is technical or operational.

## Technical Demo Talking Points

- React routes are lazy-loaded for performance.
- Firestore realtime listeners keep every participant synced.
- Cloud Functions maintain aggregate counters and notifications.
- Storage holds originals and generated thumbnails.
- The authenticated `/download` proxy avoids CORS issues and protects trip files.
- PWA setup allows installation and app-like usage.

## Business Logic Talking Points

- Expenses are split equally across selected participants.
- Payments adjust balances without deleting original expense history.
- Settlement suggestions reduce who needs to pay whom.
- Trip membership is controlled by the `users` email array.
- Admin email broadcasts are sanitized and logged.

