const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const absolutePath = path.join(__dirname, '..', 'src', 'utils', 'decisionCenter.ts');
const { outputText } = ts.transpileModule(fs.readFileSync(absolutePath, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
});
const moduleUnderTest = { exports: {} };
new vm.Script(`(function (exports, require, module) { ${outputText} })`, { filename: absolutePath })
  .runInThisContext()(moduleUnderTest.exports, require, moduleUnderTest);
const { calculateRankedScores, sanitizeRanking } = moduleUnderTest.exports;

test('sanitizeRanking removes missing and duplicate choices while retaining order', () => {
  assert.deepEqual(sanitizeRanking(['a', 'b', 'c'], ['b', 'missing', 'b', 'a']), ['b', 'a']);
});

test('calculateRankedScores awards more points to higher choices', () => {
  const scores = calculateRankedScores(['a', 'b', 'c'], {
    alice: ['a', 'b', 'c'],
    bob: ['b', 'a'],
  });
  assert.deepEqual(scores, { a: 5, b: 5, c: 1 });
});

test('calculateRankedScores ignores removed choices in saved rankings', () => {
  assert.deepEqual(calculateRankedScores(['a', 'b'], { alice: ['removed', 'b'] }), { a: 0, b: 2 });
});
