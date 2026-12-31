import { expect, test } from '@playwright/test';

const listing = 'https://play.google.com/store/apps/details?id=app.web.puratrip.twa';

test.beforeEach(async ({ context }) => {
  await context.route('**/*', route => ['127.0.0.1', 'localhost'].includes(new URL(route.request().url()).hostname)
    ? route.continue() : route.abort());
});

test.describe('Android browser', () => {
  test.use({ userAgent: 'Mozilla/5.0 (Linux; Android 14) Chrome/131.0 Mobile', viewport: { width: 360, height: 800 } });
  test('Google Play and browser installation are separate choices', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('link', { name: 'Get the Android app' })).toBeVisible();
    await page.evaluate(() => window.dispatchEvent(new Event('beforeinstallprompt', { cancelable: true })));
    const play = page.getByRole('link', { name: 'Google Play', exact: true });
    await expect(play).toHaveAttribute('href', listing);
    await expect(play).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole('button', { name: 'Install web app' })).toBeInViewport({ ratio: 1 });
    await page.getByRole('button', { name: 'Dismiss PWA prompt' }).click();
    await expect(play).toHaveCount(0);
  });
});

for (const width of [390, 1280]) {
  test(`Google Play download at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.emulateMedia({ colorScheme: width === 390 ? 'dark' : 'light' });
    await page.goto('/');
    await expect(page.getByRole('link', { name: 'Get the Android app' })).toHaveAttribute('href', listing);
    const section = page.getByRole('region', { name: 'Take your trip with you' });
    await expect(section.getByRole('link')).toHaveAttribute('href', listing);
    await expect.poll(() => section.getByAltText('Get it on Google Play').evaluate(img => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
    const code = section.locator('img[alt^="QR code"]');
    if (width === 390) await expect(code).toBeHidden();
    else await expect(code).toBeVisible();
    await expect(page.locator('footer a[href*="play.google.com"]')).toHaveAttribute('href', listing);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.goto('/support');
    await expect(page.getByRole('region', { name: 'Get PuraTrip for Android' }).getByRole('link')).toHaveAttribute('href', listing);
    await page.goto('/login');
    await expect(page.getByRole('link', { name: 'Get PuraTrip on Google Play' })).toHaveAttribute('href', listing);
  });
}
