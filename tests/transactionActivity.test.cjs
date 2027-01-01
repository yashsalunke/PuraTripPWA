const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

// Run the production TypeScript utilities without a browser or live Firebase project.
const loadUtility = (filename, modules = {}) => {
  const absolutePath = path.join(__dirname, '..', 'src', 'utils', filename);
  const { outputText } = ts.transpileModule(fs.readFileSync(absolutePath, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    fileName: absolutePath,
  });
  const module = { exports: {} };
  const requireStub = (name) => {
    if (Object.hasOwn(modules, name)) return modules[name];
    throw new Error(`Unexpected runtime import: ${name}`);
  };
  new vm.Script(`(function (exports, require, module) {\n${outputText}\n})`, {
    filename: absolutePath,
  }).runInThisContext()(module.exports, requireStub, module);
  return module.exports;
};

const tripUtils = loadUtility('tripUtils.ts', { '../../functions/expenseMath.mjs': require('../functions/expenseMath.mjs') });
const { describeTransactionActivity } = loadUtility('transactionActivityDisplay.ts', { './tripUtils': tripUtils });
const clone = (value) => structuredClone(value);
const tripId = 'trip-1';
const transactionId = 'transaction-1';
const actor = 'editor@example.com';
const members = ['alice@example.com', 'bob@example.com'];
for (const kind of ['expenses', 'payments']) {
  test(`${kind}: retry after a lost acknowledgement does not duplicate a save`, async () => {
    const records = new Map();
    const trip = { users: members, isActive: true };
    let generated = 0;
    let loseResponse = true;
    const { createFinanceRecord } = loadUtility('financeCreate.ts', {
      'firebase/firestore': {
        collection: (_, name) => name,
        doc: (parent, id, tripId) => ({ id: tripId || id || String(++generated), parent }),
        Timestamp: { now: () => 123 },
        runTransaction: async (_, callback) => {
          const result = await callback({
            get: async ref => ({
              exists: () => records.has(ref.id),
              data: () => ref.id === tripId ? trip : records.get(ref.id),
            }),
            set: (ref, fields) => {
              assert.equal(ref.parent, kind);
              assert.equal(records.has(ref.id), false);
              records.set(ref.id, fields);
            },
          });
          if (loseResponse) {
            loseResponse = false;
            throw new Error('lost acknowledgement');
          }
          return result;
        },
      },
    });
    const request = { current: null };
    const save = (email = members[0]) => createFinanceRecord({}, tripId, kind, 'uid', email, request, { amount: 100 });
    await assert.rejects(save(), /lost acknowledgement/);
    assert.deepEqual(await save(), { id: '1', created: false });
    assert.equal(records.size, 1);
    assert.deepEqual(records.get('1'), { amount: 100, createdByUid: 'uid', timestamp: 123 });
    assert.deepEqual(await save(), { id: '2', created: true });
    await assert.rejects(save('former@example.com'), /no longer a member/);
    trip.isActive = false;
    await assert.rejects(save(), /no longer active/);
    assert.equal(records.size, 2);
  });
}
const names = {
  [actor]: 'Editor',
  [members[0]]: 'Alice',
  [members[1]]: 'Bob',
  'cara@example.com': 'Cara',
};
const getUserName = (email) => names[email] || email;
const expense = {
  description: 'Dinner',
  amount: 1200,
  paidBy: members[0],
  splitWith: [...members],
  category: 'Food',
  splitMode: 'equal',
  splitValues: {},
};
const payment = {
  fromUser: members[0],
  toUser: members[1],
  amount: 600,
  method: 'Cash',
};

test('changing contributions keeps the old breakdown in Timeline and clears it when returning to one payer', async () => {
  const payerAmounts = { [members[0]]: 800, [members[1]]: 400 };
  const firestore = createFirestore('expense', { ...expense, payerAmounts });
  await firestore.change({ ...expense, payerAmounts: {} });

  assert.deepEqual(firestore.current().payerAmounts, {});
  const [activity] = firestore.history();
  assert.deepEqual(activity.before.payerAmounts, payerAmounts);
  assert.deepEqual(describeTransactionActivity(activity, getUserName).changes, [
    'Paid by: Alice (₹800), Bob (₹400) → Alice (₹1,200)',
  ]);
});

