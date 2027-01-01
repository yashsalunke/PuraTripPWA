const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const { createRequire } = require('node:module');

const absolutePath = path.join(__dirname, '..', 'src', 'utils', 'tripUtils.ts');
const { outputText } = ts.transpileModule(fs.readFileSync(absolutePath, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
});
const moduleUnderTest = { exports: {} };
new vm.Script(`(function (exports, require, module) {\n${outputText}\n})`)
  .runInThisContext()(moduleUnderTest.exports, createRequire(absolutePath), moduleUnderTest);
const { calculateBalances, calculateExpenseShares, calculateSettlementSuggestions, getExpensePayerSelection, resolveExpensePayers } = moduleUnderTest.exports;

test('settlement suggestions never contain a displayed zero-rupee payment', () => {
  const trip = { users: ['payer@example.com', 'a@example.com', 'b@example.com'] };
  const suggestions = calculateSettlementSuggestions([{
    id: 'expense-1',
    description: 'Tiny rounding case',
    amount: 1,
    paidBy: 'payer@example.com',
    splitWith: trip.users,
  }], [], trip);

  assert.ok(suggestions.every(({ amount }) => Number.isInteger(amount) && amount >= 1));
});

test('equal expense shares are whole rupees and add up to the expense total', () => {
  const trip = { users: ['a@example.com', 'b@example.com', 'c@example.com'] };
  const shares = calculateExpenseShares({
    id: 'expense-2', description: 'Hotel', amount: 100, paidBy: 'a@example.com', splitWith: trip.users,
  }, trip);

  assert.deepEqual(shares.map(({ amount }) => amount), [34, 33, 33]);
  assert.equal(shares.reduce((sum, share) => sum + share.amount, 0), 100);
});

test('percentage and custom expense shares display for every participant', () => {
  const trip = { users: ['a@example.com', 'b@example.com'] };
  const percentage = calculateExpenseShares({
    id: 'expense-3', description: 'Cab', amount: 101, paidBy: 'a@example.com', splitWith: trip.users,
    splitMode: 'percentage', splitValues: { 'a@example.com': 60, 'b@example.com': 40 },
  }, trip);
  const custom = calculateExpenseShares({
    id: 'expense-4', description: 'Food', amount: 101, paidBy: 'a@example.com', splitWith: trip.users,
    splitMode: 'amount', splitValues: { 'a@example.com': 61, 'b@example.com': 40 },
  }, trip);

  assert.deepEqual(percentage, [
    { email: 'a@example.com', amount: 61, percentage: 60 },
    { email: 'b@example.com', amount: 40, percentage: 40 },
  ]);
  assert.deepEqual(custom, [
    { email: 'a@example.com', amount: 61 },
    { email: 'b@example.com', amount: 40 },
  ]);
});

test('equal contributions keep the exact whole-rupee total and settle when they match the expense shares', () => {
  const payers = ['alice@example.com', 'bob@example.com'];
  const trip = { users: [...payers].reverse() };
  const contributions = resolveExpensePayers(101, { payers, mode: 'equal', amounts: {} });
  assert.deepEqual(contributions.map(({ amount }) => amount), [51, 50]);
  assert.deepEqual(resolveExpensePayers(1, { payers, mode: 'equal', amounts: {} }), []);
  const expense = {
    amount: 101, paidBy: payers[0], splitWith: payers,
    payerAmounts: Object.fromEntries(contributions.map(({ email, amount }) => [email, amount])),
  };
  assert.deepEqual(calculateSettlementSuggestions([expense], [], trip), []);
});

test('unequal contributions stay independent of who shares the cost', () => {
  const [alice, bob, cara] = ['alice@example.com', 'bob@example.com', 'cara@example.com'];
  const expense = {
    amount: 1200, paidBy: alice, payerAmounts: { [alice]: 900, [bob]: 300 },
    splitWith: [alice, cara], splitMode: 'amount', splitValues: { [alice]: 600, [cara]: 600 },
  };
  const trip = { users: [alice, bob, cara] };
  assert.deepEqual(calculateBalances([expense], [], trip), { [alice]: 300, [bob]: 300, [cara]: -600 });
  assert.deepEqual(calculateSettlementSuggestions([expense], [], trip), [
    { from: cara, to: alice, amount: 300 }, { from: cara, to: bob, amount: 300 },
  ]);
  const selection = getExpensePayerSelection(expense);
  assert.deepEqual(resolveExpensePayers(1200, selection), [{ email: alice, amount: 900 }, { email: bob, amount: 300 }]);
  assert.deepEqual(resolveExpensePayers(1300, selection), []);
  assert.deepEqual(resolveExpensePayers(1200, { ...selection, amounts: { [alice]: '1200', [bob]: '0' } }), []);
  assert.deepEqual(calculateBalances([{ ...expense, payerAmounts: {} }], [], trip), { [alice]: 600, [bob]: 0, [cara]: -600 });
});

