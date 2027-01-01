import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { before, after, test } from 'node:test';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, getDocs, collection, query, where, deleteDoc, serverTimestamp } from 'firebase/firestore';
import { ref, uploadString, getBytes } from 'firebase/storage';
import { createRequire } from 'node:module';
const require = createRequire(new URL('../functions/index.js', import.meta.url));
const adminSdk = require('firebase-admin');
adminSdk.initializeApp({ projectId: 'demo-puratrip-privacy', storageBucket: 'demo-puratrip-privacy.appspot.com' });
const privacyBackend = require('../functions/privacy.js');
const { recomputeTripFinance } = require('../functions/tripFinance.js');
const api = privacyBackend.register({ enforceRateLimit() {}, callerKey: () => 'test', requireAdminCallable: async (context) => {
  if (context.auth?.token?.admin !== true) throw new Error('Admin access required');
} });
const serverContext = (uid, token = {}) => ({ auth: { uid, token: { email: `${uid}@example.com`, auth_time: Math.floor(Date.now() / 1000), ...token } } });

let env;
const adult = { adultConfirmed: true, privacyConsent: true, privacyNoticeVersion: '2026-10-26', consentPreferences: { notifications: true, analytics: false } };
before(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-puratrip-privacy',
    firestore: { host: '127.0.0.1', port: 8185, rules: readFileSync('firestore.rules', 'utf8') },
    storage: { host: '127.0.0.1', port: 9295, rules: readFileSync('storage.rules', 'utf8') } });
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    for (const [uid, data] of Object.entries({
      alice: { ...adult, email: 'alice@example.com', name: 'Alice', bankName: 'Private Bank', phoneNumber: '+919876543210', fcmToken: 'private-token' },
      bob: { ...adult, email: 'bob@example.com', name: 'Bob' },
      outsider: { ...adult, email: 'outsider@example.com' },
      phone: { ...adult, email: 'linked@example.com' },
      admin: { ...adult, email: 'admin@example.com' },
      minor: { email: 'minor@example.com', privacyConsent: true },
      withdrawn: { ...adult, privacyConsent: false, email: 'withdrawn@example.com' },
      erasing: { ...adult, erasureRequested: true, email: 'erasing@example.com' },
    })) await setDoc(doc(db, 'users', uid), { uid, ...data });
    await setDoc(doc(db, 'trips', 'shared'), { users: ['alice@example.com', 'bob@example.com', 'linked@example.com', 'minor@example.com', 'withdrawn@example.com', 'erasing@example.com'], createdBy: 'alice@example.com', isActive: true });
    await setDoc(doc(db, 'trips', 'foreign'), { users: ['outsider@example.com'], createdBy: 'outsider@example.com' });
    await setDoc(doc(db, 'trips', 'shared', 'expenses', 'hotel'), { amount: 100, paidBy: 'alice@example.com' });
    await setDoc(doc(db, 'privacyRequests', 'alice-request'), { uid: 'alice', type: 'access', status: 'open' });
    await setDoc(doc(db, 'users', 'alice', 'consentHistory', 'first'), { accepted: true });
    await uploadString(ref(ctx.storage(), 'trips/shared/media/photo.jpg'), 'private photo');
    await uploadString(ref(ctx.storage(), 'users/minor/privacy-exports/export.json'), '{}', 'raw', { customMetadata: { expiresAt: String(Date.now() + 1000000) } });
    await uploadString(ref(ctx.storage(), 'users/alice/privacy-exports/expired.json'), '{}', 'raw', { customMetadata: { expiresAt: '1' } });
    await uploadString(ref(ctx.storage(), 'privacy-retained/alice/retained'), 'restricted');
  });
});
after(async () => { await env?.cleanup(); await adminSdk.app().delete(); });
const ctx = (uid, claims = {}) => env.authenticatedContext(uid, { ...(uid === 'phone' ? {} : { email: `${uid}@example.com` }), ...claims });

