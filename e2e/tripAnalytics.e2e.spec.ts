import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  // Render production pages against the same synthetic, linked-phone session.
  await page.route('**/*', route => ['127.0.0.1', 'localhost'].includes(new URL(route.request().url()).hostname) ? route.continue() : route.abort());
  await page.route('**/finance-test/*', route => route.fulfill({
    contentType: 'text/html',
    body: `<div id="root"></div><script type="module">
      import React from '/node_modules/.vite/deps/react.js';
      import ReactDOM from '/node_modules/.vite/deps/react-dom_client.js';
      import Screen from '/src/pages/${route.request().url().split('/').at(-1)}.tsx';
      ReactDOM.createRoot(document.getElementById('root')).render(React.createElement(Screen));
    </script>`,
  }));
  const stub = (path: string, body: string) => page.route('**/' + path + '*', route => route.fulfill({ contentType: 'text/javascript', body }));
  for (const component of ['Header', 'TripHeader', 'ItineraryAiChat']) await stub('components/' + component + '.tsx', 'export default () => null;');
  await stub('contexts/PrivacyContext.tsx', 'export const usePrivacy = () => ({ user: {uid:"a"}, profile:{email:"A"} });');
  await stub('contexts/DataCacheContext.tsx', 'export const useDataCache = () => ({ready:true, trips:{}, getTripData:()=>null});');
  await stub('contexts/FeatureFlagContext.tsx', 'export const useFeatureFlags = () => ({isEnabled:()=>true});');
  await stub('services/UploadManager.ts', 'export const UploadManager = {};');
  await stub('utils/notificationManager.ts', 'export const createNotification = () => {};');
  await stub('utils/profile.ts', 'export const findUserByPhoneNumber = () => {}, looksLikePhoneNumber = () => false;');
  await stub('firebase_auth.js', 'export const onAuthStateChanged = (auth, fn) => {fn(auth.currentUser);return ()=>{};};');
  await page.route('**/react-router-dom.js*', route => route.fulfill({
    contentType: 'text/javascript', body: 'export const useParams = () => ({ tripId: "test" }), useNavigate = () => () => {}, useSearchParams = () => [new URLSearchParams(), () => {}];',
  }));
  await page.route('**/src/firebase/config.ts*', route => route.fulfill({
    contentType: 'text/javascript', body: 'export const db = {}, functions = {}, appCheck = null, auth = {currentUser:{uid:"a"}};',
  }));
  await page.route('**/src/utils/memberProfiles.ts*', route => route.fulfill({
    contentType: 'text/javascript', body: 'export const getMemberProfiles = async () => ({}), getTripSettlementProfiles = getMemberProfiles;',
  }));
  await page.route('**/firebase_firestore.js*', route => route.fulfill({
    contentType: 'text/javascript',
    body: `
      export const doc = (...args) => args.includes('finance') ? 'finance' : 'trip', collection = (...args) => args.at(-1), query = ref => ref, orderBy = () => {};
      export const where = () => {}, getDoc = async () => ({exists:()=>true,data:()=>({phoneLinked:true})});
      export const limit = () => {}, addDoc = () => {}, setDoc = () => {}, runTransaction = () => {}, serverTimestamp = () => {};
      export const updateDoc = () => {}, deleteDoc = () => {}, Timestamp = {}, arrayRemove = () => {}, arrayUnion = () => {};
      export const getDocs = () => {throw Error('Unexpected one-shot read')}, startAfter = () => {}, deleteField = () => {};
      const listeners = {};
      const trip = { id: 'test', metadata: {}, exists: () => true, data: () => ({ name: 'Goa', users: ['A','B'], createdBy:'B', isActive:true }) };
      let sync;
      export const onSnapshotsInSync = (_, callback) => {
        sync = callback;
        sync();
        return () => {};
      };
      export const onSnapshot = (ref, options, callback, fail) => {
        if (ref === 'finance') {
          listeners.finance = options;
          options({ exists: () => false });
          return () => { delete listeners.finance; };
        }
        if (typeof options === 'function') {
          options({ docs:[], forEach:()=>{} });
          return () => {};
        }
        if (!options.includeMetadataChanges) throw Error('Server confirmation is required');
        listeners[ref] = {callback, fail};
        if (ref === 'trip') callback(trip);
        else if (ref === 'trips') callback({metadata:{},forEach:fn=>fn(trip)});
        else emit(ref, ref === 'payments');
        return () => { delete listeners[ref]; };
      };
      const records = {
        dummyUsers: { guest: { username: 'Cora' }, old: { username: 'Merged guest', mergedInto: 'A' } },
        expenses: Object.fromEntries([1,2,3].map(id => [id, { amount: 100, payer: 'guest', splitWith: ['A','B','guest'] }])),
        payments: {},
      };
      // The server result. Amounts are deliberately not what the records add up to: screens must display, not calculate.
      function emitSummary(count) {
        const settlements = [{from:'B',to:'guest',amount:700},{from:'A',to:'guest',amount:500-count}];
        listeners.finance?.({ exists: () => true, data: () => ({
          people: [{id:'A',balance:count-500,paid:0,share:500,lastActivityAt:0},{id:'B',balance:-700,paid:0,share:700,lastActivityAt:0},{id:'guest',balance:1200-count,paid:300,share:100,lastActivityAt:0}],
          settlements, categories:[{name:'Other',amount:300}], totalAmount:300, paymentTotal:count, expenseCount:3, paymentCount:count,
        }) });
      }
      window.syncSummary = emitSummary;
      function emit(ref, fromCache = false) {
        listeners[ref]?.callback({ metadata: {fromCache}, docs: Object.entries(records[ref]).map(([id, data]) => ({ id, data: () => data })) });
      }
      window.syncPayments = (count, cached = false, server = true) => {
        records.payments = Object.fromEntries(Array.from({length: count}, (_, i) => [i, { from: 'A', to: 'guest', amount: 1 }]));
        emit('payments', cached);
        sync?.();
        if (server) emitSummary(count);
      };
      window.failSync = () => listeners.payments.fail(new Error('test'));

    `,
  }));
});

