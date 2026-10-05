# Cloud Functions

## Current implementation update — October 5, 2026

No Cloud Function contract changed in the current finance duplicate-submit or client utility updates. Verify Functions separately after deployment.

## Function groups

- Operational events and health: `reportClientOperationalEvent`, `getOperationalEvents`, `updateOperationalEventStatus`, `monitorProductionHealth`.
- Analytics/privacy cleanup: `logAnalyticsEvent`, `getAdminAnalytics`, `purgeExpiredPrivacyData`.
- Notifications: email/push triggers, release broadcasts, media push, itinerary reminders, payment reminders.
- Trip summaries: expense/payment triggers and photo-count maintenance.
- Conflicts: decision and emergency-pack triggers.
- Account: session revocation and account deletion.
- Maintenance: migration/recompute callables.
- File delivery: `downloadFile` and thumbnail generation.

Before editing `functions/index.js`, find the exact export and its callers. Preserve idempotency for triggers and scheduled jobs. Verify callable authorization and rules together.

## Deployment

```powershell
node --check functions/index.js
firebase.cmd deploy --only functions
```

Function code is not live until deployed. Scheduled functions and notification delivery require deployed code, configured provider credentials, valid rules, and live event testing.
