const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { buildFinanceSummary, membershipChanged } = require('../functions/tripFinance.js');

test('cloud summary gives the recorded Android balances and suggestions', () => {
  for (const trip of require('./fixtures/androidSettlements.json')) {
    const summary = buildFinanceSummary(trip.users, [], trip.expenses, trip.payments);
    assert.deepEqual(summary.settlements, trip.suggestions);
    assert.deepEqual(summary.people.map(({ id, balance }) => [id, balance]), Object.entries(trip.balances));
    const total = key => summary.people.reduce((sum, row) => sum + row[key], 0);
    assert.ok(Math.abs(total('paid') - summary.totalAmount) < 1e-6);
  }
});

test('only creating, deleting or changing the members of a trip rebuilds its finance', () => {
  const snap = data => ({ exists: Boolean(data), data: () => data });
  const changed = (before, after) => membershipChanged({ before: snap(before), after: snap(after) });
  assert.equal(changed({ users: ['a'], totalAmount: 1 }, { users: ['a'], totalAmount: 2 }), false);
  assert.equal(changed({ users: ['a'] }, { users: ['a', 'b'] }), true);
  assert.equal(changed(null, { users: ['a'] }), true);
  assert.equal(changed({ users: ['a'] }, null), true);
});

test('every finance input has a trigger', () => {
  const source = fs.readFileSync(path.join(__dirname, '../functions/index.js'), 'utf8');
  for (const input of ['trips/{tripId}', 'trips/{tripId}/expenses/{expenseId}', 'trips/{tripId}/payments/{paymentId}', 'trips/{tripId}/dummyUsers/{dummyId}']) {
    assert.ok(source.includes(`.document('${input}')`), input);
  }
});
