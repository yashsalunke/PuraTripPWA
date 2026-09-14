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
const { calculateSettlementSuggestions } = moduleUnderTest.exports;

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