const { resolveExpenseAllocation, getExpenseSplitSelection } = moduleUnderTest.exports;

test('multiple payments per person count once, survive edits and clear on mode changes', () => {
  const users = ['a', 'b', 'c'];
  const selection = { payers: ['a', 'b'], mode: 'amount', amounts: { a: '50', b: '25' }, extraPayments: { a: ['20', '5'] } };
  const expense = { amount: 100, ...resolveExpenseAllocation(100, selection, 'shares', users, { b: 1, c: 3 }) };
  assert.deepEqual(expense.payerAmounts, { a: 75, b: 25 });
  assert.deepEqual(expense.payerPayments, { a: [50, 20, 5] });
  assert.deepEqual(expense.splitWith, ['b', 'c']);
  assert.deepEqual(calculateBalances([expense], [], { users }), { a: 75, b: 0, c: -75 });
  assert.deepEqual(getExpensePayerSelection(expense).extraPayments, selection.extraPayments);
  const single = resolveExpenseAllocation(75, { ...selection, payers: ['a'] }, 'equal', users, {});
  assert.deepEqual(single.payerAmounts, {});
  assert.deepEqual(getExpensePayerSelection({ ...single, amount: 75 }).extraPayments, selection.extraPayments);
  const reset = resolveExpenseAllocation(75, { ...selection, mode: 'equal' }, 'equal', users, {});
  assert.deepEqual([reset.payerPayments, reset.payerShares, reset.splitShares, reset.splitValues], [{}, {}, {}, {}]);
});

test('payer and cost shares are independent, exact and stable after map reordering', () => {
  const users = ['a', 'b', 'c'];
  const selection = { mode: 'shares', payers: ['b', 'a'], shares: { a: '1', b: '1' }, amounts: {} };
  const expense = { amount: 101, ...resolveExpenseAllocation(101, selection, 'shares', users, { a: 0, b: 2, c: 1 }) };
  assert.deepEqual(expense.payerAmounts, { b: 50, a: 51 });
  assert.equal(expense.splitMode, 'amount');
  assert.deepEqual(expense.splitValues, { b: 67, c: 34 });
  assert.deepEqual(calculateBalances([expense], [], { users }), { a: 51, b: -17, c: -34 });
  const edit = getExpensePayerSelection({ ...expense, payerAmounts: { a: 51, b: 50 } });
  assert.equal(edit.mode, 'shares');
  const split = getExpenseSplitSelection(expense);
  assert.equal(split.mode, 'shares');
  const updated = resolveExpenseAllocation(150, edit, split.mode, users, split.values);
  assert.deepEqual(updated.splitValues, { b: 100, c: 50 });
  assert.deepEqual(updated.payerAmounts, { a: 75, b: 75 });
  assert.equal(getExpenseSplitSelection({ ...expense, splitValues: { b: 34, c: 67 } }).mode, 'amount');
});

test('invalid shares, zero-rupee payers and incomplete payments cannot save', () => {
  const selection = { mode: 'shares', payers: ['a', 'b'], shares: { a: '1', b: '3' }, amounts: {} };
  for (const shares of [{ a: 0 }, { a: -1, b: 2 }, { b: 0.5 }, { b: NaN }]) {
    assert.equal(resolveExpenseAllocation(100, selection, 'shares', ['a', 'b'], shares), null);
  }
  assert.deepEqual(resolveExpensePayers(1, selection), []);
  for (const n of ['', '0', '-1', '0.5', '5']) {
    assert.deepEqual(resolveExpensePayers(100, { mode: 'amount', payers: ['a'], amounts: { a: '99' }, extraPayments: { a: [n] } }), []);
  }
});

const bill = (timestamp, from, to, amount) => ({
  id: 'bill-' + timestamp, timestamp, paidBy: to, amount, splitWith: [from],
});
const paid = (timestamp, fromUser, toUser, amount) => ({
  id: 'payment-' + timestamp, timestamp, fromUser, toUser, amount,
});
const { calculateReplaySettlements } = require('../functions/expenseMath.mjs');
const plan = (expenses, payments = []) => calculateReplaySettlements(expenses, payments, { users: [] });

