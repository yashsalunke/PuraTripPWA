const test = require('node:test');
const assert = require('node:assert/strict');
const policy = require('../functions/privacyPolicy');
test('18th birthday is allowed; future dates, minors and invalid leap dates are rejected', () => {
  assert.equal(policy.isAdultDate('2008-10-26', '2026-10-26'), true);
  for (const value of ['2008-10-27', '2015-01-01', '2027-01-01', '2007-02-29', '', '2008-2-01']) assert.equal(policy.isAdultDate(value, '2026-10-26'), false, value);
  assert.equal(policy.isAdultDate('2008-02-29', '2026-02-28'), false);
  assert.equal(policy.isAdultDate('2008-02-29', '2026-03-01'), true);
});
test('all access conditions are required and notifications/email default on unless explicitly disabled', () => {
  const good = { adultConfirmed: true, privacyConsent: true, privacyNoticeVersion: policy.NOTICE_VERSION };
  assert.equal(policy.hasAppAccess(good), true);
  for (const change of [{ adultConfirmed: false }, { privacyConsent: false }, { privacyNoticeVersion: 'old' }, { erasureRequested: true }]) assert.equal(policy.hasAppAccess({ ...good, ...change }), false);
  assert.deepEqual(policy.preferences({ analytics: 'true', notifications: 1 }), { analytics: false, notifications: true, advertising: false, marketing: true });
  assert.deepEqual(policy.preferences({ notifications: false, marketing: false }), { analytics: false, notifications: false, advertising: false, marketing: false });
});
test('directory and settlement projections never expose full private profiles', () => {
  const value = { email: 'a@example.com', name: 'A', photoURL: '/photo', phoneNumber: '+919876543210', fcmToken: 'secret', privacyConsent: true, accountNumber: '123456789012', bankName: 'Bank', upiId: 'a@upi' };
  assert.deepEqual(Object.keys(policy.memberProfile(value)).sort(), ['email', 'name', 'photoURL']);
  const result = policy.settlementProfile(value);
  assert.equal(result.accountNumber, '9012');
  for (const key of ['phoneNumber', 'fcmToken', 'privacyConsent', 'consentPreferences']) assert.equal(key in result, false);
});
test('erasure replaces identities in split arrays and map keys without changing amounts', () => {
  const expense = { amount: 100, paidBy: 'a@example.com', splitWith: ['a@example.com', 'b@example.com'], splitValues: { 'a@example.com': 45, 'b@example.com': 55 }, note: 'a@example.com paid' };
  const result = policy.replaceIdentity(expense, ['a@example.com'], 'deleted');
  assert.equal(result.amount, 100); assert.equal(result.paidBy, 'deleted');
  assert.deepEqual(result.splitValues, { deleted: 45, 'b@example.com': 55 });
  assert.deepEqual(result.splitWith, ['deleted', 'b@example.com']);
  assert.equal(expense.paidBy, 'a@example.com');
});
