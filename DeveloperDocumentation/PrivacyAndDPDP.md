# Privacy implementation and operations

Operator and privacy contact: **YS Digi Solutions**, **puratripapp@gmail.com**.

This is the operating contract for the implemented controls. Repository tests establish local behavior; they do not establish provider contracts, deployed configuration or a legal certification.

The published notice text and editorial date live in `src/config/privacyNotice.ts`; operator/contact and consent version live in `src/config/privacy.ts`. The editorial update date is October 27, 2026; the processing-consent version remains `2026-10-26`. Editorial clarification does not itself introduce a new processing purpose. Public Terms and Support use the same contact/date. [User guides](../Documentations/README.md) explain choices without implementation instructions; [deployment](../DEPLOYMENT.md) records the shared-backend rollout boundary. Dated historical release records are not live deployment evidence.

## Application boundaries

- All account/trip access needs `adultConfirmed`, `privacyConsent`, current `privacyNoticeVersion` and no `erasureRequested` lock. `acceptPrivacyNotice` evaluates a declared birth date in India calendar time. The birth date is neither stored nor logged. This is self-declaration, not identity verification. Existing users must complete the new gate. Children have no parental-consent route.
- `users/{uid}` is private to its owner, including before onboarding so login/profile hydration and privacy rights remain usable. Client collection queries, cross-user reads and client deletion are denied. Eligibility and consent fields are server-controlled. `email` cannot be changed to another identity; verified phone changes must match the Firebase token.
- `getMemberProfiles` returns names, photos and emails only for shared trip relationships. `getTripSettlementProfiles` checks the requested trip and returns the settlement display fields, including only the last four bank account digits. `getAdminUserProfiles` uses the existing trusted admin allow-list, returns an explicit administrative field projection and logs access. Direct broad trip Admin reads still require the existing `admin` Auth claim.
- Phone discovery requires a verified linked number plus separate `phoneDiscoverable: true`. Existing linked numbers default to undiscoverable until enabled. OTP login still uses the pre-authentication eligibility callable; that endpoint returns only `{ exists }` and is rate limited.
- Invite previews come from `getTripInvitePreview` and contain no private member list, finances, documents or contact details. Private trip/subcollection reads require membership, creator status or the admin claim. A join may change only membership; a member can remove their own membership.
- Optional analytics and notification preferences default to false. Both manual account-linked events and native Analytics require consent. Native initialization is lazy; explicit event parameters exclude trip IDs/query strings. Review enhanced-measurement settings in GA before production; disable automatic form/outbound/search tracking on private surfaces. Firebase Auth/Firestore persistence is essential and must not be globally cleared during sign-out or PWA updates.
- Advertising remains off unless `VITE_ADSENSE_CONSENT_READY=true`, adult app access and advertising consent are all present. Keep the environment flag false until the actual Google Privacy & Messaging/CMP, relevant regions, cookie handling, CSP and withdrawal behavior have been validated. This application preference does not claim to replace Google's required CMP in regulated regions. Never enable the flag as a shortcut around external setup.
- Push tokens are saved only after notification opt-in. Email and push delivery enforce current consent and topic settings; product broadcasts additionally require marketing opt-in. Rights/security responses are operational communications and are handled through the privacy workflow. Browser notification permission alone is insufficient consent.

## Rights workflow

`/privacy-choices` is always reachable, including before adult confirmation and after withdrawal. It supports preference changes, export, erasure, correction/access/grievance/nomination requests, and request history. Profile links to the same controls. Signed-out/lost-account/under-18 users can email the published contact.

`createPrivacyRequest` uses the UID and a retry-stable request identifier. The request is private to its owner. Admin's privacy request panel uses `managePrivacyRequests`, logs access, and records review/resolution and the response. The response includes the business privacy contact. Aim for 30 days; monitor grievances against the published maximum of 90 days. Assign a real human at YS Digi Solutions to monitor the inbox and queue daily. No email has been sent by this implementation task.

For access: verify account ownership, identify personal data and recipients, provide the self-service export plus requested processor/backup/former-trip/free-text records after review. `exportMyPrivacyData` includes the full profile, accessible nested trip records, consent history, and linked account records. It writes an owner-only JSON Storage object with 24-hour access expiry. Original binary uploads remain separate downloads. Do not present the self-service export as an exhaustive statutory access response. Use authenticated Storage SDK reads with the existing authenticated `/download` proxy as a CORS fallback; both paths enforce owner and expiry without requiring trip eligibility. Never expose a bearer download URL for the export.

For correction: self-service profile edits cover account/settlement fields; handle other records through a request and verify impacts on shared records. For nomination: record the nomination request and verify nominee identity/authority and the event enabling exercise before disclosure. Never accept an arbitrary nominated email as immediate access authority. Offer the notice and assistance in the requested Eighth Schedule language; staff translation/fulfilment must be arranged by the operator.

## Deletion and retention

`deleteMyAccount` requires recent authentication but no settled balance. It immediately locks app use, disables optional processing and queues `erasureJobs/{uid}`. The repeatable `processAccountErasure` worker removes active account data and owned records/files, anonymises identifying references while preserving shared financial values/splits, transfers trip organisation to a remaining member and deletes Auth last. A daily retry handles queued/failed/abandoned jobs. Review failed jobs rather than treating a queued response as completed deletion.

