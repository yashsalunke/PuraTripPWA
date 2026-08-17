# Maintenance Notes

## Project Conventions

- Use `npm.cmd run build` after frontend changes.
- Keep Firebase secrets out of committed files.
- Preserve Firebase Hosting targets in `.firebaserc` and `firebase.json`.
- Keep ads low-impact and away from active controls.
- Use in-app media preview; keep download actions separate.
- Guard async writes that can be double-submitted.
- Prefer Firestore as source of truth and Cloud Functions for derived aggregates.

## Code Areas to Treat Carefully

| Area | Reason |
| --- | --- |
| `src/pages/TripDetails.tsx` | Central trip workflow and many shared states |
| `src/services/UploadManager.ts` | Upload lifecycle, thumbnails, proxy downloads |
| `functions/index.js` | Notifications, email, counters, proxy security |
| `firebase.json` | Hosting targets, cache headers, and `/download` rewrite |
| `src/firebase/config.ts` | Firebase project config and FCM VAPID setup |
| `src/utils/tripUtils.ts` | Financial balance and settlement logic |

## Known Technical Debt

- Firestore and Storage rules should be documented from deployed rules, not only inferred from app code.
- Some aggregate data is denormalized and depends on Cloud Functions being deployed.
- Email and push delivery require live environment verification.
- Admin maintenance actions scan all trips and may need batching/pagination as data grows.
- `photos` collection stores both photos and videos; a future rename to `media` would be clearer but requires migration.
- Trip membership is email-based; auth identity is UID-based. This is workable but needs consistency checks when emails change.

## Suggested Future Documentation

- Screenshots for each core workflow.
- Architecture diagram image for presentations.
- Firestore rules document copied from deployed rules.
- Storage rules document copied from deployed rules.
- API contract for callable functions.
- Production incident history.
- Release changelog.

## Future Improvements

- Add automated unit tests for `tripUtils`.
- Add integration tests for invite, finances, media upload, and admin guard.
- Add structured Cloud Function logs with event IDs.
- Add pagination for admin data loading.
- Add explicit notification preferences UI.
- Add export/reporting for trip finance summary.
- Add data retention and deletion workflow for user privacy.

