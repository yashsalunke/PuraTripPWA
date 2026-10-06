import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  withSecurityRulesDisabled,
} from '@firebase/rules-unit-testing';
import { doc, setDoc } from 'firebase/firestore';
import { ref, uploadString } from 'firebase/storage';

const projectId = process.env.GCLOUD_PROJECT || 'pura-trip-emulator';
let testEnv;

before(async () => {
  testEnv = await initializeTestEnvironment({
    projectId,
    firestore: { rules: await import('node:fs/promises').then(({ readFile }) => readFile('firestore.rules', 'utf8')) },
    storage: { rules: await import('node:fs/promises').then(({ readFile }) => readFile('storage.rules', 'utf8')) },
  });

  await withSecurityRulesDisabled(testEnv, async (context) => {
    await setDoc(doc(context.firestore(), 'trips/trip-1'), {
      name: 'Test trip',
      users: ['member@example.com'],
    });
  });
});

after(async () => {
  await testEnv?.cleanup();
});

test('Firestore allows a trip member to read the trip', async () => {
  const db = testEnv.authenticatedContext('member-uid', { email: 'member@example.com' }).firestore();
  await assertSucceeds(db.doc('trips/trip-1').get());
});

test('Firestore denies a non-member from reading the trip', async () => {
  const db = testEnv.authenticatedContext('other-uid', { email: 'other@example.com' }).firestore();
  await assertFails(db.doc('trips/trip-1').get());
});

test('Firestore denies a non-member from reading trip subcollections', async () => {
  const db = testEnv.authenticatedContext('other-uid', { email: 'other@example.com' }).firestore();
  await assertFails(db.doc('trips/trip-1/expenses/expense-1').get());
});

test('Firestore permits users to write only their own profile', async () => {
  const db = testEnv.authenticatedContext('member-uid', { email: 'member@example.com' }).firestore();
  await assertSucceeds(db.doc('users/member-uid').set({ displayName: 'Member' }));
  await assertFails(db.doc('users/other-uid').set({ displayName: 'Tampered' }));
});

test('Storage allows a trip member to upload trip media', async () => {
  const storage = testEnv.authenticatedContext('member-uid', { email: 'member@example.com' }).storage();
  await assertSucceeds(uploadString(ref(storage, 'trips/trip-1/media/photo.txt'), 'test content'));
});

test('Storage denies a non-member from reading or uploading trip media', async () => {
  const storage = testEnv.authenticatedContext('other-uid', { email: 'other@example.com' }).storage();
  const file = ref(storage, 'trips/trip-1/media/photo.txt');
  await assertFails(uploadString(file, 'test content'));
  await assertFails(file.getDownloadURL());
});

test('Storage allows a user to access only their own profile files', async () => {
  const ownStorage = testEnv.authenticatedContext('member-uid', { email: 'member@example.com' }).storage();
  const otherStorage = testEnv.authenticatedContext('other-uid', { email: 'other@example.com' }).storage();
  await assertSucceeds(uploadString(ref(ownStorage, 'users/member-uid/avatar.txt'), 'avatar'));
  await assertFails(uploadString(ref(otherStorage, 'users/member-uid/avatar.txt'), 'tampered'));
});
