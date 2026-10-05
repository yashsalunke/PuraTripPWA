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

Do not copy source files between `PuraTripPWADev` and `PuraTripPWA` for normal changes.
