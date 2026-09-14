const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const loadUtility = (modules) => {
  const absolutePath = path.join(__dirname, '..', 'src', 'utils', 'transactionActivity.ts');
  const { outputText } = ts.transpileModule(fs.readFileSync(absolutePath, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const module = { exports: {} };
  new vm.Script(`(function (exports, require, module) {\n${outputText}\n})`)
    .runInThisContext()(module.exports, (name) => modules[name], module);
  return module.exports;
};

const createFirestore = (name = 'Old Trip') => {
  const documents = new Map([['trips/trip-1', { name, users: ['a@example.com', 'b@example.com'] }]]);
  let activityId = 0;
  const firestore = {
    collection: (_db, ...segments) => ({ path: segments.join('/') }),
    doc: (parent, ...segments) => segments.length
      ? { path: segments.join('/') }
      : { path: `${parent.path}/activity-${++activityId}` },
    serverTimestamp: () => ({ serverTimestamp: true }),
    runTransaction: async (_db, callback) => callback({
      get: async (ref) => ({ exists: () => documents.has(ref.path), data: () => structuredClone(documents.get(ref.path)) }),
      update: (ref, data) => documents.set(ref.path, { ...documents.get(ref.path), ...structuredClone(data) }),
      set: (ref, data) => documents.set(ref.path, structuredClone(data)),
    }),
  };
  const { changeTripNameWithActivity } = loadUtility({ 'firebase/firestore': firestore });
  return { rename: (next) => changeTripNameWithActivity({}, 'trip-1', 'a@example.com', next), documents };
};

test('trip rename atomically records before and after names for Timeline', async () => {
  const firestore = createFirestore();
  const result = await firestore.rename('  New Trip  ');

  assert.deepEqual(result, {
    changed: true,
    beforeName: 'Old Trip',
    afterName: 'New Trip',
    users: ['a@example.com', 'b@example.com'],
  });
  assert.equal(firestore.documents.get('trips/trip-1').name, 'New Trip');
  assert.deepEqual(firestore.documents.get('trips/trip-1/transactionActivity/activity-1'), {
    activityType: 'trip_name_changed',
    action: 'updated',
    actor: 'a@example.com',
    beforeName: 'Old Trip',
    afterName: 'New Trip',
    timestamp: { serverTimestamp: true },
  });
});

test('saving the same trimmed trip name creates no Timeline entry', async () => {
  const firestore = createFirestore();
  const result = await firestore.rename(' Old Trip ');

  assert.equal(result.changed, false);
  assert.equal([...firestore.documents.keys()].filter((key) => key.includes('transactionActivity')).length, 0);
});
