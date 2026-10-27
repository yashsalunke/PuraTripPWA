# Infrastructure and environments

## Targets and configuration

- Firebase project: `pura-trip-firebase`.
- Hosting targets: `dev` → `puratripdev`; `prod` → `puratrip`.
- Frontend output: `dist`; Functions runtime: Node.js 22.
- Canonical host: `https://puratrip.web.app`.
- Auth domain: `pura-trip-firebase.firebaseapp.com`.

Both Hosting targets share the same Firebase backend. A dev Hosting deploy does not isolate Firestore, Auth, Storage, Functions or real users.

Read `.firebaserc`, `firebase.json`, both rules, `.env.example` and `functions/package.json`. Keep credentials out of source control. Preserve Firebase `/__/` routes when redirecting old hosts, and retain popup-only Google login.

## Privacy-sensitive integrations

Keep `VITE_ADSENSE_CONSENT_READY=false` until the real Google consent setup and applicable CMP requirements are verified. The flag is not a CMP. Review Google Analytics enhanced measurement and automatic collection on private routes.

Verify admin custom claims separately from the trusted callable allow-list. Verify Functions APIs, bucket IAM, Scheduler, logs, retention, provider regions/contracts and backup controls in the target project. An earlier Compute Engine API deployment blocker must be rechecked rather than assumed resolved.

## Release operations

Use the narrowest target consistent with the change. Privacy profile-access changes require coordinated Functions, frontend, Firestore and Storage rules; a Hosting-only or rules-only rollout can be incompatible.

See the full [deployment runbook](../DEPLOYMENT.md). `npm.cmd run build` validates without changing `package.json.version`; Vite generates `dist/app-version.json` from it. Hosting/full deployment scripts increment the `YYYY.MM.DD.N` date/counter once and synchronise lock metadata. Functions-only deployment does not bump it. Releases are operator-run; do not assume a protected CI approval workflow exists.

After Hosting deployment, run smoke checks against that specific URL. Record commit/version, target, operator, timestamp and runtime results. Rollback must preserve compatible server/client/rules contracts.

## Android TWA

The sibling `android-tw` wrapper has its own build/signing documentation. Website content normally flows through Hosting; wrapper, SDK, signing, icon, permission or deep-link changes may need a native release.