Removed records/files are isolated in `privacyArchives/{uid}` and `privacy-retained/{uid}/...`; client reads are denied, including Admin clients. Copies have no Firebase bearer download token. These records expire after 366 days, with daily cleanup. This implements a one-year processing/security retention policy; the operator must validate applicable legal purposes and effective dates, avoid reuse for analytics/marketing, and document any justified exception. Set a documented `legalHold: true` on the archive through a trusted operator when a hold is required, and review/release it explicitly. Archive file expiry also checks this hold.

Analytics/operational/notification records expire after 366 days; requests/access records after the specified event/resolution expiry. The scheduler processes batches until exhausted. Export objects become inaccessible after 24 hours and are physically removed on the next daily sweep. Backups, provider logs, Drive originals, participant-downloaded copies and unidentified free text need a separate verified handling process. Legacy orphan files without uploader ownership metadata need manual review; new uploads include owner UID metadata. Do not claim complete physical deletion until provider retention and exceptions have been checked.

Withdrawal closes further account/trip processing but is not account erasure. If a purpose has ended, process the erasure request and coordinate processor deletion/retention. Review dormant accounts/trips periodically, document whether their purpose continues, and notify users before any applicable inactivity-based expiry. Do not apply a large-platform inactivity schedule blindly to this service without checking whether its class and thresholds apply.

## Vendor and transfer register

| Provider/service | Data/purpose | Operator evidence required |
| --- | --- | --- |
| Google Firebase / Google Cloud | Auth/OTP, database, files, functions, Hosting, push, infrastructure logs | Applicable data-processing/security terms, subprocessors, actual resource regions, backup/soft-delete periods, access logging and incident contacts |
| Google Analytics | Opted-in usage/device data | Property retention settings, enhanced-measurement settings, actual data location/transfer terms and deletion procedure |
| Google AdSense | Disabled pending consent readiness | Actual advertising/CMP terms, publisher setup, regional requirements and withdrawal test before enabling |
| Configured SMTP provider | Opted-in recipient address and message content | Identify the real SMTP host/provider from approved runtime configuration; document contract, location, logging and deletion without committing credentials |
| Google Drive, when a user imports | Selected documents and authentication tokens as used by the integration | Validate OAuth scopes, revocation, selected-content processing and clarify that the user's source file is not deleted by PuraTrip account erasure |

Do not invent provider regions or claim all data stays in India. Check applicable government transfer restrictions, provider terms and actual infrastructure. Maintain the evidence and processor instructions outside source control if they contain account or contractual details. Contracts cannot be executed by changing application code.

## Incident response

1. The YS Digi Solutions operator receiving a report records awareness time, incident lead, affected data/accounts/processors and evidence location. Restrict access to incident records.
2. Contain access, stop exposed paths and coordinate provider containment while preserving necessary logs/evidence. Record each action and decision.
3. Assess applicable duties with qualified counsel. The notified DPDP Rules provide for affected-person and Board intimation without delay and a detailed Board follow-up within 72 hours, subject to the stated extension mechanism. Do not delay initial intimation while collecting final details. Also assess other applicable reporting duties independently.
4. Prepare notices stating what happened, relevant consequences, mitigation, protective actions and the business response contact. Obtain the operator's approval and use the applicable official mechanism; never assume a promotional-notification opt-out prevents a legally required incident notice.
5. Record notification evidence, root cause, corrective controls, processor actions and closure. Review effectiveness and retain the required security records under the documented policy.

## Verification and release

- `npm.cmd run typecheck`, `npm.cmd test`, `npm.cmd run test:privacy-rules`, targeted ESLint, `node --check functions/index.js`, `node --check functions/privacy.js`, and `git diff --check`.
- Emulator configuration is isolated in `firebase.privacy-test.json`, uses only the `demo-puratrip-privacy` project, and tests Auth/Firestore/Storage plus trusted handlers. No real personal records are needed.
- `npm.cmd run build` typechecks/bundles without bumping `package.json.version`; Vite generates the update manifest from that single `YYYY.MM.DD.N` source. Hosting/full deployment scripts perform the date/counter bump once, while Functions-only deployment leaves it unchanged. Do not deploy just `firestore.rules`: the scoped Functions and matching frontend must ship together. Export/erasure workers need authenticated Storage access, bucket permissions, Cloud Scheduler and the required Firebase/GCP APIs. Existing Compute Engine API deployment issues must be rechecked at release time.
- Before any production rollout, coordinate a maintenance/release window, deploy Functions/Hosting/rules consistently, verify admin claims, then exercise Google and phone login, mandatory reconsent, participant names/suggestions, opt-in phone lookup, payments, chat, invites, notifications and withdrawals with two disposable accounts. Verify denied third-user/profile/file access and complete a disposable-account export/erasure with worker/archive/expiry evidence. Do not use a real user account to test deletion.

Official references: [DPDP Act 2023](https://www.meity.gov.in/static/uploads/2024/06/2bf1f0e9f04e6fb4f8fef35e82c42aa5.pdf), [commencement notification](https://www.meity.gov.in/static/uploads/2025/11/c56ceae6c383460ca69577428d36828b.pdf), [notified Rules 2025](https://www.meity.gov.in/static/uploads/2025/11/53450e6e5dc0bfa85ebd78686cadad39.pdf). Check subsequent notifications/corrigenda and applicability at release; the primary operational phase was notified for eighteen months after publication.
