# PuraTrip Documentation Index

PuraTrip is a React, TypeScript, Vite, and Firebase Progressive Web App for group trip planning, shared expenses, payments, media, documents, live locations, chat, and notifications.

Use this folder as the project handover and demonstration pack.

For developer onboarding, coding standards, implementation methods, and infrastructure handoff, start with [DeveloperDocumentation](../DeveloperDocumentation/README.md).

The October 5, 2026 update added finance duplicate-submit protection, maintained libraries for PDF export, sanitization, phone validation, and route metadata, plus clearer Home balance language. See [release notes](../RELEASE_NOTES.md) and [testing and QA](./09-testing-and-qa.md).

## Documents

- [Project Overview](./01-project-overview.md): product purpose, users, core value, and feature map.
- [Functional Documentation](./02-functional-documentation.md): user-facing workflows and business rules.
- [Technical Architecture](./03-technical-architecture.md): frontend, backend, routing, state, PWA, and build design.
- [Data Model](./04-data-model.md): Firestore collections, fields, relationships, and Storage paths.
- [Backend and Integrations](./05-backend-and-integrations.md): Firebase services, Cloud Functions, notifications, email, download proxy, and ads.
- [Operational Runbook](./06-operational-runbook.md): routine operations, monitoring, and recovery.
- [Deployment Guide](./07-deployment-guide.md): local setup, build, Firebase targets, and release process.
- [Security and Privacy](./08-security-and-privacy.md): authentication, authorization assumptions, personal data, and secrets.
- [Testing and QA](./09-testing-and-qa.md): test checklist and manual verification flows.
- [Demo Guide](./10-demo-guide.md): short demonstration script for presenting the project.
- [Troubleshooting](./11-troubleshooting.md): common issues and fixes.
- [Maintenance Notes](./12-maintenance-notes.md): known risks, conventions, and future improvements.
- [Root Release Notes](../RELEASE_NOTES.md): latest major changes, minor changes, fixes, and verification notes.

## Quick Commands

```powershell
npm.cmd install
npm.cmd run dev
npm.cmd run build
firebase.cmd deploy --only hosting:prod
firebase.cmd deploy --only functions
```

## Important Current Facts

- Firebase project: `pura-trip-firebase`
- Hosting targets: `dev` -> `puratripdev`, `prod` -> `puratrip`
- Frontend entry: `src/main.tsx`
- App shell and routes: `src/App.tsx`
- Firebase config: `src/firebase/config.ts`
- Main trip workspace: `src/pages/TripDetails.tsx`
- Cloud Functions: `functions/index.js`
- Production build output: `dist`
