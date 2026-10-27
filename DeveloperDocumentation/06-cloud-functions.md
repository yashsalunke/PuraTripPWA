# Cloud Functions

Functions use Node.js 22. `functions/index.js` registers the privacy module as well as existing trip and operational handlers.

## Function groups

- Existing operations: production health/events, analytics, notifications, release broadcasts, trip totals, photo counts, thumbnail generation, decision/emergency conflicts, migrations and authenticated downloads.
- Consent: `acceptPrivacyNotice`, `updateMyPrivacyPreferences`.
- Scoped reads: `getMemberProfiles`, `getTripSettlementProfiles`, `getTripInvitePreview`, `findParticipantByPhone`, `getAdminUserProfiles`.
- Rights: `createPrivacyRequest`, `managePrivacyRequests`, `exportMyPrivacyData`, `deleteMyAccount`.
- Erasure/retention: `processAccountErasure`, `retryAccountErasure`, `purgePrivacyRetention`.
- Existing auth helpers include `checkPhoneLoginEligibility` and session revocation.

Find the actual export and its callers before editing. `functions/privacy.js` owns the privacy handlers; `functions/privacyPolicy.js` provides pure policy/validation helpers.

## Important contracts

Validate caller identity, payloads, eligibility and trip membership at trusted boundaries. Profile/rights Admin reads use an explicit allow-list and are logged; they do not justify broad client profile access.

Deletion requires authentication within five minutes. It does not require settled balances. Acceptance locks processing, disables optional consent, queues a job and revokes sessions; it is not completion. Workers use leases/retries and preserve other members' financial amounts while removing identifying references. Auth is deleted last.

Exports are owner-authorised temporary JSON, not binary archives or a complete provider/legal discovery result. `downloadFile` handles owner/expiry-checked privacy exports as well as membership-checked trip files; it is the authenticated fallback for Storage CORS failures.

Daily schedules retry erasure and expire retained records/files. Logs and failures must not leak private content. A valid legal hold changes cleanup handling and requires documented operator review.

## Checks and release

```powershell
node --check functions/index.js
node --check functions/privacy.js
node --check functions/privacyPolicy.js
npm.cmd run test:privacy-rules
```

See [deployment](../DEPLOYMENT.md) before release. Matching frontend, scoped Functions and both rules must ship together. Schedulers, bucket permissions, SMTP, messaging and required GCP APIs need live verification. Function source and passing emulators do not prove deployment.
