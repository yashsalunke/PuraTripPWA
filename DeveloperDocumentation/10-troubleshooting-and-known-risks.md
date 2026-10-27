# Troubleshooting and known risks

## Diagnose the actual boundary

Record the target/version, account role, exact failing read/call/path and sanitised error. Do not loosen rules or convert denied reads into empty lists to hide a failure.

| Symptom | Investigate |
| --- | --- |
| Owner profile fails during login | Partial profile hydration and matching rules; Auth can precede Firestore profile creation |
| Returning OTP account loses access | Linked immutable profile email fallback when the token has no email claim |
| Names, suggestions or Admin list fail | Scoped callable deployment/callers; legacy client profile collection queries are intentionally denied |
| Admin sees callable data but cannot list trips | Trusted allow-list and Auth `admin` claim are separate |
| Trip blocked after update | Adult/current-notice consent, erasure lock, membership and compatible frontend/Functions/rules versions |
| Invite rejected | Limited preview callable, trip status and eligible joining identity |
| Phone lookup returns nothing | E.164, linked/verified number, separate discoverability opt-in |
| Export download fails | Owner and 24-hour expiry, Storage metadata, authenticated `downloadFile` CORS fallback |
| Deletion accepted but incomplete | `erasureJobs` status, lease, error/retry schedule, storage permissions, final Auth removal |
| Retained data does not expire | 366-day timestamps, daily scheduler, legal holds and failed cleanup visibility |
| Push/email missing | Consent/category/topic, token lifecycle, provider configuration, deployed handlers and actual recipients |
| Analytics or ads absent | Default-off consent, eligible account; ads also require verified external setup and readiness flag |
| Wrong finance balance | Source expenses/payments, `balanceSummary`, triggers and recomputation tools |
| Stale PWA | Target version, service-worker/cache headers and update flow; preserve Auth/Firestore persistence |
| Google popup/CSP failure | Actual deployed headers, authorised domains, fixed authDomain and `/__/` redirect exemption |
| Emulator port stays occupied | Inspect the exact demo-project Java process before stopping only that verified orphan |
| Vite access error on Windows | File locks and generated artifacts; inspect worktree before retrying |

## Known limits

Client duplicate-submit locks do not provide durable cross-device idempotency. PDF generation is asynchronous; await the export. Keep the HTML sanitiser allow-list and preview read-only identity intact.

Legacy data may lack summaries. Large reads need continued measurement and bounded/on-demand loading. Legacy uploads without ownership metadata require manual erasure review.

Provider originals/backups, member-downloaded copies and unidentified free-text references are not exhaustively covered by automatic export/erasure. Account-linked analytics must not be called anonymous.

Local tests cannot prove live Functions, rules, Google/OTP auth, notifications, CMP/GA settings, contracts or retention operations. Record open operational work in the release record; see [Privacy operations](./PrivacyAndDPDP.md).
