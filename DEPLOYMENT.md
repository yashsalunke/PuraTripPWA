# Deployment workflow

Use this checkout and the configured `pura-trip-firebase` project. Deploy only when requested or already authorised. Releases are operator-run; a local build, prepared release note or generated Hosting cache is not proof of a live release.

## Targets and shared backend

- `dev` → `puratripdev`; URL `https://puratripdev.web.app`.
- `prod` → `puratrip`; URL `https://puratrip.web.app`.

These are two Hosting sites in **one backend project**, not isolated development/production databases. A Functions or rules deploy affects both sites and existing clients. Use the demo emulator project for privacy tests with fictional data.

## Validate without changing release versions

```powershell
npm.cmd run typecheck
npm.cmd test
npx.cmd vite build
git diff --check
```

Run changed-source lint, backend syntax checks and privacy emulators when relevant; see [testing](./DeveloperDocumentation/08-testing-and-release-checklist.md). `npm.cmd run build` also validates/builds without bumping versions.

## App version

Maintain the app version only in `package.json.version` using `YYYY.MM.DD.N`, such as `2026.10.27.2`. Vite supplies that value to the UI and generates `dist/app-version.json`; the existing update-check URL, no-cache headers and Workbox exclusion remain in place. Do not restore a manually maintained public manifest.

Hosting/full npm deployment commands run `scripts/bump-version.mjs` once before building; aliases do not double-bump. It increments `N` on the same India-calendar day and resets to `1` on a new day, then synchronises package/lock metadata without a Git commit/tag. Use `npm.cmd run version:bump` for a direct release. The four-part app format is not accepted by `npm version patch`. Functions-only deployment leaves the app version unchanged.

## Prepare a release

1. Review the intended diff, owner authorisation, target sites and rollback compatibility.
2. Update the user-facing release payload/id and release notes when preparing an actual product release.
3. Confirm operator/contact, public notice and matching consent versions in frontend, Functions and both rules. Editorial document dates are separate.
4. Recheck required GCP APIs, Scheduler, bucket permissions, admin claims, SMTP/messaging, monitoring and provider settings. An earlier Compute Engine API blocker is not evidence of its present state.
5. Keep advertising readiness false until the actual consent/CMP setup is verified; separately review GA enhanced measurement.
6. For a direct Firebase release, run `npm.cmd run version:bump`, then `npm.cmd run build` once and inspect `dist/app-version.json` against `package.json.version`. The npm Hosting/full deployment scripts already perform that bump/build sequence; do not bump again for the same release artifact.

## Coordinated privacy rollout

**Do not deploy only the restricted user-profile rules.** Legacy frontends query profiles directly; the new frontend uses trusted projections. Deploy matching Functions, frontend and both rules in a controlled release, ensuring both Hosting sites are compatible or the older site is taken out of use.

Example approved coordinated release command, after the version bump and release build:

```powershell
firebase.cmd deploy --project pura-trip-firebase --only "functions,firestore:rules,storage,hosting:dev,hosting:prod"
```

Firebase deployments are not atomic. Arrange the rollout/order and client-refresh window before starting, watch errors, and stop if a stage fails. Persisted old clients and Android wrappers must be included in compatibility planning.

For later independent frontend changes, use `npm.cmd run deploy:dev` or `npm.cmd run deploy:prod` as authorised; each builds and bumps versions. `npm.cmd run deploy:functions` deploys Functions only and does not migrate frontend/rules.

## Live checks

Set the actual target for the smoke script:

```powershell
$env:SMOKE_BASE_URL='https://puratrip.web.app'
npm.cmd run smoke:deployment
```

The script checks public availability, headers and version assets. Also verify Google/linked-phone login, partial profile creation, existing-user adult/notice checks, shared-member names, opt-in phone discovery, Admin, invites, expenses, settlements, files and chat.

Use two disposable accounts/devices to verify notification opt-in/withdrawal and installed-PWA refresh. Check denied non-member/profile/file access. Use a disposable account for export ownership/expiry and full queued erasure, including retries, preserved finance amounts, archives and final Auth removal.

## Rollback and evidence

Record source revision, versions, target sites, timestamp, operator, commands, local/live results and open work.

Use the affected site's Firebase Console Hosting release history for a frontend rollback. Restore a mutually compatible frontend/Functions/rules set; rolling Hosting back alone to a legacy profile-query client can break access under the restricted rules. Do not reintroduce broad profile access as a shortcut.

Re-run smoke and runtime checks after recovery. Keep deployment/incident evidence outside public user help. See [privacy operations](./DeveloperDocumentation/PrivacyAndDPDP.md) for human requests, retention, providers and incident response.