test('Android 5: legacy payers and payments, with current fields taking precedence', () => {
  const trip = { users: ['a', 'b'] };
  const expenses = [{ id: 'old', payer: 'a', amount: 100, splitWith: ['b'] },
    { id: 'new', paidBy: 'a', payer: 'b', amount: 15, splitWith: ['b'] }];
  const payments = [{ id: 'p', from: 'b', to: 'a', amount: 20 },
    { id: 'q', from: 'a', to: 'b', fromUser: 'b', toUser: 'a', amount: 5 }];
  assert.deepEqual(calculateBalances(expenses, payments, trip), { a: 90, b: -90 });
  assert.deepEqual(plan(expenses, payments), [{ from: 'b', to: 'a', amount: 90 }]);
});

test('Android 5: tied repayments preserve the same pairs across Firestore payer map orders', () => {
  const prior = [bill(1, 'p', 'x', 10), bill(2, 'a', 'b', 10), bill(3, 'a', 'x', 10)];
  for (const payerAmounts of [{ a: 5, p: 5 }, { p: 5, a: 5 }]) {
    const last = { ...bill(4, 'b', 'a', 10), payerAmounts, splitWith: ['b', 'x', 'c'] };
    assert.deepEqual(plan([...prior, last]), [
      { from: 'p', to: 'x', amount: 5 },
      { from: 'a', to: 'b', amount: 5 },
      { from: 'a', to: 'x', amount: 10 },
      { from: 'c', to: 'x', amount: 2 },
      { from: 'c', to: 'b', amount: 1 },
    ]);
  }
});

test('Android 5: all payment records count after a reload or deletion', () => {
  const expenses = [bill(1, 'a', 'b', 100)];
  const payments = Array.from({ length: 70 }, (_, i) => paid(i + 2, 'a', 'b', 1));
  assert.deepEqual(plan(expenses, payments.reverse()), [{ from: 'a', to: 'b', amount: 30 }]);
  payments.pop();
  assert.deepEqual(plan(expenses, payments), [{ from: 'a', to: 'b', amount: 31 }]);
});

// Synthetic trips with outputs recorded from compiled Android Kotlin: `suggestions` from the released
// method, `replay` from the newer SettlementPlanner. Do not regenerate from this code.
test('Android 5: recorded balances and suggestions match exactly, including order', () => {
  for (const trip of require('./fixtures/androidSettlements.json')) {
    assert.deepEqual(calculateBalances(trip.expenses, trip.payments, trip), trip.balances);
    assert.deepEqual(calculateSettlementSuggestions(trip.expenses, trip.payments, trip), trip.suggestions);
    assert.deepEqual(calculateReplaySettlements(trip.expenses, trip.payments, trip), trip.replay);
  }
});

test('released Android: nine pairwise debts reduce to its seven suggestions', () => {
  const owed = [['pavan', 'divy', 1705], ['pavan', 'mayank', 760], ['satyam', 'kedaresh', 222], ['satyam', 'divy', 1091],
    ['satyam', 'mayank', 791], ['satyam', 'jayant', 323], ['mohit', 'yash', 2], ['mohit', 'mayank', 215], ['pavan', 'yash', 365]];
  const expenses = owed.map(([from, to, amount], i) => ({ id: String(i), paidBy: to, splitWith: [from], amount }));
  assert.deepEqual(calculateSettlementSuggestions(expenses, [], { users: [] }).map(Object.values), [
    ['pavan', 'divy', 2796], ['pavan', 'mayank', 34], ['satyam', 'mayank', 1732], ['satyam', 'yash', 367],
    ['satyam', 'jayant', 323], ['satyam', 'kedaresh', 5], ['mohit', 'kedaresh', 217],
  ]);
});

test('crossing balance ranks preserves unrelated pairs and combines repeat expenses', () => {
  const initial = [bill(1, 'a', 'x', 100), bill(2, 'b', 'y', 80)];
  const before = plan(initial);
  const after = plan([bill(3, 'b', 'z', 60), ...initial]);
  assert.deepEqual(after, [...before, { from: 'b', to: 'z', amount: 60 }]);
  assert.deepEqual(plan([...initial, bill(3, 'b', 'y', 90)]), [
    before[0], { from: 'b', to: 'y', amount: 170 },
  ]);
});

