import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string };

test.beforeEach(async ({ page, baseURL }) => {
  await page.route('**/*', async (route) => {
    if (new URL(route.request().url()).origin === new URL(baseURL!).origin) await route.continue();
    else await route.abort();
  });
});

test('the footer and update endpoint agree with package.json without a false update prompt', async ({ page }) => {
  await page.goto('/support');
  await expect(page.getByText(`Version ${version}`, { exact: true })).toBeVisible();
  const manifest = await page.request.get('/app-version.json?ts=version-test');
  expect(manifest.ok()).toBeTruthy();
  expect(await manifest.json()).toEqual({ version });
  await expect(page.getByText('A newer version of PuraTrip is available.', { exact: true })).toHaveCount(0);
});

test('an already-open client still detects a newer deployment through the existing URL', async ({ page }) => {
  await page.route('**/app-version.json*', async (route) => {
    await route.fulfill({ json: { version: 'next-release-for-test' } });
  });
  await page.goto('/support');
  await expect(page.getByText('A newer version of PuraTrip is available.', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Refresh', exact: true })).toBeVisible();
});
