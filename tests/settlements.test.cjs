const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const absolutePath = path.join(__dirname, '..', 'src', 'utils', 'tripUtils.ts');
const { outputText } = ts.transpileModule(fs.readFileSync(absolutePath, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
});
const moduleUnderTest = { exports: {} };
new vm.Script(`(function (exports, require, module) {\n${outputText}\n})`)
  .runInThisContext()(moduleUnderTest.exports, require, moduleUnderTest);
const { calculateExpenseShares, calculateSettlementSuggestions } = moduleUnderTest.exports;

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
