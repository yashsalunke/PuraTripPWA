# Deployment Workflow

Use `PuraTripPWA` as the single working checkout.

## Current release notes

The October 5, 2026 implementation includes finance duplicate-submit protection, maintained utility libraries, and clearer Home balance wording. Run local checks before deployment, but verify Hosting, Functions, PWA updates, push, consent, and browser/device behavior separately.

## Commands

- Local dev: `npm run dev`
- Build check: `npm run build`
- Deploy to dev site: `npm run deploy:dev`
- Deploy to staging site: `npm run deploy:staging`
- Deploy to production site: `npm run deploy:prod`
- Deploy functions only: `npm run deploy:functions`

## Before Each User-Facing Deploy

- Update `src/config/releaseNotes.ts` with a new `CURRENT_RELEASE.id`.
- Update release sections for major changes, minor changes, and bug fixes.
- Update `RELEASE_NOTES.md`.
- Run `npm.cmd run build`.

## Firebase Hosting Targets

- `dev` -> `puratripdev`
- `staging` -> `puratripstaging`
- `prod` -> `puratrip`

## Promotion

The GitHub Actions `Promote release` workflow builds one artifact and promotes that same artifact through development, staging, and production. Select the highest environment required from the manual workflow input. Configure protected GitHub Environments named `development`, `staging`, and `production`; require approval on staging and production. Each environment needs `FIREBASE_PROJECT_ID` and the `FIREBASE_TOKEN` secret. Create the `puratripstaging` Hosting site before using the staging target.

## Deployment smoke tests

The promotion workflow runs `npm.cmd run smoke:deployment` after each Hosting deployment. It checks the app shell, login route, `robots.txt`, sitemap, version manifest, response success, title, CSP, and `X-Content-Type-Options`.

Set these variables on the matching GitHub Environments:

- `DEV_BASE_URL`
- `STAGING_BASE_URL`
- `PROD_BASE_URL`

Run locally against a deployed target:

```powershell
$env:SMOKE_BASE_URL='https://puratripstaging.web.app'
npm.cmd run smoke:deployment
```

## Rollback

1. Stop promotion and record the failing environment, commit, version, smoke-test output, and incident owner.
2. Roll back only the affected Hosting site using the Firebase Console release history or:

```powershell
firebase.cmd hosting:rollback --project pura-trip-firebase --site puratripstaging
```

Replace the site with `puratripdev` or `puratrip` as appropriate. Production rollback requires the protected production approval path.
3. Re-run the smoke test against the rolled-back URL.
4. Verify login, one protected route, Firebase Functions dependency if relevant, and the PWA version manifest.
5. Create a follow-up fix and promote it through dev, staging, and production again. Do not overwrite release history or delete the incident record.

Do not copy source files between `PuraTripPWADev` and `PuraTripPWA` for normal changes.
