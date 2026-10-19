import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from '@firebase/rules-unit-testing';
import { getDownloadURL, ref, uploadString } from 'firebase/storage';

const projectId = process.env.GCLOUD_PROJECT || 'pura-trip-emulator';
let testEnv;

before(async () => {
  testEnv = await initializeTestEnvironment({
    projectId,
    firestore: { rules: await import('node:fs/promises').then(({ readFile }) => readFile('firestore.rules', 'utf8')) },
    storage: { rules: await import('node:fs/promises').then(({ readFile }) => readFile('storage.rules', 'utf8')) },
  });

  const seedResponse = await fetch(`http://127.0.0.1:8080/v1/projects/${projectId}/databases/(default)/documents/trips/trip-1`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', authorization: 'Bearer owner' },
    body: JSON.stringify({ fields: {
      name: { stringValue: 'Test trip' },
      createdBy: { stringValue: 'member@example.com' },
      users: { arrayValue: { values: [{ stringValue: 'member@example.com' }, { stringValue: 'other@example.com' }] } },
    } }),
  });
  if (!seedResponse.ok) throw new Error(`Could not seed Firestore emulator: ${seedResponse.status} ${await seedResponse.text()}`);
});

after(async () => {
  await testEnv?.cleanup();
});

test('Firestore allows a trip member to read the trip', async () => {
  const db = testEnv.authenticatedContext('member-uid', { email: 'member@example.com' }).firestore();
  await assertSucceeds(db.doc('trips/trip-1').get());
  await assertSucceeds(db.collection('trips').where('users', 'array-contains', 'member@example.com').get());
});

test('Firestore denies a non-member from reading the trip', async () => {
  const db = testEnv.authenticatedContext('outsider-uid', { email: 'outsider@example.com' }).firestore();
  await assertFails(db.doc('trips/trip-1').get());
});

test('Firestore allows an authenticated legacy user to read trip subcollections', async () => {
  const db = testEnv.authenticatedContext('outsider-uid', { email: 'outsider@example.com' }).firestore();
  await assertSucceeds(db.doc('trips/trip-1/expenses/expense-1').get());
  await assertFails(db.doc('trips/trip-1/expenses/expense-1').set({ amount: 10 }));
});

test('Firestore permits users to write only their own profile', async () => {
  const db = testEnv.authenticatedContext('member-uid', { email: 'member@example.com' }).firestore();
  await assertSucceeds(db.doc('users/member-uid').set({ displayName: 'Member' }));
  await assertFails(db.doc('users/other-uid').set({ displayName: 'Tampered' }));
});

test('Firestore permits only the trip creator to manage dummy users', async () => {
  const creator = testEnv.authenticatedContext('member-uid', { email: 'member@example.com' }).firestore();
  const otherMember = testEnv.authenticatedContext('other-uid', { email: 'other@example.com' }).firestore();
  await assertSucceeds(creator.doc('trips/trip-1/dummyUsers/dummy-1').set({ username: 'Friend', createdBy: 'member@example.com' }));
  await assertFails(otherMember.doc('trips/trip-1/dummyUsers/dummy-2').set({ username: 'Nope', createdBy: 'other@example.com' }));
  await assertSucceeds(otherMember.doc('trips/trip-1/dummyUsers/dummy-1').get());
});

test('Storage allows a trip member to upload trip media', async () => {
  const storage = testEnv.authenticatedContext('member-uid', { email: 'member@example.com' }).storage();
  await assertSucceeds(uploadString(ref(storage, 'trips/trip-1/media/photo.txt'), 'test content'));
});

test('Storage denies a non-member from reading or uploading trip media', async () => {
  const storage = testEnv.authenticatedContext('outsider-uid', { email: 'outsider@example.com' }).storage();
  const file = ref(storage, 'trips/trip-1/media/photo.txt');
  await assertFails(uploadString(file, 'test content'));
  await assertFails(getDownloadURL(file));
});

test('Storage allows a user to access only their own profile files', async () => {
  const ownStorage = testEnv.authenticatedContext('member-uid', { email: 'member@example.com' }).storage();
  const otherStorage = testEnv.authenticatedContext('other-uid', { email: 'other@example.com' }).storage();
  await assertSucceeds(uploadString(ref(ownStorage, 'users/member-uid/avatar.txt'), 'avatar'));
  await assertFails(uploadString(ref(otherStorage, 'users/member-uid/avatar.txt'), 'tampered'));
});
