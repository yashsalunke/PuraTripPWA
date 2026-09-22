const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const absolutePath = path.join(__dirname, '..', 'src', 'utils', 'financeExport.ts');
const { outputText } = ts.transpileModule(fs.readFileSync(absolutePath, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
});
const moduleUnderTest = { exports: {} };
new vm.Script(`(function (exports, require, module) {\n${outputText}\n})`)
  .runInThisContext()(moduleUnderTest.exports, require, moduleUnderTest);
const { buildFinanceCsv, buildFinancePdf } = moduleUnderTest.exports;

const data = {
  tripName: 'Goa, 2026',
  expenses: [{
    description: 'Dinner "night one"', amount: 1250, paidBy: 'a@example.com',
    splitWith: ['a@example.com', 'b@example.com'], category: 'Food', timestamp: new Date('2026-09-15T12:00:00Z'),
  }],
  payments: [{ fromUser: 'b@example.com', toUser: 'a@example.com', amount: 500, method: 'UPI', timestamp: new Date('2026-09-15T13:00:00Z') }],
  settlements: [{ from: 'b@example.com', to: 'a@example.com', amount: 125 }],
  getUserName: (email) => email === 'a@example.com' ? 'Alice' : 'Bob',
};

test('finance CSV includes escaped expenses, payments, and settlements', () => {
  const csv = buildFinanceCsv(data);
  assert.ok(csv.startsWith('\uFEFF'));
  assert.match(csv, /"Goa, 2026"/);
  assert.match(csv, /"Dinner ""night one"""/);
  assert.match(csv, /"Expense"/);
  assert.match(csv, /"Payment"/);
  assert.match(csv, /"Suggested settlement"/);
});

test('finance PDF is a downloadable PDF document containing every section', () => {
  const pdf = buildFinancePdf(data);
  assert.ok(pdf.startsWith('%PDF-1.4'));
  assert.ok(pdf.includes('Expenses \\(1\\)'));
  assert.ok(pdf.includes('Payments \\(1\\)'));
  assert.ok(pdf.includes('Suggested settlements \\(1\\)'));
  assert.match(pdf, /xref[\s\S]*trailer[\s\S]*%%EOF$/);
});
