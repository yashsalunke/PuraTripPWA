# PuraTrip Engineering Handoff

This folder is the primary onboarding pack for developers working on PuraTrip.

This folder is the developer source of truth for architecture, code standards, Firebase, infrastructure, security, testing, operator-run deployment and maintenance. User-facing help belongs in [Documentations](../Documentations/README.md). Read [.codex-context.md](../.codex-context.md) before changes.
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
12. [Privacy, DPDP and rights operations](./PrivacyAndDPDP.md)

## Source-of-truth boundaries

- Product workflows and user language: `Documentations/02-functional-documentation.md`
- Technical architecture and data access: `02-system-map.md` and `05-firebase-and-data-access.md`
- Deployment operations: `07-infrastructure-and-environments.md` and root `DEPLOYMENT.md`
- Security rules and implementation: `09-security-rules.md`
- Testing and operator-run releases: `08-testing-and-release-checklist.md`
- Privacy operating contract and open provider/human work: `PrivacyAndDPDP.md`
- Published notice content/editorial date: `src/config/privacyNotice.ts`; consent version/operator/contact: `src/config/privacy.ts`
- Public pages: `/privacy-policy`, `/terms-of-service`, `/support`, `/privacy-choices`
- Current implementation: `src/`, `functions/`, Firebase rules, and `firebase.json`

If code and documentation disagree, treat the code and deployed Firebase configuration as the implementation to verify, then update the affected documentation in the same change.

## Working agreement

- Do not commit secrets or real `.env` values.
- Do not deploy without owner approval.
- Every change must include tests or a written reason why testing is not practical.
- Record deployment and live-verification status honestly; local build success does not prove deployed behavior.
