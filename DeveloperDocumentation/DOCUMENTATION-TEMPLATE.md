# Change documentation template

## Problem and resulting behavior

State the concrete trigger, affected user and resulting behavior. Link the current implementation sources and owning documentation.

## Scope and data flow

- Frontend/routes and user help:
- Functions and listeners/triggers:
- Firestore/Storage rules and indexes:
- Hosting/PWA and generated versions:
- Android wrapper, if affected:

Describe reads/writes, loading/offline/failure/retry behavior and ownership.

## Security and privacy

State eligibility, authenticated identity, profile projection, recipient visibility, consent category, withdrawal and retention/erasure effects. Identify provider/operational work separately. Do not invent signed agreements, verified identities, regions or legal certification.

If changing processing purposes, assess fresh consent and synchronise the notice version across frontend/backend/rules. An editorial update date alone does not require a new consent version.

## Validation

List meaningful checks and outcomes. Separate unit/emulator/synthetic browser evidence from live provider/device checks and pending work. Explain why a test was unnecessary for a documentation-only change.

## Release and rollback

State required matching frontend, Functions and rule versions; targets, migration, version effects, authorisation and rollback compatibility. Record actual deployment evidence, not an inferred status.

## Documentation and memory

Update user-facing policy/help where behavior changes, engineering contracts, release guidance and `.codex-context.md` current project knowledge. Preserve dated history as history.
