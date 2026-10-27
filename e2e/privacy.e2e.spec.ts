import { test, expect } from '@playwright/test';

test.beforeEach(async ({ context }) => {
  // These checks use synthetic UI state and never access a production service.
  await context.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (!['127.0.0.1', 'localhost'].includes(url.hostname)) return route.abort();
    await route.continue();
  });
});

test('public privacy notice identifies the operator and adult-only policy', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', (request) => requests.push(request.url()));
  await page.goto('/privacy-policy');
  await expect(page.getByRole('heading', { name: 'Privacy Policy', exact: true })).toBeVisible();
  await expect(page.getByText(/YS Digi Solutions operates PuraTrip/)).toBeVisible();
  await expect(page.getByText(/PuraTrip is restricted to users aged 18 and over/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Privacy choices', exact: true })).toBeVisible();
  expect(requests.filter((url) => /google-analytics|googletagmanager|googlesyndication|logAnalyticsEvent/.test(url))).toEqual([]);
});

test('signed-out privacy controls are accessible with optional processing off', async ({ page }) => {
  await page.goto('/privacy-choices');
  await expect(page.getByRole('heading', { name: 'Your privacy choices' })).toBeVisible();
  await expect(page.getByText(/Analytics, advertising and notifications stay off for signed-out visitors/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sign in to manage your data' })).toBeVisible();
});

test('login requires the adult declaration before starting authentication', async ({ page }) => {
  const authCalls: string[] = [];
  page.on('request', (request) => { if (/identitytoolkit|checkPhoneLoginEligibility/.test(request.url())) authCalls.push(request.url()); });
  await page.goto('/login');
  await page.getByRole('button', { name: 'Sign in with Google' }).click();
  await expect(page.getByText('You must be 18 or older to use PuraTrip.', { exact: true })).toBeVisible();
  expect(authCalls).toEqual([]);
});

test('existing unconfirmed users cannot open a trip and a minor birth date is rejected locally', async ({ page }) => {
  await page.route('**/src/contexts/PrivacyContext.tsx*', async (route) => {
    await route.fulfill({ contentType: 'text/javascript', body: `
      import React from '/node_modules/.vite/deps/react.js';
      export const PrivacyProvider = ({children}) => React.createElement(React.Fragment, null, children);
      export const usePrivacy = () => ({ user: {uid:'synthetic-existing'}, profile:{email:'synthetic@example.com'}, ready:true, allowed:false, error:'', preferences:{analytics:false,notifications:false,marketing:false,advertising:false} });
    ` });
  });
  await page.goto('/trip/synthetic-trip');
  await expect(page.getByRole('heading', { name: 'Before you continue' })).toBeVisible();
  await page.getByLabel('Date of birth').fill('2015-01-01');
  await page.getByRole('checkbox', { name: /I consent to the account/ }).check();
  await page.getByRole('button', { name: 'Confirm age and continue' }).click();
  await expect(page.getByText('PuraTrip is only available to people aged 18 or older.', { exact: true })).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'Allow optional product analytics' })).not.toBeChecked();
  await expect(page.getByRole('checkbox', { name: 'Allow trip push and email notifications' })).not.toBeChecked();
});
