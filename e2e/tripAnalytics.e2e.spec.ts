import { expect, test } from '@playwright/test';

test('analytics includes active trip-only travellers and carries fractions across bills', async ({ page }) => {
  // Render the real analytics page with a synthetic route and Firestore records.
  await page.route('**/analytics-test', route => route.fulfill({
    contentType: 'text/html',
    body: `<div id="root"></div><script type="module">
      import React from '/node_modules/.vite/deps/react.js';
      import ReactDOM from '/node_modules/.vite/deps/react-dom_client.js';
      import TripAnalytics from '/src/pages/TripAnalytics.tsx';
      ReactDOM.createRoot(document.getElementById('root')).render(React.createElement(TripAnalytics));
    </script>`,
  }));
  await page.route('**/react-router-dom.js*', route => route.fulfill({
    contentType: 'text/javascript', body: 'export const useParams = () => ({ tripId: "test" }), useNavigate = () => () => {};',
  }));
  await page.route('**/src/firebase/config.ts*', route => route.fulfill({
    contentType: 'text/javascript', body: 'export const db = {};',
  }));
  await page.route('**/src/utils/memberProfiles.ts*', route => route.fulfill({
    contentType: 'text/javascript', body: 'export const getMemberProfiles = async () => ({});',
  }));
  await page.route('**/firebase_firestore.js*', route => route.fulfill({
    contentType: 'text/javascript',
    body: `
      export const doc = () => ({}), collection = (...args) => args.at(-1), query = ref => ref, orderBy = () => {};
      export const getDoc = async () => ({ id: 'test', exists: () => true, data: () => ({ name: 'Goa', users: ['A','B'] }) });
      const records = {
        dummyUsers: { guest: { username: 'Cora' }, old: { username: 'Merged guest', mergedInto: 'A' } },
        expenses: Object.fromEntries([1,2,3].map(id => [id, { amount: 100, paidBy: 'guest', splitWith: ['A','B','guest'] }])),
        payments: {},
      };
      export const getDocs = async ref => ({ docs: Object.entries(records[ref]).map(([id, data]) => ({ id, data: () => data })) });
    `,
  }));
  await page.goto('/analytics-test');
  const shares = page.getByRole('heading', { name: 'Per-person Share' }).locator('..');
  await expect(shares.getByText('Cora')).toBeVisible();
  await expect(shares.getByText('₹100', { exact: true })).toHaveCount(3);
  await expect(page.getByText('Merged guest')).toHaveCount(0);
  const contributions = page.getByRole('heading', { name: 'Contribution Per Person' }).locator('..');
  await expect(contributions.getByText('Cora').locator('..')).toContainText('₹300');
});
