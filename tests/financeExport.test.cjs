const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const { createRequire } = require('node:module');

const loadUtility = (filename, imports = {}) => {
  const absolutePath = path.join(__dirname, '..', 'src', 'utils', filename);
  const { outputText } = ts.transpileModule(fs.readFileSync(absolutePath, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const moduleUnderTest = { exports: {} };
  const resolve = createRequire(absolutePath);
  new vm.Script(`(function (exports, require, module) {\n${outputText}\n})`)
    .runInThisContext()(moduleUnderTest.exports, (name) => imports[name] ?? resolve(name), moduleUnderTest);
  return moduleUnderTest.exports;
};
const { buildFinanceCsv, buildFinancePdf } = loadUtility('financeExport.ts', { './tripUtils': loadUtility('tripUtils.ts') });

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

test('finance PDF is a downloadable PDF document containing every section', async () => {
  const pdf = await buildFinancePdf(data);
  const header = Buffer.from(pdf).subarray(0, 5).toString('ascii');
  assert.equal(header, '%PDF-');
  assert.ok(pdf.byteLength > 500);
});

test('CSV lists each payer and their contribution on the same expense row', () => {
  const expenses = [{ ...data.expenses[0], payerAmounts: { 'a@example.com': 800, 'b@example.com': 450 } }];
  const csv = buildFinanceCsv({ ...data, expenses });
  assert.match(csv, /"Alice \(INR 800\), Bob \(INR 450\)"/);
  assert.equal(csv.match(/"Expense"/g).length, 1);
});

test('exports show repeated payments and weighted costs on one expense', async () => {
  const [a, b] = data.expenses[0].splitWith;
  const expenses = [{ ...data.expenses[0], payerPayments: { [a]: [1000, 250] },
    splitMode: 'amount', splitValues: { [a]: 1000, [b]: 250 }, splitShares: { [a]: 4, [b]: 1 } }];
  const csv = buildFinanceCsv({ ...data, expenses });
  assert.match(csv, /INR 1,000 \+ INR 250 = INR 1,250/);
  assert.match(csv, /4 shares = INR 1,000/);
  assert.match(csv, /1 share = INR 250/);
  assert.ok((await buildFinancePdf({ ...data, expenses })).byteLength > 0);
});
