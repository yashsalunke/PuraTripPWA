# Codex Context

## Current Task
- Copy recent code changes from `C:\Users\yash3\OneDrive\Documents\PuraTripPWADev` into `C:\Users\yash3\OneDrive\Documents\PuraTripPWA`.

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
