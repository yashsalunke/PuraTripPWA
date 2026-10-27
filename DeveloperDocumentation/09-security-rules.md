# Security rules and privacy

Review both rules files, callables, headers and secrets together. Route guards, feature flags, sanitisation and duplicate-click locks support UX; they do not replace server authorisation.

## Enforced boundaries

| Resource | Current client contract |
| --- | --- |
| `users/{uid}` | Owner get, restricted create/update; no list, cross-user read or delete, including Admin clients |
| Eligibility/consent/erasure fields | Trusted server writes only |
| Own consent history | Owner read, no client writes |
| Trip roots/subcollections | Eligibility plus the applicable membership/creator/admin checks |
| Trip Storage paths | Eligible trip membership |
| Privacy requests | Owner read; trusted callables create/manage |
| Temporary privacy exports | Authenticated owner, unexpired metadata; no client writes; current trip eligibility not required |
| Erasure jobs, archives, retained files and access logs | No client access |

Read exact predicates before changes. Owner-only partial login/profile creation must remain possible before the adult/privacy gate. Phone linking must match the token, identity email cannot be substituted, and post-erasure stale tokens cannot recreate profiles.

## Compatibility and scoped projections

Use `getMemberProfiles`, `getTripSettlementProfiles`, `findParticipantByPhone`, `getTripInvitePreview` and `getAdminUserProfiles` instead of broad profile queries. Bank display receives last four digits only. Phone discovery requires explicit opt-in in addition to verification.

The trusted admin allow-list for callables is separate from the Auth `admin` claim used for broad trip reads. Do not widen profile access to repair an Admin client error.

Do not describe per-file/folder UI access selectors as independently enforced server security unless corresponding rules/handlers actually enforce them. Review existing bearer/download URLs separately; changing a rule does not revoke a copy someone already obtained.

## Privacy and verification

Age assurance is a checked self-declaration, not government identity verification. Optional analytics, notifications, marketing and advertising start off. Advertising needs an external consent setup as well as an app preference.

Verify owner, member, creator, non-member, Admin and signed-out cases, direct paths, partial profiles, missing token email, stale tokens, export expiry and repeatable erasure. Run the demo-project emulator suite and target-runtime checks.

Provider contracts, retention/backups, App Check settings and live rules need independent review. See [Privacy and DPDP operations](./PrivacyAndDPDP.md); tests are not legal certification.
