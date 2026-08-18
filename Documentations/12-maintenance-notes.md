# Maintenance Notes

## Project Conventions

- Use `npm.cmd run build` after frontend changes.
- Keep Firebase secrets out of committed files.
- Preserve Firebase Hosting targets in `.firebaserc` and `firebase.json`.
- Keep ads low-impact and away from active controls.
- Use in-app media preview; keep download actions separate.
- Use in-app document preview where supported; keep download as fallback.
- Guard async writes that can be double-submitted.
- Prefer Firestore as source of truth and Cloud Functions for derived aggregates.
- Update `src/config/releaseNotes.ts` and `RELEASE_NOTES.md` before user-facing deployments.
- Keep `src/pwaUpdate.ts` active so deployed PWA updates can activate and reload without repeated manual refreshes.

## Code Areas to Treat Carefully

| Area | Reason |
| --- | --- |
| `src/pages/TripDetails.tsx` | Central trip workflow and many shared states |
| `src/services/UploadManager.ts` | Upload lifecycle, thumbnails, proxy downloads |
| `functions/index.js` | Notifications, email, counters, proxy security |
| `firebase.json` | Hosting targets, cache headers, and `/download` rewrite |
| `src/firebase/config.ts` | Firebase project config and FCM VAPID setup |
| `src/utils/tripUtils.ts` | Financial balance and settlement logic |
| `src/pages/Home.tsx` | Dashboard sorting, pinning, and user-specific settled grouping |
| `src/components/DocumentsTab.tsx` | Uploads, Drive import, folder recursion, preview, access controls, delete/download behavior |
| `src/config/releaseNotes.ts` | Release id that controls What's New popup visibility |
| `src/pwaUpdate.ts` | Service worker update check and one-time reload behavior after deployments |

## Known Technical Debt

- Firestore and Storage rules should be documented from deployed rules, not only inferred from app code.
- Some aggregate data is denormalized and depends on Cloud Functions being deployed.
- Email and push delivery require live environment verification.
- Admin maintenance actions scan all trips and may need batching/pagination as data grows.
- Document access is currently enforced in the app UI; Firestore and Storage rules should be reviewed before relying on it as a security boundary.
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
- Automate release id generation during deployment.
