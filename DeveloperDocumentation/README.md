# PuraTrip Engineering Handoff

This folder is the primary onboarding pack for developers working on PuraTrip.

Recent work added finance duplicate-submit protection, maintained utility libraries, and clearer Home balance wording. Use the testing checklist and release notes when validating or deploying these changes.
Read in this order:

1. [Developer onboarding](./01-developer-onboarding.md)
2. [System map](./02-system-map.md)
3. [Coding standards](./03-coding-standards.md)
4. [Implementation methods](./04-implementation-methods.md)
5. [Firebase and data access](./05-firebase-and-data-access.md)
6. [Cloud Functions](./06-cloud-functions.md)
7. [Infrastructure and environments](./07-infrastructure-and-environments.md)
8. [Testing and release checklist](./08-testing-and-release-checklist.md)
9. [Security rules](./09-security-rules.md)
10. [Troubleshooting and known risks](./10-troubleshooting-and-known-risks.md)
11. [Documentation template](./DOCUMENTATION-TEMPLATE.md)

## Source-of-truth boundaries

- Product workflows and business rules: `Documentations/02-functional-documentation.md`
- Technical architecture and data model: `Documentations/03-technical-architecture.md` and `04-data-model.md`
- Deployment operations: `Documentations/06-operational-runbook.md` and `07-deployment-guide.md`
- Security and privacy: `Documentations/08-security-and-privacy.md`
- Current implementation: `src/`, `functions/`, Firebase rules, and `firebase.json`

If code and documentation disagree, treat the code and deployed Firebase configuration as the implementation to verify, then update the affected documentation in the same change.

## Working agreement

- Do not commit secrets or real `.env` values.
- Do not deploy without owner approval.
- Every change must include tests or a written reason why testing is not practical.
- Record deployment and live-verification status honestly; local build success does not prove deployed behavior.