const assertNoUndefined = (value) => {
  assert.notEqual(value, undefined, 'Firestore payload must not contain undefined');
  if (value && typeof value === 'object') {
    for (const nested of Object.values(value)) assertNoUndefined(nested);
  }
};

const createFirestore = (transactionType, initialData, options = {}) => {
  const transactionPath = `trips/${tripId}/${transactionType}s/${transactionId}`;
  const historyPrefix = `trips/${tripId}/transactionActivity/`;
  let documents = new Map(initialData === null ? [] : [[transactionPath, clone(initialData)]]);
  let allocatedIds = 0;
  let committedBatches = 0;
  const attempts = [];
  const db = {};
  const firestore = {
    collection: (_db, ...segments) => ({ path: segments.join('/') }),
    doc: (parent, ...segments) => segments.length
      ? { path: segments.join('/') }
      : { path: `${parent.path}/event-${++allocatedIds}` },
    serverTimestamp: () => ({ __serverTimestamp: true }),
    runTransaction: async (_db, callback) => {
      for (let attempt = 0; ; attempt += 1) {
        const staged = [];
        attempts.push(staged);
        const stage = (operation, ref, data) => {
          if (operation !== 'delete') assertNoUndefined(data);
          staged.push({ operation, path: ref.path, data: clone(data) });
        };
        await callback({
          get: async (ref) => {
            const data = clone(documents.get(ref.path));
            return { exists: () => data !== undefined, data: () => clone(data) };
          },
          update: (ref, data) => stage('update', ref, data),
          delete: (ref) => stage('delete', ref),
          set: (ref, data) => stage('set', ref, data),
        });

        // A contention retry discards all first-attempt writes and rereads server data.
        if (attempt === 0 && options.retryWith) {
          documents.set(transactionPath, clone(options.retryWith));
          continue;
        }
        if (options.denyCommit) throw new Error('permission-denied');

        // Stage the entire commit in a copy, so failed commits never partially apply.
        const nextDocuments = new Map(documents);
        for (const write of staged) {
          if (write.operation === 'delete') nextDocuments.delete(write.path);
          else if (write.operation === 'update') {
            if (!nextDocuments.has(write.path)) throw new Error('not-found');
            nextDocuments.set(write.path, { ...nextDocuments.get(write.path), ...clone(write.data) });
          } else nextDocuments.set(write.path, clone(write.data));
        }
        documents = nextDocuments;
        committedBatches += 1;
        return;
      }
    },
  };
  const { changeTransactionWithActivity } = loadUtility('transactionActivity.ts', {
    '../../functions/expenseMath.mjs': require('../functions/expenseMath.mjs'),
    'firebase/firestore': firestore,
  });
  return {
    change: (after, actingUser = actor) => changeTransactionWithActivity(db, tripId, {
      transactionType, transactionId, actor: actingUser, actorUid: actingUser === actor ? 'uid-actor' : 'uid-other', after,
    }, members),
    current: () => clone(documents.get(transactionPath)),
    history: () => [...documents.entries()]
      .filter(([documentPath]) => documentPath.startsWith(historyPrefix))
      .map(([documentPath, data]) => ({ id: documentPath.slice(historyPrefix.length), ...clone(data) })),
    attempts,
    allocatedIds: () => allocatedIds,
    committedBatches: () => committedBatches,
  };
};

