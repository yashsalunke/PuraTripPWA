# Implementation methods

## Current implementation update — October 5, 2026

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
6. Update `functions/index.js`, rules/configuration if needed, and backend docs.

## Change review questions

- Does this add a duplicate query, listener, route, cache, or notification?
- Can a user access another user's trip, file, or profile through this path?
- What happens when the device is offline or the write partially fails?
- Does this change require a Firestore index, migration, Function deployment, Hosting deployment, or Android release?
- Is the behavior verified locally only, or also in the deployed environment?