test('owners can hydrate/edit profiles; nobody can list or read another full profile, including admin', async () => {
  const db = ctx('alice').firestore();
  await assertSucceeds(getDoc(doc(db, 'users', 'alice')));
  await assertSucceeds(updateDoc(doc(db, 'users', 'alice'), { name: 'Updated', bankName: 'New bank', pinnedTripIds: ['shared'] }));
  await assertSucceeds(getDoc(doc(db, 'users', 'alice', 'consentHistory', 'first')));
  for (const uid of ['bob', 'outsider', 'admin']) {
    const other = ctx(uid, uid === 'admin' ? { admin: true } : {}).firestore();
    await assertFails(getDoc(doc(other, 'users', 'alice')));
    await assertFails(getDocs(collection(other, 'users')));
    await assertFails(getDocs(query(collection(other, 'users'), where('email', '==', 'alice@example.com'))));
  }
  await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'users', 'alice')));
});
test('new and legacy login hydration works without granting adult access', async () => {
  const db = ctx('new').firestore();
  await assertSucceeds(setDoc(doc(db, 'users', 'new'), { uid: 'new', email: 'new@example.com', name: 'New', phoneLinked: false }));
  await assertSucceeds(updateDoc(doc(db, 'users', 'new'), { phoneNumber: '', mobileNumber: '', phoneLinked: false, name: 'Updated new user' }));
  const partial = ctx('partial').firestore();
  await assertSucceeds(setDoc(doc(partial, 'users', 'partial'), { lastLoginAt: new Date(), loginCount: 1 }));
  await assertSucceeds(updateDoc(doc(partial, 'users', 'partial'), { uid: 'partial', email: 'partial@example.com', name: 'Partial profile', phoneNumber: '', mobileNumber: '', phoneLinked: false }));
  await assertSucceeds(updateDoc(doc(ctx('minor').firestore(), 'users', 'minor'), { uid: 'minor', photoURL: '' }));
  await assertFails(getDoc(doc(db, 'trips', 'shared')));
  await assertFails(setDoc(doc(ctx('forged').firestore(), 'users', 'forged'), { email: 'alice@example.com', adultConfirmed: true }));
});
test('adult, consent and identity fields cannot be forged or deleted by clients', async () => {
  for (const [uid, change] of [['minor', { adultConfirmed: true }], ['minor', { privacyNoticeVersion: '2026-10-26' }], ['alice', { consentPreferences: { analytics: true } }], ['alice', { email: 'outsider@example.com' }], ['alice', { uid: 'bob' }], ['alice', { phoneNumber: '+911234567890', mobileNumber: '+911234567890', phoneLinked: true }]]) {
    await assertFails(updateDoc(doc(ctx(uid).firestore(), 'users', uid), change));
  }
  await assertFails(deleteDoc(doc(ctx('alice').firestore(), 'users', 'alice')));
});
test('Google and linked-phone sessions keep trip, finance and membership-query access', async () => {
  for (const uid of ['alice', 'bob', 'phone']) {
    const db = ctx(uid).firestore();
    await assertSucceeds(getDoc(doc(db, 'trips', 'shared')));
    await assertSucceeds(getDoc(doc(db, 'trips', 'shared', 'expenses', 'hotel')));
    await assertSucceeds(getDocs(query(collection(db, 'trips'), where('users', 'array-contains', uid === 'phone' ? 'linked@example.com' : `${uid}@example.com`))));
    await assertSucceeds(setDoc(doc(db, 'trips', 'shared', 'messages', uid), { sender: uid }));
  }
  await assertSucceeds(getDoc(doc(ctx('phone', { email: null }).firestore(), 'trips', 'shared')));
});
test('AI chats are private to their adult owner and tied to a writable trip', async () => {
  const alice = ctx('alice').firestore();
  const chat = doc(alice, 'users', 'alice', 'aiChats', 'private-plan');
  const messages = [{ role: 'user', text: 'Plan a day' }, { role: 'assistant', text: 'Start with a walk.' }];
  await assertSucceeds(setDoc(chat, { tripId: 'shared', title: 'Plan a day', messages, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }));
  await assertSucceeds(getDoc(chat));
  await assertSucceeds(getDocs(query(collection(alice, 'users', 'alice', 'aiChats'), where('tripId', '==', 'shared'))));
  await assertSucceeds(updateDoc(chat, { messages: [...messages, ...messages], updatedAt: serverTimestamp() }));
  for (const uid of ['bob', 'outsider', 'admin']) {
    const other = ctx(uid, uid === 'admin' ? { admin: true } : {}).firestore();
    await assertFails(getDoc(doc(other, 'users', 'alice', 'aiChats', 'private-plan')));
    await assertFails(getDocs(collection(other, 'users', 'alice', 'aiChats')));
    await assertFails(deleteDoc(doc(other, 'users', 'alice', 'aiChats', 'private-plan')));
  }
  await assertFails(setDoc(doc(alice, 'users', 'alice', 'aiChats', 'foreign-trip'), { tripId: 'foreign', title: 'No access', messages, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }));
  await assertFails(setDoc(doc(alice, 'users', 'alice', 'aiChats', 'missing-timestamp'), { tripId: 'shared', title: 'Invalid', messages, updatedAt: serverTimestamp() }));
  await assertFails(updateDoc(chat, { tripId: 'foreign', updatedAt: serverTimestamp() }));
  await assertFails(setDoc(doc(ctx('minor').firestore(), 'users', 'minor', 'aiChats', 'plan'), { tripId: 'shared', title: 'Plan', messages, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }));
  await assertSucceeds(deleteDoc(chat));
});
test('outsiders, unconfirmed, withdrawn and erasing accounts cannot access private trip data', async () => {
  for (const uid of ['outsider', 'minor', 'withdrawn', 'erasing']) {
    const db = ctx(uid).firestore();
    await assertFails(getDoc(doc(db, 'trips', 'shared')));
    await assertFails(getDoc(doc(db, 'trips', 'shared', 'expenses', 'hotel')));
    await assertFails(setDoc(doc(db, 'trips', 'shared', 'messages', 'unauthorised'), { sender: uid }));
    await assertFails(getBytes(ref(ctx(uid).storage(), 'trips/shared/media/photo.jpg')));
  }
});
test('invite joining changes only membership; members can leave without taking ownership', async () => {
  const outsider = ctx('outsider').firestore();
  const original = ['alice@example.com', 'bob@example.com', 'linked@example.com', 'minor@example.com', 'withdrawn@example.com', 'erasing@example.com'];
  await assertFails(updateDoc(doc(outsider, 'trips', 'shared'), { users: [...original, 'outsider@example.com'], createdBy: 'outsider@example.com' }));
  await assertSucceeds(updateDoc(doc(outsider, 'trips', 'shared'), { users: [...original, 'outsider@example.com'] }));
  await assertSucceeds(updateDoc(doc(outsider, 'trips', 'shared'), { users: original }));
});
test('privacy rights remain available before onboarding and request records are private', async () => {
  await assertSucceeds(getDoc(doc(ctx('alice').firestore(), 'privacyRequests', 'alice-request')));
  await assertFails(getDoc(doc(ctx('bob').firestore(), 'privacyRequests', 'alice-request')));
  await assertFails(setDoc(doc(ctx('alice').firestore(), 'privacyRequests', 'forged'), { uid: 'bob' }));
  await assertSucceeds(getBytes(ref(ctx('minor').storage(), 'users/minor/privacy-exports/export.json')));
  await assertFails(getBytes(ref(ctx('alice').storage(), 'users/alice/privacy-exports/expired.json')));
  await assertFails(uploadString(ref(ctx('alice').storage(), 'users/alice/privacy-exports/new.json'), '{}'));
  await assertFails(getBytes(ref(ctx('admin', { admin: true }).storage(), 'privacy-retained/alice/retained')));
});
test('adult members retain storage and own-profile-photo access', async () => {
  await assertSucceeds(getBytes(ref(ctx('bob').storage(), 'trips/shared/media/photo.jpg')));
  await assertSucceeds(uploadString(ref(ctx('alice').storage(), 'users/alice/profile-photo.jpg'), 'photo'));
  await assertFails(getBytes(ref(ctx('bob').storage(), 'users/alice/profile-photo.jpg')));
});
test('server checks age, never stores birth dates, records consent and handles withdrawal', async () => {
  const db = adminSdk.firestore();
  await db.doc('users/onboarding').set({ email: 'onboarding@example.com' });
  const context = serverContext('onboarding');
  await assert.rejects(api.acceptPrivacyNotice.run({ accepted: true, version: '2026-10-26', birthDate: '2015-01-01' }, context));
  assert.equal((await db.doc('users/onboarding').get()).data().adultConfirmed, undefined);
  await api.acceptPrivacyNotice.run({ accepted: true, version: '2026-10-26', birthDate: '2000-01-01', preferences: { analytics: true } }, context);
  const value = (await db.doc('users/onboarding').get()).data();
  assert.equal(value.adultConfirmed, true); assert.equal(value.birthDate, undefined); assert.equal(value.consentPreferences.notifications, false);
  assert.equal((await db.collection('users/onboarding/consentHistory').get()).size, 1);
  await api.updateMyPrivacyPreferences.run({ withdrawEssential: true }, context);
  await assert.rejects(api.getMemberProfiles.run({}, context));
  await assert.doesNotReject(api.createPrivacyRequest.run({ requestId: 'withdrawn-access-request', type: 'access', details: 'Please provide my personal data.' }, context));
});
test('server directory and settlement endpoints are scoped and keep secrets private', async () => {
  const directory = await api.getMemberProfiles.run({ emails: ['alice@example.com', 'outsider@example.com'] }, serverContext('bob'));
  assert.equal(directory.profiles['alice@example.com'].name, 'Updated');
  assert.equal(directory.profiles['alice@example.com'].fcmToken, undefined);
  assert.equal(directory.profiles['outsider@example.com'], undefined);
  await assert.rejects(api.getTripSettlementProfiles.run({ tripId: 'shared' }, serverContext('outsider')));
  await adminSdk.firestore().doc('users/alice').update({ accountNumber: '123456789012' });
  const settlement = await api.getTripSettlementProfiles.run({ tripId: 'shared' }, serverContext('bob'));
  assert.equal(settlement.profiles['alice@example.com'].accountNumber, '9012');
  assert.equal(settlement.profiles['alice@example.com'].phoneNumber, undefined);
  await assert.rejects(api.getAdminUserProfiles.run({}, serverContext('bob')));
  const directoryAdmin = await api.getAdminUserProfiles.run({}, serverContext('admin', { admin: true }));
  assert.equal(directoryAdmin.users.find((user) => user.id === 'alice').fcmToken, undefined);
});
test('phone lookup requires explicit discoverability and never exposes the private profile', async () => {
  const context = serverContext('bob');
  assert.equal((await api.findParticipantByPhone.run({ phoneNumber: '+919876543210' }, context)).profile, null);
  await adminSdk.firestore().doc('users/alice').update({ phoneLinked: true, phoneDiscoverable: true });
  const value = (await api.findParticipantByPhone.run({ phoneNumber: '+919876543210' }, context)).profile;
  assert.equal(value.email, 'alice@example.com');
  assert.deepEqual(Object.keys(value).sort(), ['email', 'name', 'photoURL']);
});
test('rights requests are idempotent and administrative responses remain on the original request', async () => {
  const context = serverContext('bob');
  const data = { requestId: 'request-idempotency-check', type: 'grievance', details: 'Please review how my data was shared.' };
  const first = await api.createPrivacyRequest.run(data, context);
  const second = await api.createPrivacyRequest.run(data, context);
  assert.equal(first.id, second.id);
  await assert.rejects(api.managePrivacyRequests.run({}, context));
  await api.managePrivacyRequests.run({ id: first.id, status: 'resolved', response: 'Your request was reviewed. Contact puratripapp@gmail.com for assistance.' }, serverContext('admin', { admin: true }));
  assert.equal((await adminSdk.firestore().doc(`privacyRequests/${first.id}`).get()).data().status, 'resolved');
});
test('export contains nested trip and consent records and is stored in an owner-only object', async () => {
  await adminSdk.firestore().doc('users/bob/aiChats/exported-plan').set({ tripId: 'shared', title: 'Trip ideas', messages: [{ role: 'user', text: 'Plan a day' }, { role: 'assistant', text: 'Take a walk' }] });
  const result = await api.exportMyPrivacyData.run({}, serverContext('bob'));
  assert.match(result.storagePath, /^users\/bob\/privacy-exports\//);
  const [data] = await adminSdk.storage().bucket().file(result.storagePath).download();
  const value = JSON.parse(data.toString());
  assert.ok(value.records.some((record) => record.path === 'trips/shared/expenses/hotel'));
  assert.ok(value.records.some((record) => record.path.startsWith('privacyRequests/bob_')));
  assert.ok(value.records.some((record) => record.path === 'users/bob/aiChats/exported-plan'));
  assert.ok(!value.trips.some((trip) => trip.id === 'foreign'));
});
test('account erasure is repeatable, ignores unsettled balances and preserves other members finance amounts', async () => {
  const uid = 'delete-me'; const email = 'delete-me@example.com';
  const db = adminSdk.firestore();
  await adminSdk.auth().createUser({ uid, email });
  await db.doc(`users/${uid}`).set({ ...adult, email, name: 'Delete Me', fcmToken: 'erase-token' });
  await db.doc('trips/erasure-trip').set({ users: [email, 'bob@example.com'], createdBy: email, isActive: true });
  await db.doc('trips/erasure-trip/expenses/unpaid').set({ paidBy: email, amount: 101, description: 'Hotel' });
  await db.doc('trips/erasure-trip/messages/private').set({ sender: email, text: 'Remove this message' });
  await db.doc('trips/erasure-trip/photos/photo').set({ uploadedBy: email, storagePath: 'trips/erasure-trip/media/photo.jpg' });
  await db.doc(`users/${uid}/aiChats/private-plan`).set({ tripId: 'erasure-trip', title: 'Private plan', messages: [{ role: 'user', text: 'Secret plan' }] });
  await adminSdk.storage().bucket().file('trips/erasure-trip/media/photo.jpg').save('photo');
  const result = await api.deleteMyAccount.run({}, serverContext(uid));
  assert.equal(result.queued, true);
  assert.equal((await db.doc(`users/${uid}`).get()).data().erasureRequested, true);
  const job = await db.doc(`erasureJobs/${uid}`).get();
  await api.processAccountErasure.run(job, { params: { uid } });
  await api.processAccountErasure.run(job, { params: { uid } });
  assert.equal((await db.doc(`users/${uid}`).get()).exists, false);
  assert.equal((await db.doc(`users/${uid}/aiChats/private-plan`).get()).exists, false);
  assert.equal((await db.collection(`privacyArchives/${uid}/records`).where('path', '==', `users/${uid}/aiChats/private-plan`).get()).size, 0);
  assert.equal((await db.doc('trips/erasure-trip/messages/private').get()).exists, false);
  assert.equal((await db.doc('trips/erasure-trip/photos/photo').get()).exists, false);
  assert.equal((await adminSdk.storage().bucket().file('trips/erasure-trip/media/photo.jpg').exists())[0], false);
  const expense = (await db.doc('trips/erasure-trip/expenses/unpaid').get()).data();
  assert.equal(expense.amount, 101); assert.ok(expense.splitWith.includes('bob@example.com')); assert.equal(expense.splitWith.length, 2);
  assert.notEqual(expense.paidBy, email);
  assert.equal((await db.doc('trips/erasure-trip').get()).data().createdBy, 'bob@example.com');
  assert.equal((await db.doc(`erasureJobs/${uid}`).get()).data().status, 'completed');
  assert.equal((await db.doc(`privacyArchives/${uid}`).get()).exists, true);
  await assert.rejects(adminSdk.auth().getUser(uid), { code: 'auth/user-not-found' });
  await assertFails(setDoc(doc(ctx(uid, { email }).firestore(), 'users', uid), { uid, email, name: 'Resurrected account' }));
  await assert.rejects(api.acceptPrivacyNotice.run({ accepted: true, version: '2026-10-26', birthDate: '2000-01-01' }, serverContext(uid)));
});
test('finance summaries are server-calculated, member-readable and never client-writable', async () => {
  const db = adminSdk.firestore();
  const at = (seconds) => new adminSdk.firestore.Timestamp(seconds, 0);
  const trip = db.doc('trips/finance-trip');
  const members = ['alice@example.com', 'bob@example.com'];
  await trip.set({ users: members, createdBy: members[0], isActive: true });
  await trip.collection('dummyUsers').doc('guest').set({ username: 'Cora' });
  await trip.collection('dummyUsers').doc('old').set({ username: 'Old', mergedInto: members[0] });
  await trip.collection('expenses').doc('hotel').set({ amount: 300, paidBy: members[0], category: 'Stay', timestamp: at(10) });
  await trip.collection('payments').doc('legacy').set({ from: members[1], to: members[0], amount: 40, timestamp: at(20) });
  // Overlapping triggers must leave the latest state, whichever finishes last.
  await Promise.all([recomputeTripFinance('finance-trip'), recomputeTripFinance('finance-trip'),
    trip.collection('payments').doc('second').set({ fromUser: members[1], toUser: members[0], amount: 10, timestamp: at(30) }).then(() => recomputeTripFinance('finance-trip'))]);
  const path = ['trips', 'finance-trip', 'finance', 'summary'];
  const summary = (await assertSucceeds(getDoc(doc(ctx('bob').firestore(), ...path)))).data();
  assert.deepEqual(summary.settlements, [{ from: 'guest', to: members[0], amount: 100 }, { from: members[1], to: members[0], amount: 50 }]);
  assert.deepEqual(summary.people.map(({ id, balance, paid, share, lastActivityAt }) => [id, balance, paid, share, lastActivityAt]), [
    [members[0], 150, 300, 100, 30000], [members[1], -50, 0, 100, 30000], ['guest', -100, 0, 100, 10000]]);
  assert.deepEqual([summary.totalAmount, summary.paymentTotal, summary.expenseCount, summary.paymentCount], [300, 50, 1, 2]);
  await assertFails(getDoc(doc(ctx('outsider').firestore(), ...path)));
  for (const uid of ['alice', 'bob', 'admin']) await assertFails(setDoc(doc(ctx(uid).firestore(), ...path), { settlements: [] }));
  assert.equal((await trip.get()).data().totalAmount, 300);
  await trip.delete();
  await recomputeTripFinance('finance-trip');
  assert.equal((await db.doc(path.join('/')).get()).exists, false);
});
test('delivery policy requires current notification consent, topic choice and separate marketing consent', async () => {
  const profile = adminSdk.firestore().doc('users/notification-test');
  const email = 'notification-test@example.com';
  await profile.set({ ...adult, email, consentPreferences: { notifications: false } });
  assert.equal(await privacyBackend.notificationAllowed(email, 'payment_reminder'), false);
  await profile.update({ consentPreferences: { notifications: true, marketing: false }, notificationPreferences: { payments: false } });
  assert.equal(await privacyBackend.notificationAllowed(email, 'payment_reminder'), false);
  assert.equal(await privacyBackend.notificationAllowed(email, 'chat_message'), true);
  assert.equal(await privacyBackend.notificationAllowed(email, 'admin_broadcast', true), false);
  await profile.update({ consentPreferences: { notifications: true, marketing: true } });
  assert.equal(await privacyBackend.notificationAllowed(email, 'admin_broadcast', true), true);
  await profile.update({ privacyConsent: false });
  assert.equal(await privacyBackend.notificationAllowed(email, 'chat_message'), false);
});
test('retention sweep removes expired objects and records but keeps legal holds and unfinished erasure jobs', async () => {
  const db = adminSdk.firestore();
  const expired = adminSdk.firestore.Timestamp.fromMillis(1);
  await db.doc('privacyArchives/expired-archive').set({ expiresAt: expired });
  await db.doc('privacyArchives/held-archive').set({ expiresAt: expired, legalHold: true });
  await db.doc('privacyAccessLogs/expired-log').set({ expiresAt: expired });
  await db.doc('erasureJobs/expired-completed').set({ expiresAt: expired, status: 'completed' });
  await db.doc('erasureJobs/expired-failed').set({ expiresAt: expired, status: 'failed' });
  const bucket = adminSdk.storage().bucket();
  for (const name of ['privacy-retained/expired-archive/file', 'privacy-retained/held-archive/file', 'users/alice/privacy-exports/old.json']) {
    await bucket.file(name).save('private data', { metadata: { metadata: { expiresAt: '1' } } });
  }
  await api.purgePrivacyRetention.run({});
  assert.equal((await db.doc('privacyArchives/expired-archive').get()).exists, false);
  assert.equal((await db.doc('privacyArchives/held-archive').get()).exists, true);
  assert.equal((await db.doc('privacyAccessLogs/expired-log').get()).exists, false);
  assert.equal((await db.doc('erasureJobs/expired-completed').get()).exists, false);
  assert.equal((await db.doc('erasureJobs/expired-failed').get()).exists, true);
  assert.equal((await bucket.file('privacy-retained/expired-archive/file').exists())[0], false);
  assert.equal((await bucket.file('privacy-retained/held-archive/file').exists())[0], true);
  assert.equal((await bucket.file('users/alice/privacy-exports/old.json').exists())[0], false);
});
