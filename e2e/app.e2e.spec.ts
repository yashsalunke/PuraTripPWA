import { test, expect } from '@playwright/test';

const authState = process.env.E2E_AUTH_STATE;
const tripUrl = process.env.E2E_TRIP_URL;
const inviteUrl = process.env.E2E_INVITE_URL;
const nonMemberTripUrl = process.env.E2E_NON_MEMBER_TRIP_URL;

test.describe('public authentication surface', () => {
  test('login page exposes Google and phone authentication', async ({ page }) => {
    await page.goto('/login');
    await expect(page.getByRole('heading', { name: 'PuraTrip' })).toBeVisible();
    await expect(page.getByRole('button', { name: /continue with google/i })).toBeDisabled();
    await page.getByLabel('Date of birth').fill('1990-05-01');
    await expect(page.getByRole('button', { name: /continue with google/i })).toBeEnabled();
    await page.getByRole('button', { name: /log in with mobile number/i }).click();
    await expect(page.getByLabel(/linked mobile number/i)).toBeVisible();
  });
});

test.describe('authenticated product flows', () => {
  test.skip(!authState, 'Set E2E_AUTH_STATE to a Playwright storage-state file.');

  test('opens the authenticated trip workspace', async ({ page }) => {
    test.skip(!tripUrl, 'Set E2E_TRIP_URL to a seeded test trip URL.');
    await page.goto(tripUrl!);
    await expect(page.getByRole('main')).toBeVisible();
    await expect(page.getByText(/dashboard|plan|finances|files|updates|trip info/i).first()).toBeVisible();
  });

  test('adds a finance expense', async ({ page }) => {
    test.skip(!tripUrl, 'Set E2E_TRIP_URL to a seeded test trip URL.');
    await page.goto(`${tripUrl}?section=finances`);
    await page.getByRole('button', { name: /add an expense|add expense/i }).first().click();
    await page.getByLabel(/description/i).fill(`E2E expense ${Date.now()}`);
    await page.getByLabel(/amount/i).fill('100');
    await page.getByRole('button', { name: /save|add expense/i }).last().click();
    await expect(page.getByText(/expense added|e2e expense/i).first()).toBeVisible();
  });

  test('uploads media', async ({ page }) => {
    test.skip(!tripUrl, 'Set E2E_TRIP_URL to a seeded test trip URL.');
    await page.goto(`${tripUrl}?section=media`);
    const input = page.locator('input[type="file"]').first();
    await input.setInputFiles({ name: `e2e-${Date.now()}.txt`, mimeType: 'text/plain', buffer: Buffer.from('PuraTrip E2E') });
    await expect(page.getByText(/upload|media/i).first()).toBeVisible();
  });

  test('non-member cannot open a protected trip', async ({ page }) => {
    test.skip(!nonMemberTripUrl, 'Set E2E_NON_MEMBER_TRIP_URL with non-member auth state.');
    await page.goto(nonMemberTripUrl!);
    await expect(page.getByText(/access denied|not authorized|not a member|trip not found/i)).toBeVisible();
  });

  test('account deletion requires explicit confirmation', async ({ page }) => {
    test.skip(process.env.E2E_ALLOW_DESTRUCTIVE !== 'true', 'Set E2E_ALLOW_DESTRUCTIVE=true only for disposable accounts.');
    await page.goto('/profile?section=account-and-privacy');
    await page.getByRole('button', { name: /delete account/i }).click();
    await expect(page.getByText(/permanent|cannot be undone|confirm/i)).toBeVisible();
  });
});

test('invite route loads and requires authentication or membership action', async ({ page }) => {
  test.skip(!inviteUrl, 'Set E2E_INVITE_URL to a seeded invite URL.');
  await page.goto(inviteUrl!);
  await expect(page.getByText(/join|invite|sign in|trip/i).first()).toBeVisible();
});
