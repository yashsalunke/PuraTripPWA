# System map

## Runtime boundaries

`src/main.tsx` mounts `src/App.tsx`. Auth state feeds `PrivacyProvider`, which hydrates the owner's profile, checks eligibility and controls optional processing. Eligible pages use shared caches and trip-scoped listeners; public legal, support and Privacy choices routes remain accessible without completing the gate.

Trip eligibility requires adult confirmation, account/trip consent, the current notice version and no erasure lock. Both trusted endpoints and rules enforce the relevant checks. UI guards alone are not authorisation.

## Frontend layout

- `src/pages`: route screens; `src/components`: shared UI and trip sections.
- `src/contexts/PrivacyContext.tsx`: account-bound eligibility, consent and profile lifecycle.
- `src/contexts/DataCacheContext.tsx`: eligible shared data and listener lifecycle.
- `src/services`: uploads and other side effects; `src/features`: feature modules.
- `src/firebase`: service configuration; `src/types`: shared contracts.
- `src/utils/memberProfiles.ts`: scoped identity projections.
- `src/utils/privacyExport.ts`: authenticated export download.
- `src/config/privacy.ts`: consent version, operator and contact; `privacyNotice.ts`: published notice copy and editorial date.

Phone-auth sessions may lack an email claim. Trusted checks and rules can resolve the immutable linked profile email. Never substitute admin-preview identity for an authenticated write.

## Backend and storage

`functions/index.js` owns existing trip triggers, notifications, summaries, operational events, authentication helpers and the HTTP download proxy. It registers `functions/privacy.js` for scoped profiles, consent, rights, export and erasure. Pure policy helpers live in `functions/privacyPolicy.js`.

Firestore stores private `users/{uid}`, trip roots/subcollections, notifications, privacy requests, consent history and internal jobs/archives. Storage holds uploads, temporary owner-only exports and restricted retained files.

Deletion accepts a request, locks processing and enqueues `erasureJobs/{uid}`. A leased repeatable worker cleans active records/files, anonymises shared finances, transfers creation where possible and deletes Auth last. Scheduled retries and retention cleanup are separate runtime dependencies.

## PWA and integrations

Vite builds `dist`; Firebase Hosting serves the SPA and rewrites `/download` to an authenticated Function. The PWA worker and messaging worker support updates and notifications. Preserve Auth persistence when clearing application-owned caches.

`package.json.version` is the sole app-version input in `YYYY.MM.DD.N` form. Vite defines `__APP_VERSION__` for `src/config/appVersion.ts`, generates `dist/app-version.json`, and serves that URL during development. Keep the manifest out of precache with no-cache Hosting headers so existing clients can detect new releases. Builds do not bump the version; Hosting/full deployment scripts update the date/counter and lock metadata once. Release-dialog ids and privacy-notice consent versions are separate contracts.

DOMPurify constrains HTML, pdf-lib generates reports asynchronously, libphonenumber-js normalises phone input and Helmet handles route metadata. Client write guards limit repeat clicks but do not provide cross-device idempotency.

Analytics, push/email, marketing and advertising are separate default-off choices. Advertising also needs the external readiness flag. [Privacy operations](./PrivacyAndDPDP.md) defines provider checks, retention and release dependencies.
