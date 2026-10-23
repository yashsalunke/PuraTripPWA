# Deployment Workflow

Use `PuraTripPWA` as the single working checkout.

## Current release notes

The October 5, 2026 implementation includes finance duplicate-submit protection, maintained utility libraries, and clearer Home balance wording. Run local checks before deployment, but verify Hosting, Functions, PWA updates, push, consent, and browser/device behavior separately.

## Commands

- Local dev: `npm run dev`
- Build check: `npm run build`
- Deploy to dev site: `npm run deploy:dev`
- Deploy to production site: `npm run deploy:prod`
- Deploy functions only: `npm run deploy:functions`

## Before Each User-Facing Deploy

- Update `src/config/releaseNotes.ts` with a new `CURRENT_RELEASE.id`.
- Update release sections for major changes, minor changes, and bug fixes.
- Update `RELEASE_NOTES.md`.
- Run `npm.cmd run build`.

## Firebase Hosting Targets

- `dev` -> `puratripdev`
- `prod` -> `puratrip`

## Deployment smoke tests

Run `npm.cmd run smoke:deployment` after each Hosting deployment. It checks the app shell, login route, `robots.txt`, sitemap, version manifest, response success, title, CSP, and `X-Content-Type-Options`.

Run locally against a deployed target:

```powershell
npm.cmd run smoke:deployment
```

## Rollback

1. Stop promotion and record the failing environment, commit, version, smoke-test output, and incident owner.
2. Roll back only the affected Hosting site using the Firebase Console release history or:

```powershell
```

Replace the site with `puratripdev` or `puratrip` as appropriate. Production rollback requires the protected production approval path.
3. Re-run the smoke test against the rolled-back URL.
4. Verify login, one protected route, Firebase Functions dependency if relevant, and the PWA version manifest.
5. Create a follow-up fix and promote it through development and production again. Do not overwrite release history or delete the incident record.

Do not copy source files between `PuraTripPWADev` and `PuraTripPWA` for normal changes.
