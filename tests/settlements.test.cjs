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
