# Firebase and data access

## Identity and eligibility

Firebase Auth supports popup-only Google sign-in and linked-phone OTP for returning accounts. Auth and Firestore are independent: allow owner-only partial login/profile hydration before eligibility. Do not require a complete profile for the initial owner read or write.

Adult confirmation, current-notice consent and no erasure lock are required for trip processing. A declared birth date is checked server-side in India calendar time and is not stored or logged. Phone sessions without an email claim resolve the immutable linked profile email.

## Profile access contracts

| Need | Supported path | Scope |
| --- | --- | --- |
| Own profile and consent history | Owner document/subcollection read | Available before eligibility; restricted owner writes |
| Member names, emails, photos | `getMemberProfiles` | Shared-trip relationships only |
| Settlement display details | `getTripSettlementProfiles` | Requested trip access; bank account last four only |
| Phone lookup | `findParticipantByPhone` | Verified linked number plus explicit discoverability |
| Pre-auth OTP eligibility | `checkPhoneLoginEligibility` | Rate limited; only `{ exists }` |
| Admin account list | `getAdminUserProfiles` | Trusted admin allow-list, explicit projection, logged access |
| Invite preview | `getTripInvitePreview` | Limited preview without member/contact/file details |

Client collection queries and cross-user profile reads are denied, including for Admin clients. Broad trip Admin reads separately require the `admin` Auth claim. Do not widen profile rules to restore an obsolete query.

## Trip and privacy records

Membership is email-based in `trips.users`; profiles are UID-keyed. Trip roots, nested data and file paths enforce their membership/creator/admin rules. Dummy participants live under `trips/{tripId}/dummyUsers`, cannot authenticate, and merge through `mergeDummyTripUser`.

Privacy requests are owner-readable but written through trusted callables. Consent history is server-written. `erasureJobs`, `privacyArchives`, administrative access logs and retained files have no client access. UI feature flags and document/folder access selectors are not a substitute for rule enforcement.

AI itinerary chats are private owner records under `users/{uid}/aiChats/{chatId}`. The client loads only compact chat metadata until the user resumes a chat. Scope and safety checks run before Gemini; blocked safety attempts call `reportClientOperationalEvent` with category, trip and route metadata only, while prompt text is not logged. Admin-only operational-event access is required for review.

Exports are server-generated JSON under `users/{uid}/privacy-exports/`, owner-readable for 24 hours even without current trip eligibility. Daily cleanup removes expired export files. Original binaries and provider/backups/former-trip/free-text coverage require separate handling.

Restricted retained copies use a 366-day policy with daily cleanup and documented legal holds. Jobs/tombstones prevent stale-token profile recreation; failed erasure work must remain actionable.

## Queries, cache and errors

Prefer trip-scoped, bounded reads and existing summaries/listeners. Finance triggers maintain totals and `balanceSummary`; legacy data may need recomputation.

Reset account-specific state on logout, switch, consent withdrawal or deletion. Upload queues belong to a UID and restore only for that eligible owner. Do not clear Firebase Auth/Firestore databases when clearing application-owned data.

Translate permission failures into useful messages without silently treating denied data as empty. Avoid sensitive logging. Exact rules and handlers remain authoritative; verify live deployment separately.
