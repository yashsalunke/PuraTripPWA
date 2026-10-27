# Coding standards

## Implementation safeguards

Preserve the existing sanitizer allow-list, await async PDF generation, and keep finance submission locks balanced on every exit path.

## TypeScript and React

- Keep strict types; avoid `any` unless the boundary is documented.
- Use functional components and hooks.
- Keep route orchestration in pages and reusable behavior in components/hooks.
- Keep calculations in pure utilities where possible.
- Prefer explicit props and named functions over opaque inline logic.
- Use stable keys and clean up every listener, timer, subscription, and object URL.

## Naming

- Components/pages: `PascalCase`.
- Utilities, hooks, handlers: `camelCase`; hooks start with `use`.
- Types/interfaces: descriptive `PascalCase` names.
- Firestore fields and callable payloads: stable `camelCase` names.
- Use the existing collection and field names; do not create near-duplicates.

## UI and UX

- Preserve responsive behavior and mobile-safe touch targets.
- Reuse existing theme tokens and MUI patterns.
- Show loading, empty, offline, success, and failure states.
- Do not duplicate navigation or data listeners for a feature that already exists.
- Protect destructive actions with clear confirmation and useful error messages.

## Data and async code

- Normalize email comparisons consistently.
- Treat Firestore listeners as subscriptions: unsubscribe on cleanup.
- Update UI optimistically only when rollback is defined; let realtime data remain authoritative.
- Bound reads and avoid account-wide listeners when trip-scoped data is enough.
- Never log tokens, passwords, private files, full emails, or sensitive trip content.

## Privacy boundaries

- Never query another user's full profile from the client; use the authorised projection callable for the task.
- Keep eligibility, consent and erasure locks server-controlled. Reset account-bound optional processing and caches on account/consent changes.
- Never store or log the declared birth date, OTPs, tokens or private request contents in diagnostics.
- Preserve owner-only partial profile hydration, phone-token identity fallback and access to privacy rights before eligibility/after withdrawal.
- Keep export ownership/expiry and erasure leases, retries, retention and finance anonymisation intact.
- Write public help and release copy in plain user language; keep Firebase, deployment and operator follow-up in engineering docs.
- Keep `.codex-context.md` current as project knowledge, not a sequence of change entries.

## Comments

Comment intent, business rules, security assumptions, data-flow boundaries, and non-obvious tradeoffs at module and decision points. Do not comment obvious syntax or every line. When behavior is temporary or legacy-compatible, say what can remove the workaround. Keep comments next to the code they explain and update them in the same change.

## Git

Use Conventional Commit style: `feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:`. Keep commits focused. Include migration, deployment, and rollback notes when relevant.
