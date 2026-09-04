# Codex Context

## Current Task
- Repair Firebase Cloud Messaging in `C:\Users\yash3\OneDrive\Documents\PuraTripPWA`.

## FCM Repair (2026-09-04)
- Replaced the unused notification placeholder with signed-in token registration, a user-initiated permission prompt, Firestore token persistence, and foreground toasts.
- Switched Vite PWA to one inject-manifest worker (`src/firebase-messaging-sw.ts`) so Workbox and FCM background handling share the root scope.
- Functions use `sendEachForMulticast`, log delivery failures, and remove invalid FCM tokens.
- No deployment performed; build and live push delivery still need verification after a deployment.
- 2026-09-04: Moved Firebase browser configuration, FCM VAPID key, and Cloud Functions base URL from frontend source into local `.env`; `.env.example` now documents every required key. Keep `.firebaserc` static for CLI project/Hosting target selection.
- 2026-09-04: `npm run deploy` completed production Hosting and Cloud Functions successfully. Hosting serves the FCM worker; live push delivery still needs a browser/device test with two accounts.
- 2026-09-04: Fixed duplicate background pushes by making FCM payloads data-only; only the service worker calls `showNotification`. Local validation is pending; do not deploy without fresh explicit approval.
- 2026-09-04: Production Hosting and Cloud Functions for the duplicate-push fix completed successfully. Verify one transaction produces one push.
- 2026-09-04: Replaced the Android notification badge with `public/notification-badge.png`, a 96x96 transparent monochrome paper-plane matching the PuraTrip mark. SVG was removed because Android/Chrome status-bar rendering was incorrect.
- 2026-09-04: Deployed the PNG notification badge to production Hosting; live badge and worker requests returned 200 and the worker references the PNG.
- 2026-09-04: Updated all expense/payment notification amounts to `₹`, whole rupees, and Indian digit grouping across `TripDetails.tsx` and push Functions. Build, Function syntax, and diff validation passed; not deployed.

## Notes
- Target repo started clean.
- Dev repo has uncommitted code changes, plus generated/cache changes.
- Do not copy `.env` secrets.
- When copying changes between PWA and PWADev, do not overwrite or change each repo's `firebase.json` hosting `site` values.
- Copied selected recent changes: `.env.example`, `firebase.json`, `functions/index.js`, `functions/package.json`, `functions/package-lock.json`, `src/components/AddExpenseDialog.tsx`, `src/components/AddPaymentDialog.tsx`, `src/components/MediaTab.tsx`, `src/components/LocationsTab.tsx`, `src/pages/Admin.tsx`, `src/pages/TripDetails.tsx`, `src/services/UploadManager.ts`.
- Skipped `.env`, `.firebase/hosting.ZGlzdA.cache`, `dist`, and other generated/local files.
- Build revealed missing imports from copied `TripDetails.tsx`; copied `src/components/PageBottomAd.tsx` and `src/config/ads.ts` from Dev.
- Verification: `npm.cmd run build` completed successfully in target repo.
- Current request: change media click behavior so media opens in an in-app popup/player instead of a new browser tab.
- Updated `src/components/MediaTab.tsx` in PWA with preview dialog state, image popup rendering, and native video player controls.
- Synced the same `MediaTab.tsx` change into `PuraTripPWADev`.
- Verification: `npm.cmd run build` passed in both PWA and PWADev.
- 2026-08-15: Copied recent document sharing and compact mobile trip-section UI changes from `PuraTripPWADev` into `PuraTripPWA`.
- 2026-08-15: Copied only `src/pages/TripDetails.tsx`, `src/services/UploadManager.ts`, and `src/components/DocumentsTab.tsx`; preserved target `firebase.json` site `puratrip`.
- 2026-08-15: Verified copied changes in `PuraTripPWA` with `npm.cmd run build`.
- 2026-08-15: Restructured `PuraTripPWA` for one-checkout deploys by adding Firebase Hosting targets: `dev -> puratripdev`, `prod -> puratrip`.
- 2026-08-15: Added npm scripts `deploy:dev`, `deploy:prod`, and `deploy:functions`; `deploy` now points to production.
- 2026-08-15: Added `DEPLOYMENT.md`; normal workflow no longer requires copying files from `PuraTripPWADev`.
- 2026-08-15: Verified restructure with `npm.cmd run build`.
- 2026-08-18: Fixed installed PWA metadata by using the Vite-generated `/manifest.webmanifest`, adding stable manifest `id`/`scope`/`launch_handler`, and adding `public/.well-known/web-app-origin-association`.
- 2026-08-18: `npm.cmd run build` passed and `firebase.cmd deploy --only hosting:dev` released the fix to `https://puratripdev.web.app`.
- 2026-08-18: `firebase.cmd deploy --only hosting:prod` released the fix to `https://puratrip.web.app`; live checks passed for prod manifest, HTML manifest link, and association file. `https://puratrip.app` DNS did not resolve from this machine.
- 2026-08-18: Added global PWA install/open prompt component. It uses `beforeinstallprompt` for install, hides in standalone mode, records accepted installs locally, and shows an Open app action/hint if the installed app is opened in a browser.
- 2026-08-18: Verified PWA install/open prompt with `npm.cmd run build`.
- 2026-08-18: Deployed PWA install/open prompt to dev Hosting at `https://puratripdev.web.app`.
- 2026-08-18: Deployed PWA install/open prompt to prod Hosting at `https://puratrip.web.app`.
- 2026-08-18: Updated Add Expense `Split with` selector to be an explicit one-column vertical scroll list with full-width participant rows.
- 2026-08-18: Verified Add Expense split selector layout with `npm.cmd run build`.
- 2026-08-18: Deployed Add Expense split selector layout change to dev Hosting at `https://puratripdev.web.app`.
- 2026-08-18: Deployed Add Expense split selector layout change to prod Hosting at `https://puratrip.web.app`.
- 2026-08-18: Fixed Add Expense split selector checkbox/text alignment by centering row content and giving checkboxes a fixed non-shrinking slot.
- 2026-08-18: Verified Add Expense split selector alignment with `npm.cmd run build`.
- 2026-08-18: Deployed Add Expense split selector alignment fix to dev Hosting at `https://puratripdev.web.app`.
- 2026-08-18: Deployed Add Expense split selector alignment fix to prod Hosting at `https://puratrip.web.app`.
- 2026-08-18: Investigated missing new-user Firestore entries. Root cause: Google sign-in only authenticated with Firebase Auth; `users/{uid}` was created later only by profile/consent-related writes.
- 2026-08-18: Added `ensureUserProfileDocument` and wired Login, ProtectedRoute, and Profile auth listeners to create/backfill `users/{uid}` without overwriting existing profile values. No deployment performed.
