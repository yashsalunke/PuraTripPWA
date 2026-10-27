const test = require('node:test');
const assert = require('node:assert/strict');

test('same India-calendar day increments the existing release number', async () => {
  const { nextAppVersion } = await import('../scripts/versioning.mjs');
  assert.equal(nextAppVersion('2026.10.27.2', new Date('2026-10-27T18:29:59.999Z')), '2026.10.27.3');
});

test('new India-calendar day resets the release number at midnight', async () => {
  const { nextAppVersion } = await import('../scripts/versioning.mjs');
  assert.equal(nextAppVersion('2026.10.27.2', new Date('2026-10-27T18:30:00.000Z')), '2026.10.28.1');
  assert.equal(nextAppVersion('2026.10.27.2', new Date('2026-10-28T01:00:00.000Z')), '2026.10.28.1');
});

test('invalid app versions fail before package metadata is changed', async () => {
  const { nextAppVersion } = await import('../scripts/versioning.mjs');
  assert.throws(() => nextAppVersion('0.0.0', new Date('2026-10-27T12:00:00Z')), /YYYY\.MM\.DD\.N/);
});
