# Infrastructure and environments

## Current implementation update — October 5, 2026

Local library migrations and client safeguards still require Hosting, Functions, PWA, push, and device verification in the target environment.

## Firebase targets

- Project: `pura-trip-firebase`.
- Hosting `dev` target: `puratripdev`.
- Hosting `staging` target: `puratripstaging`.
- Hosting `prod` target: `puratrip`.
- Frontend build output: `dist`.
- Functions runtime: Node.js 22.

Configuration sources are `.firebaserc`, `firebase.json`, `firestore.rules`, `storage.rules`, `.env.example`, and `functions/package.json`.

## Deploy commands

```powershell
npm.cmd run build
firebase.cmd deploy --only hosting:dev
firebase.cmd deploy --only hosting:staging
firebase.cmd deploy --only hosting:prod
firebase.cmd deploy --only functions
firebase.cmd deploy
```

Use the narrowest target. For releases, use the GitHub Actions `Promote release` workflow so one artifact moves dev -> staging -> production. Protect the three GitHub Environments and require approval before staging and production. A build or local rule file does not prove deployed behavior. Record target, commit/version, timestamp, operator, and verification result after every approved deployment.

After every Hosting deployment, run the deployment smoke test. If it fails, stop promotion and use the affected site's Firebase Hosting release history or `firebase hosting:rollback` after recording the incident and obtaining the environment's approval.

## Android TWA

The sibling `android-tw` project wraps the production website. Website releases normally flow through Hosting; native rebuilds are needed for Android wrapper, signing, SDK, icon, permission, or deep-link changes. Follow that project's local documentation before building or uploading.