for (const screen of ['Home', 'TripDetails']) {
  test(screen + ' uses all 51 payments and follows edits from another device', async ({ page }) => {
    await page.goto('/finance-test/' + screen);
    await expect(page.getByText(/Syncing (expenses|balances)/).first()).toBeVisible();
    for (const count of [51, 60, 0]) {
      await page.evaluate(n => (window as unknown as {syncPayments:(n:number)=>void}).syncPayments(n), count);
      const text = screen === 'Home' ? `Overall, you will pay \u20b9${500-count}` : `You owe \u20b9${500-count} to Cora`;
      await expect(page.getByText(text, {exact:true}).first()).toBeVisible();
    }
  });
}

test('a payment cannot be recorded from a suggestion the server has not recalculated yet', async ({ page }) => {
  await page.goto('/finance-test/TripDetails');
  await page.evaluate(() => (window as unknown as {syncPayments:(n:number)=>void}).syncPayments(51));
  // The button beside the suggested amount; the general Record payment action stays available.
  const record = page.getByText(/^You owe .* to Cora$/).locator('xpath=following-sibling::button');
  await expect(record).toBeEnabled();
  await page.evaluate(() => (window as unknown as {syncPayments:(n:number, cached:boolean, server:boolean)=>void}).syncPayments(52, false, false));
  await expect(page.getByText('Updating after the latest change…').first()).toBeVisible();
  await expect(record).toBeDisabled();
  await page.evaluate(() => (window as unknown as {syncSummary:(n:number)=>void}).syncSummary(52));
  await expect(record).toBeEnabled();
  await expect(page.getByText('You owe \u20b9448 to Cora', {exact:true}).first()).toBeVisible();
});

test('analytics shows the server totals, including active trip-only travellers', async ({ page }) => {
  await page.goto('/finance-test/TripAnalytics');
  await expect(page.getByText(/Syncing expenses and payments/)).toBeVisible();
  await expect(page.getByText('Everyone is settled.')).toHaveCount(0);
  const sync = (count: number, cached = false) => page.evaluate(([n, cache]) =>
    (window as unknown as { syncPayments: (n: number, cache: boolean) => void }).syncPayments(n, cache), [count, cached] as const);
  await sync(51);
  const shares = page.getByRole('heading', { name: 'Per-person Share' }).locator('..');
  await expect(shares.getByText('Cora')).toBeVisible();
  for (const share of ['₹500', '₹700', '₹100']) await expect(shares.getByText(share, { exact: true })).toHaveCount(1);
  await expect(page.getByText('Merged guest')).toHaveCount(0);
  const contributions = page.getByRole('heading', { name: 'Contribution Per Person' }).locator('..');
  await expect(contributions.getByText('Cora').locator('..')).toContainText('₹300');

  const suggestions = page.getByRole('heading', { name: 'Suggested Settlements' }).locator('..');
  await expect(suggestions).toContainText('A pays Cora: \u20b9449');
  await sync(50, true);
  await expect(suggestions).toHaveCount(0);
  await sync(52);
  await expect(suggestions).toContainText('A pays Cora: \u20b9448');
  await sync(0);
  await expect(suggestions).toContainText('A pays Cora: \u20b9500');
  await page.evaluate(() => (window as unknown as { failSync: () => void }).failSync());
  await expect(page.getByText(/Could not load the complete trip history/)).toBeVisible();
  await expect(suggestions).toHaveCount(0);
});
