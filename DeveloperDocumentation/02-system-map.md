# System map

## Current implementation update — October 5, 2026

Utility boundaries include `DOMPurify`, `pdf-lib`, `libphonenumber-js`, and `react-helmet-async`; finance writes also have a client duplicate-submit lock.

## Runtime flow

`src/main.tsx` -> `src/App.tsx` -> route/page -> feature components -> contexts/services -> Firebase SDK -> Firestore, Storage, Auth, Functions, Analytics, or Messaging.

Vite builds the frontend into `dist`. Firebase Hosting serves the SPA and rewrites unknown routes to `index.html`. The `/download` route is handled by the `downloadFile` HTTP Function.

## Frontend layout

- `src/pages`: route-level screens.
- `src/components`: reusable UI and trip workspace sections.
- `src/contexts`: authentication, cached shared data, theme, and app-wide state.
- `src/features`: feature-specific modules.
- `src/services`: side effects such as uploads and notifications.
- `src/firebase`: Firebase initialization and SDK helpers.
- `src/types`: shared TypeScript contracts.
- `src/utils`: pure calculations, formatting, and validation.
- `src/config`: release, version, and optional integration configuration.

Routes are defined in `src/App.tsx`. Authenticated routes use `ProtectedRoute`. Trip-specific features are mounted below `/trip/:tripId`.

## Backend layout

`functions/index.js` contains callable, HTTP, Firestore-triggered, and scheduled Functions. Keep authorization and input validation at the Function boundary. Firestore and Storage rules remain the final data-access boundary.

## PWA flow

`vite-plugin-pwa` generates the service worker from the frontend build. `src/firebase-messaging-sw.ts` is the messaging/background worker integration. Version metadata is generated during `predeploy`; do not manually edit generated version artifacts unless the release process requires it.

## Identity modes

Normal mode uses the signed-in Firebase user. Admin preview can use `?viewAs=<email>` for read-only user-perspective inspection. Never use preview identity for privileged writes.
