# Testing and release checklist

## Local checks

```powershell
npm.cmd run typecheck
npm.cmd test
npx.cmd vite build
git diff --check
```

Lint changed source and run full lint when appropriate. Existing unrelated full-lint errors must be reported separately. Both the standard build script and direct Vite build leave package/lock versions unchanged. `package.json.version` keeps the previous `YYYY.MM.DD.N` scheme and drives the UI and generated `dist/app-version.json`; Hosting/full deploy commands run the date-aware bump once.

For changed backend code, run syntax checks on the affected Functions modules. For privacy/authorisation changes:

```powershell
npm.cmd run test:privacy-rules
```

This uses `firebase.privacy-test.json`, demo project `demo-puratrip-privacy`, and Auth/Firestore/Storage emulators on 9095/8185/9295. Use compatible Java, free ports and no real personal records. Passing tests is local evidence only.

## Browser privacy regression

```powershell
$env:E2E_BASE_URL='http://127.0.0.1:3000'
$env:E2E_START_SERVER='true'
npx.cmd playwright test e2e/privacy.e2e.spec.ts --workers=1
```

The suite blocks external traffic and uses explicit synthetic state for the existing-account gate. It verifies public rights access and default-off behavior; it does not perform live Google/OTP login or prove backend enforcement.

Other E2E scenarios can use a disposable account's `E2E_AUTH_STATE`, `E2E_TRIP_URL`, `E2E_INVITE_URL` and `E2E_NON_MEMBER_TRIP_URL`. Set `E2E_ALLOW_DESTRUCTIVE=true` only for an authorised disposable-account deletion scenario. Existing smoke selectors do not prove completion of queued erasure.

Run `tests/appVersion.test.cjs` for same-day increments and the India-midnight reset. Run `e2e/appVersion.e2e.spec.ts` against development and the built preview to verify footer/manifest/package agreement, no false update prompt and detection of a newer deployment. Verify that `/app-version.json` is excluded from the generated worker's precache and remains available to existing clients. Test the bump command in a disposable fixture, not by deploying or changing a real release version for validation.

## Coordinated release checks

- Confirm matching consent version across frontend, backend and both rules; editorial document dates are separate.
- Ship scoped Functions and matching frontend with both rules. Do not tighten profile rules against legacy directory queries.
- Verify new/returning Google and linked-phone accounts, partial profile hydration, phone tokens without email claims and existing-user reconsent.
- Verify shared-member names, creator/member/non-member permissions, limited invite preview, opt-in phone lookup and no cross-user profile/list access.
- Check payments/settlements, files/downloads, chat, dummy merges, offline recovery and account switching.
- Verify notifications default off, opt-in and withdrawal on two accounts/devices. Check analytics and marketing independently.
- Use a disposable account to verify export ownership/24-hour expiry, original-file scope and CORS fallback.
- Verify recent-auth deletion with an unsettled test balance; inspect job retries, anonymous finance, retained-file isolation and final Auth removal.
- Review 366-day retention scheduling, legal holds, legacy orphan uploads, provider backups, logs, contracts, GA/CMP and human rights-request handling.

## Runtime smoke and evidence

After an approved deployment set `SMOKE_BASE_URL` to the actual target and run `npm.cmd run smoke:deployment`. Then test actual Google/OTP, PWA refresh, uploaded files and push/email on the target devices.

Record the version, source revision, targets, migrations, checks, limits, rollback contract and operator. A prepared release note, local build, emulator result or Hosting smoke test alone does not prove operational compliance.