for (const [transactionType, original] of [['expense', expense], ['payment', payment]]) {
  test(`${transactionType} edit atomically preserves before/after and the actual editor`, async () => {
    const stored = { ...clone(original), createdBy: 'creator@example.com', unrelated: 'preserved' };
    const firestore = createFirestore(transactionType, stored);
    const after = { ...clone(original), amount: original.amount + 100 };
    await firestore.change(after);

    assert.deepEqual(firestore.current(), { ...stored, ...after, updatedByUid: 'uid-actor', updatedAt: { __serverTimestamp: true } });
    assert.equal(firestore.committedBatches(), 1);
    assert.deepEqual(firestore.attempts[0].map((write) => write.operation), ['update', 'set']);
    assert.deepEqual(firestore.history(), [{
      id: 'event-1', transactionId, transactionType, action: 'updated', actor,
      before: original, after, actorUid: 'uid-actor', timestamp: { __serverTimestamp: true },
    }]);
    const rendered = describeTransactionActivity(firestore.history()[0], getUserName);
    assert.equal(rendered.title, `Editor edited ${transactionType}`);
    assert.deepEqual(rendered.changes, [transactionType === 'expense'
      ? 'Amount: ₹1,200 → ₹1,300'
      : 'Amount: ₹600 → ₹700']);

    // Caller-side object mutation cannot change an already committed history entry.
    after.amount = 1;
    assert.equal(firestore.history()[0].after.amount, original.amount + 100);
  });

  test(`${transactionType} deletion retains details after the source document is removed`, async () => {
    const firestore = createFirestore(transactionType, original);
    await firestore.change(null);

    assert.equal(firestore.current(), undefined);
    assert.equal(firestore.committedBatches(), 1);
    assert.deepEqual(firestore.attempts[0].map((write) => write.operation), ['delete', 'set']);
    assert.deepEqual(firestore.history(), [{
      id: 'event-1', transactionId, transactionType, action: 'deleted', actor,
      before: original, after: null, actorUid: 'uid-actor', timestamp: { __serverTimestamp: true },
    }]);
    const rendered = describeTransactionActivity(firestore.history()[0], getUserName);
    assert.equal(rendered.title, `Editor deleted ${transactionType}`);
    assert.equal(rendered.subtitle, transactionType === 'expense'
      ? 'Dinner · ₹1,200 · Paid by Alice'
      : '₹600 · Alice paid Bob · Cash');
    assert.deepEqual(rendered.changes, []);
  });

  test(`${transactionType} history reads the latest persisted state, not stale UI data`, async () => {
    const staleUi = clone(original);
    const latestServer = { ...clone(original), amount: original.amount + 400 };
    const firestore = createFirestore(transactionType, latestServer);
    const after = { ...staleUi, amount: original.amount + 100 };
    await firestore.change(after);

    assert.deepEqual(firestore.history()[0].before, latestServer);
    assert.notDeepEqual(firestore.history()[0].before, staleUi);
    assert.deepEqual(firestore.history()[0].after, after);
  });

  test(`${transactionType} retry reuses one event ID and retains the retried server snapshot`, async () => {
    const concurrentEdit = { ...clone(original), amount: original.amount + 200 };
    const firestore = createFirestore(transactionType, original, { retryWith: concurrentEdit });
    const after = { ...clone(original), amount: original.amount + 300 };
    await firestore.change(after);

    assert.equal(firestore.attempts.length, 2);
    assert.equal(firestore.allocatedIds(), 1);
    assert.equal(firestore.committedBatches(), 1);
    assert.equal(firestore.history().length, 1);
    assert.equal(firestore.attempts[0][1].path, firestore.attempts[1][1].path);
    assert.deepEqual(firestore.history()[0].before, concurrentEdit);
    assert.deepEqual(firestore.history()[0].after, after);
    assert.deepEqual(firestore.current(), { ...after, updatedByUid: 'uid-actor', updatedAt: { __serverTimestamp: true } });
  });

  for (const action of ['edit', 'delete']) {
    const after = action === 'edit' ? { ...clone(original), amount: 900 } : null;

    test(`${transactionType} ${action} of a missing document writes neither transaction nor history`, async () => {
      const firestore = createFirestore(transactionType, null);
      await assert.rejects(firestore.change(after), /already been deleted/);

      assert.equal(firestore.current(), undefined);
      assert.deepEqual(firestore.history(), []);
      assert.equal(firestore.committedBatches(), 0);
      assert.deepEqual(firestore.attempts, [[]]);
    });

    test(`${transactionType} ${action} denied at commit leaves both collections unchanged`, async () => {
      const firestore = createFirestore(transactionType, original, { denyCommit: true });
      await assert.rejects(firestore.change(after), /permission-denied/);

      assert.deepEqual(firestore.current(), original);
      assert.deepEqual(firestore.history(), []);
      assert.equal(firestore.committedBatches(), 0);
      assert.equal(firestore.attempts[0].length, 2);
    });
  }
}

test('unchanged expense amount still shows description, payer, category and split edits', async () => {
  const firestore = createFirestore('expense', expense);
  const after = {
    ...clone(expense), description: 'Lunch', paidBy: members[1], category: 'Other',
    splitWith: ['cara@example.com', members[1]],
  };
  await firestore.change(after);
  const rendered = describeTransactionActivity(firestore.history()[0], getUserName);

  assert.equal(rendered.subtitle, 'Lunch · ₹1,200 · Paid by Bob');
  assert.deepEqual(rendered.changes, [
    'Description: Dinner → Lunch',
    'Paid by: Alice → Bob',
    'Category: Food → Other',
    'Split with: Alice, Bob → Bob, Cara',
  ]);
});

