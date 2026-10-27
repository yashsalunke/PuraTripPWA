# Implementation methods

## Implementation safeguards

Acquire the finance ref-backed submission lock before validation and release it on every invalid or completed path. Keep PDF export async, preserve the sanitizer allow-list, and treat preview identity as read-only.

## New frontend feature

1. Identify the route, owning page, existing context, data source, and mobile behavior.
2. Reuse existing types, utilities, listeners, and design patterns.
3. Define loading, empty, offline, error, permission, and success states.
4. Implement the smallest isolated component or utility.
5. Add or update tests and relevant documentation.
6. Run build, lint, tests, and diff checks.

## Firestore write

1. Confirm the document path and ownership model.
2. Validate inputs in the client for UX and again in trusted backend/rules for security.
3. Decide whether a summary/counter Function must be updated.
4. Handle optimistic UI rollback or wait for the listener.
5. Test duplicate clicks, offline failure, permission denial, and retry.

## New Function

1. Choose callable, HTTP, trigger, or schedule based on the event boundary.
2. Validate authentication, authorization, payload shape, and size.
3. Make retries idempotent and avoid duplicate notifications.
4. Keep secrets in runtime configuration, not source.
5. Add operational logging without personal data.
6. Update the owning module (`functions/index.js` or `functions/privacy.js`), relevant policy helpers, rules/configuration and backend docs.

## Privacy-impacting change

1. Identify data, purpose, recipients, authenticated identity, eligibility, consent category, retention and erasure effects.
2. Preserve owner-profile hydration and the pre-eligibility/post-withdrawal rights path; use scoped projections for cross-user display.
3. Validate trusted ownership/membership and deny unrelated users. Test partial login writes and phone tokens without email claims when identity handling changes.
4. If processing purposes materially change, assess fresh consent and update the notice version consistently in frontend, backend and both rules. Editorial dates are separate.
5. Review provider/human-operation work without claiming it is completed by source edits.
6. Update public policy/help, user and engineering guides, release requirements and current `.codex-context.md` knowledge.
7. Coordinate matching Functions, frontend and rules across both active Hosting sites; record live evidence separately.

## Change review questions

- Does this add a duplicate query, listener, route, cache, or notification?
- Can a user access another user's trip, file, or profile through this path?
- What happens when the device is offline or the write partially fails?
- Does this change require a Firestore index, migration, Function deployment, Hosting deployment, or Android release?
- Is the behavior verified locally only, or also in the deployed environment?
