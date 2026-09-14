const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '..', 'functions', 'index.js'), 'utf8');

test('every persisted email notification has an independent push trigger', () => {
  assert.match(source, /exports\.emailNotificationCreated[\s\S]*?document\('notifications\/\{notificationId\}'\)/);
  assert.match(source, /exports\.pushNotificationCreated[\s\S]*?document\('notifications\/\{notificationId\}'\)[\s\S]*?sendNotificationToUsers\(\s*\[notification\.userEmail\]/);
});

test('legacy event push triggers are removed to prevent duplicate pushes', () => {
  for (const name of [
    'notifyExpenseAdded', 'notifyExpenseUpdated', 'notifyTripNameChanged',
    'notifyUserAddedToTrip', 'notifyPaymentMade', 'notifyTripPlanChanged',
    'pushMediaNotificationCreated',
  ]) {
    assert.doesNotMatch(source, new RegExp(`exports\\.${name}\\s*=`));
  }
});

test('admin email broadcasts also send a matching push', () => {
  assert.match(source, /type: 'admin_broadcast'/);
});
