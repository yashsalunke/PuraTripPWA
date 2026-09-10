const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const absolutePath = path.join(__dirname, '..', 'src', 'features', 'media', 'mediaView.ts');
const { outputText } = ts.transpileModule(fs.readFileSync(absolutePath, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
});
const moduleUnderTest = { exports: {} };
new vm.Script(`(function (exports, require, module) { ${outputText} })`, { filename: absolutePath })
  .runInThisContext()(moduleUnderTest.exports, require, moduleUnderTest);
const { buildMediaView, dedupeMedia } = moduleUnderTest.exports;

const timestamp = (value) => ({ toDate: () => new Date(value) });
const media = [
  { id: '1', url: 'one', uploadedBy: 'b@example.com', uploadedAt: timestamp('2026-09-01'), type: 'photo', size: 2 * 1024 * 1024, name: 'Beach.jpg', favorite: true },
  { id: '2', url: 'two', uploadedBy: 'a@example.com', uploadedAt: timestamp('2026-09-02'), type: 'video', size: 8 * 1024 * 1024, name: 'Drive.mp4' },
];
const defaults = { searchQuery: '', typeFilter: 'all', uploaderFilter: 'all', favoritesOnly: false, dateFilter: 'all', fromDate: '', toDate: '', minSizeMb: '', maxSizeMb: '', sortBy: null, sortOrder: 'desc', groupBy: null, getUserName: (email) => email };

test('dedupeMedia keeps the latest object for each id', () => {
  assert.deepEqual(dedupeMedia([media[0], { ...media[0], name: 'Updated.jpg' }]).map((item) => item.name), ['Updated.jpg']);
});

test('buildMediaView composes filters and sorting', () => {
  const result = buildMediaView(media, { ...defaults, typeFilter: 'photo', favoritesOnly: true, minSizeMb: '1', sortBy: 'date' });
  assert.deepEqual(result.map((item) => item.id), ['1']);
});

test('buildMediaView groups by uploader', () => {
  const result = buildMediaView(media, { ...defaults, groupBy: 'uploadedBy' });
  assert.deepEqual(Object.keys(result).sort(), ['a@example.com', 'b@example.com']);
});