test('unchanged payment amount still shows payer, recipient and method edits', async () => {
  const firestore = createFirestore('payment', payment);
  const after = { ...payment, fromUser: members[1], toUser: 'cara@example.com', method: 'UPI' };
  await firestore.change(after);
  const rendered = describeTransactionActivity(firestore.history()[0], getUserName);

  assert.equal(rendered.subtitle, '₹600 · Bob paid Cara · UPI');
  assert.deepEqual(rendered.changes, [
    'From: Alice → Bob', 'To: Bob → Cara', 'Method: Cash → UPI',
  ]);
});

test('reordering the same split members does not display a membership change', async () => {
  const firestore = createFirestore('expense', expense);
  await firestore.change({ ...clone(expense), splitWith: [...members].reverse() });
  assert.deepEqual(describeTransactionActivity(firestore.history()[0], getUserName).changes, []);
});

for (const action of ['edit', 'delete']) {
  test(`legacy expense ${action} fills absent optional fields without undefined`, async () => {
    const firestore = createFirestore('expense', { amount: 250, paidBy: members[0] });
    const after = action === 'edit' ? { ...clone(expense), amount: 250 } : null;
    await firestore.change(after);
    const activity = firestore.history()[0];

    assert.deepEqual(activity.before, {
      description: '', amount: 250, paidBy: members[0], splitWith: members, category: 'Other',
      splitMode: 'equal', splitValues: {},
    });
    assertNoUndefined(activity);
    assert.doesNotThrow(() => describeTransactionActivity(activity, getUserName));
  });

  test(`legacy payment ${action} fills missing method without undefined`, async () => {
    const { method: _method, ...legacyPayment } = payment;
    const firestore = createFirestore('payment', legacyPayment);
    const after = action === 'edit' ? { ...payment, method: 'UPI' } : null;
    await firestore.change(after);
    const activity = firestore.history()[0];

    assert.deepEqual(activity.before, { ...legacyPayment, method: '' });
    assertNoUndefined(activity);
    const rendered = describeTransactionActivity(activity, getUserName);
    if (action === 'edit') assert.deepEqual(rendered.changes, ['Method: Not specified → UPI']);
    else assert.equal(rendered.subtitle, '₹600 · Alice paid Bob');
  });
}

test('a legacy empty expense split resolves to the trip members in the retained snapshot', async () => {
  const firestore = createFirestore('expense', { ...expense, splitWith: [] });
  await firestore.change(null);
  assert.deepEqual(firestore.history()[0].before.splitWith, members);
});

test('missing actor rejects before allocating or writing transaction history', async () => {
  const firestore = createFirestore('expense', expense);
  await assert.rejects(firestore.change(null, ''), /Sign in again/);
  assert.equal(firestore.allocatedIds(), 0);
  assert.deepEqual(firestore.attempts, []);
  assert.deepEqual(firestore.current(), expense);
  assert.deepEqual(firestore.history(), []);
});

test('legacy Android finance fields survive in the audit history after a deletion', async () => {
  const [from, to] = members;
  const payment = createFirestore('payment', { from, to, amount: 40 });
  await payment.change(null);
  assert.deepEqual(payment.history()[0].before, { fromUser: from, toUser: to, amount: 40, method: '' });
  const expense = createFirestore('expense', { payer: to, amount: 40 });
  await expense.change(null);
  assert.equal(expense.history()[0].before.paidBy, to);
});

test('payment and share details survive audit snapshots even when totals stay unchanged', async () => {
  const [a, b] = members;
  const firestore = createFirestore('expense', { ...expense, payerPayments: { [a]: [400, 800] },
    splitMode: 'amount', splitShares: { [a]: 2, [b]: 1 }, splitValues: { [a]: 800, [b]: 400 } });
  await firestore.change({ ...expense, payerPayments: {}, splitShares: {} });
  const record = firestore.history()[0];
  assert.deepEqual(record.before.payerPayments[a], [400, 800]);
  assert.equal(record.before.splitShares[b], 1);
  const lines = describeTransactionActivity(record, getUserName).changes.join(' ');
  assert.match(lines, /400 \+ ₹800/);
  assert.match(lines, /2 shares/);
});
