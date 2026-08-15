# Deployment Workflow

Use `PuraTripPWA` as the single working checkout.

## Commands

- Local dev: `npm run dev`
- Build check: `npm run build`
- Deploy to dev site: `npm run deploy:dev`
- Deploy to production site: `npm run deploy:prod`
- Deploy functions only: `npm run deploy:functions`

## Firebase Hosting Targets

- `dev` -> `puratripdev`
- `prod` -> `puratrip`

Do not copy source files between `PuraTripPWADev` and `PuraTripPWA` for normal changes.