test('partial, full and excess payments affect the recorded pair first', () => {
  const bills = [bill(1, 'a', 'x', 100), bill(2, 'b', 'y', 75), bill(3, 'a', 'z', 30)];
  assert.deepEqual(plan(bills, [paid(4, 'a', 'x', 90)]), [
    { from: 'a', to: 'x', amount: 10 }, ...plan(bills).slice(1),
  ]);
  assert.deepEqual(plan(bills, [paid(4, 'a', 'x', 100)]), plan(bills).slice(1));
  assert.deepEqual(plan(bills.slice(0, 2), [paid(4, 'a', 'x', 110)]), [
    { from: 'b', to: 'y', amount: 75 }, { from: 'x', to: 'a', amount: 10 },
  ]);
});

test('a required redirect changes only one shared outside partner and never creates a middleman', () => {
  const bills = [bill(1, 'a', 'x', 80), bill(2, 'b', 'y', 80),
    bill(3, 'a', 'z', 50), bill(4, 'b', 'z', 50)];
  const split = { timestamp: 5, amount: 100, paidBy: 'a', payerAmounts: { a: 50, b: 50 }, splitWith: ['c'] };
  assert.deepEqual(plan([...bills, split]), [
    ...plan(bills.slice(0, 2)), { from: 'c', to: 'z', amount: 100 },
  ]);
});

test('mixed history is deterministic by timestamp then document ID across reloads', () => {
  const bills = [bill(1, 'a', 'x', 100), bill(2, 'b', 'y', 40), bill(5, 'a', 'y', 70)];
  const payments = [paid(3, 'a', 'y', 40), paid(4, 'b', 'x', 10)];
  const expected = plan(bills, payments);
  assert.deepEqual(expected, [
    { from: 'a', to: 'x', amount: 60 }, { from: 'b', to: 'x', amount: 30 },
    { from: 'a', to: 'y', amount: 70 },
  ]);
  const timestamped = row => ({ ...row, timestamp: { seconds: 40, nanoseconds: row.timestamp * 1000 } });
  assert.deepEqual(plan(bills.reverse().map(timestamped), payments.reverse().map(timestamped)), expected);
  const tied = bills.map(row => ({ ...row, timestamp: 2 }));
  assert.deepEqual(plan(tied), plan([...tied].reverse()));
});

test('fractional expenses keep rounding local even when unrelated balances change rank', () => {
  const split = { timestamp: 1, paidBy: 'a', amount: 100, splitWith: ['a', 'b', 'c'] };
  const before = plan([split]);
  assert.deepEqual(plan([split, bill(2, 'd', 'e', 500)]), [...before, { from: 'd', to: 'e', amount: 500 }]);
  assert.deepEqual(plan([split, split, split]), [
    { from: 'b', to: 'a', amount: 100 }, { from: 'c', to: 'a', amount: 100 },
  ]);
});

test('mixed settlements reconcile every net balance with no duplicate, self or zero transfers', () => {
  let seed = 13;
  const next = n => (seed = seed * 16807 % 2147483647) % n;
  const users = Array.from({ length: 9 }, (_, i) => 'user' + i);
  const expenses = [];
  const payments = [];
  for (let i = 1; i <= 160; i++) {
    const a = users[next(users.length)];
    const b = users[next(users.length)];
    const amount = 1 + next(200);
    if (i % 3) expenses.push(bill(i, a, b, amount));
    else payments.push(paid(i, a, b, amount));
    const rows = plan(expenses, payments);
    const balances = calculateBalances(expenses, payments, { users });
    assert.equal(new Set(rows.map(row => row.from + ':' + row.to)).size, rows.length);
    const result = Object.fromEntries(users.map(id => [id, 0]));
    for (const { from, to, amount } of rows) {
      assert.ok(balances[from] < 0 && balances[to] > 0 && amount > 0 && Number.isSafeInteger(amount));
      result[from] -= amount;
      result[to] += amount;
    }
    assert.deepEqual(result, balances);
  }
});

test('required outside partners are reused before optional partners are disturbed', () => {
  const bills = [bill(1, 'a', 'x', 90), bill(2, 'b', 'x', 90),
    bill(3, 'a', 'y', 100), bill(4, 'c', 'y', 10),
    bill(5, 'b', 'z', 100), bill(6, 'd', 'z', 10)];
  const split = { timestamp: 7, paidBy: 'a', amount: 220,
    payerAmounts: { a: 100, b: 100, c: 10, d: 10 }, splitWith: ['e'] };
  assert.deepEqual(plan([...bills, split]), [
    ...plan(bills.slice(0, 2)), { from: 'e', to: 'y', amount: 110 }, { from: 'e', to: 'z', amount: 110 },
  ]);
});
