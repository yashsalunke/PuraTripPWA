# Demo Guide

## Current implementation update — October 5, 2026

Use the public landing page to explain the three-step flow: create a trip, invite the group, then plan and split costs. During the finance demo, verify rapid repeated clicks create one submission and show both CSV and PDF export. Home uses `You pay` and `You get` wording.

## Short Pitch

PuraTrip is a shared trip workspace. A group can create a trip, invite members, track expenses and settlements, upload media/documents, share live locations, chat, and receive notifications from one installable web app.

## Recommended Demo Setup

Prepare:

- Two test user accounts.
- One existing demo trip.
- A small image, one short video, and one PDF.
- A small Google Drive folder with nested supported files if showing Drive import.
- Browser notification permission already allowed if showing push notifications.

## Five-Minute Demo Flow

1. Open PuraTrip signed out and show the public home page.
2. Sign in.
3. Show dashboard with newest-first trip cards, pin icon, settled icon, and Older Settled Trips.
4. Create a new trip or open the demo trip. On a signed-out first visit, release notes do not interrupt the landing experience; the app tour can be replayed from Help Center after sign-in.
5. Share the invite link and explain `/invite/:tripId`.
6. Open Finances and add an expense split between members.
7. Show balance and settlement suggestion.
8. Add a payment from the settlement suggestion.
9. Open Media and upload/preview an image or video.
10. Open Docs, preview a document in-app, and import a Google Drive folder if configured.
11. Open Chat, send a message, and create a poll with multiple selections.
12. Open Timeline and show grouped media/document activity.
13. Open Recap and Analytics.
14. Open Planner and show trip plan editing.
15. Open Locations and explain live sharing.
16. Show Profile with verified phone linking.
17. Explain that payment details are stored as settlement information only; PuraTrip does not process peer-to-peer payments.
18. Demonstrate offline status and explain that cached data may remain available, while new writes and uploads need connectivity.
19. Show the What's New popup behavior by changing the release id in a test build.

## Technical Demo Talking Points

- React routes are lazy-loaded for performance.
- Firestore realtime listeners keep every participant synced.
- Cloud Functions maintain aggregate counters and notifications.
- Storage holds originals and generated thumbnails.
- The authenticated `/download` proxy avoids CORS issues and protects trip files.
- PWA setup allows installation and app-like usage.
- Firestore persistent local cache supports offline-friendly access to recently loaded data.
- Release notes are versioned in `src/config/releaseNotes.ts` and shown to signed-in users only.
- CSV and PDF exports cover finance data; export scope is not a full account archive unless the relevant feature explicitly offers it.

## Business Logic Talking Points

- Expenses are split equally across selected participants.
- Payments adjust balances without deleting original expense history.
- Settlement suggestions reduce who needs to pay whom.
- Dashboard settled grouping is user-specific and can also happen automatically after 30 days of no user-involving finance activity when the user's balance is zero.
- Trip membership is controlled by the `users` email array.
