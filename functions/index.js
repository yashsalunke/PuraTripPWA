const functions = require('firebase-functions');
const admin = require('firebase-admin');
admin.initializeApp();

// Helper function to send notification to users
async function sendNotificationToUsers(userEmails, title, body, data = {}) {
  const tokens = [];

  for (const email of userEmails) {
    // Find user by email and get their FCM token
    const usersSnapshot = await admin.firestore()
      .collection('users')
      .where('email', '==', email)
      .get();
    
    usersSnapshot.forEach(doc => {
      const userData = doc.data();
      if (userData.fcmToken && userData.notificationsEnabled !== false) {
        tokens.push(userData.fcmToken);
      }
    });
  }

  if (tokens.length > 0) {
    const message = {
      notification: {
        title: title,
        body: body,
      },
      data: data,
      tokens: tokens,
    };

    try {
      const response = await admin.messaging().sendMulticast(message);
      return response;
    } catch (error) {
      // Error sending notifications
    }
  } else {
    // No FCM tokens found
  }
}

// Update trip totals when expenses change
exports.updateTripTotals = functions.firestore
  .document('trips/{tripId}/expenses/{expenseId}')
  .onWrite(async (change, context) => {
    const tripId = context.params.tripId;
    const tripRef = admin.firestore().doc(`trips/${tripId}`);

    // Get all expenses
    const expensesSnapshot = await admin.firestore()
      .collection(`trips/${tripId}/expenses`)
      .get();

    let totalAmount = 0;
    let expenseCount = 0;

    expensesSnapshot.forEach(doc => {
      const data = doc.data();
      totalAmount += data.amount || 0;
      expenseCount++;
    });

    // Update trip document
    await tripRef.update({
      totalAmount,
      expenseCount
    });
  });

// Send notification when expense is added
exports.notifyExpenseAdded = functions.firestore
  .document('trips/{tripId}/expenses/{expenseId}')
  .onCreate(async (snap, context) => {
    const tripId = context.params.tripId;
    const expenseData = snap.data();

    // Get trip details
    const tripDoc = await admin.firestore().doc(`trips/${tripId}`).get();
    const tripData = tripDoc.data();

    if (!tripData) {
      return;
    }

    // Get all users in the trip except the one who added the expense
    const notifyUsers = tripData.users.filter(email => email !== expenseData.paidBy);

    const title = 'New Expense Added';
    const body = `${expenseData.paidBy} added a $${expenseData.amount} expense: ${expenseData.description}`;

    await sendNotificationToUsers(notifyUsers, title, body, {
      type: 'expense_added',
      tripId: tripId,
      expenseId: snap.id
    });
  });

// Send notification when expense is updated
exports.notifyExpenseUpdated = functions.firestore
  .document('trips/{tripId}/expenses/{expenseId}')
  .onUpdate(async (change, context) => {
    const tripId = context.params.tripId;
    const newData = change.after.data();
    const oldData = change.before.data();

    // Only notify if amount or description changed
    if (newData.amount === oldData.amount && newData.description === oldData.description) {
      return;
    }

    // Get trip details
    const tripDoc = await admin.firestore().doc(`trips/${tripId}`).get();
    const tripData = tripDoc.data();

    if (!tripData) return;

    // Get all users in the trip except the one who updated the expense
    const notifyUsers = tripData.users.filter(email => email !== newData.paidBy);

    const title = 'Expense Updated';
    const body = `${newData.paidBy} updated expense: ${newData.description} ($${newData.amount})`;

    await sendNotificationToUsers(notifyUsers, title, body, {
      type: 'expense_updated',
      tripId: tripId,
      expenseId: change.after.id
    });
  });

// Send notification when photo is added
exports.notifyPhotoAdded = functions.firestore
  .document('trips/{tripId}/photos/{photoId}')
  .onCreate(async (snap, context) => {
    const tripId = context.params.tripId;
    const photoData = snap.data();

    // Get trip details
    const tripDoc = await admin.firestore().doc(`trips/${tripId}`).get();
    const tripData = tripDoc.data();

    if (!tripData) return;

    // Get all users in the trip except the one who uploaded the photo
    const notifyUsers = tripData.users.filter(email => email !== photoData.uploadedBy);

    const title = 'New Photo Added';
    const body = `${photoData.uploadedBy} added a new photo to ${tripData.name}`;

    await sendNotificationToUsers(notifyUsers, title, body, {
      type: 'photo_added',
      tripId: tripId,
      photoId: snap.id
    });
  });

// Send notification when trip name is changed
exports.notifyTripNameChanged = functions.firestore
  .document('trips/{tripId}')
  .onUpdate(async (change, context) => {
    const tripId = context.params.tripId;
    const newData = change.after.data();
    const oldData = change.before.data();

    // Only notify if name changed
    if (newData.name === oldData.name) return;

    const notifyUsers = newData.users;

    const title = 'Trip Name Changed';
    const body = `Trip "${oldData.name}" is now called "${newData.name}"`;

    await sendNotificationToUsers(notifyUsers, title, body, {
      type: 'trip_name_changed',
      tripId: tripId
    });
  });

// Send notification when user is added to trip
exports.notifyUserAddedToTrip = functions.firestore
  .document('trips/{tripId}')
  .onUpdate(async (change, context) => {
    const tripId = context.params.tripId;
    const newData = change.after.data();
    const oldData = change.before.data();

    // Check if users array changed
    const oldUsers = oldData.users || [];
    const newUsers = newData.users || [];

    if (oldUsers.length >= newUsers.length) return; // Only notify on additions

    // Find newly added users
    const addedUsers = newUsers.filter(email => !oldUsers.includes(email));

    if (addedUsers.length === 0) return;

    // Notify existing users about new member
    const existingUsers = oldUsers;
    const title = 'New Member Joined';
    const body = `${addedUsers.join(', ')} joined ${newData.name}`;

    await sendNotificationToUsers(existingUsers, title, body, {
      type: 'user_joined',
      tripId: tripId,
      addedUsers: JSON.stringify(addedUsers)
    });

    // Notify new users that they were added
    const addedTitle = 'Added to Trip';
    const addedBody = `You were added to trip "${newData.name}"`;

    await sendNotificationToUsers(addedUsers, addedTitle, addedBody, {
      type: 'added_to_trip',
      tripId: tripId
    });
  });

// Send notification when payment is made (debt settled)
exports.notifyPaymentMade = functions.firestore
  .document('trips/{tripId}/payments/{paymentId}')
  .onCreate(async (snap, context) => {
    const tripId = context.params.tripId;
    const paymentData = snap.data();

    // Get trip details
    const tripDoc = await admin.firestore().doc(`trips/${tripId}`).get();
    const tripData = tripDoc.data();

    if (!tripData) return;

    // Notify the recipient that their debt was settled
    const notifyUsers = [paymentData.toUser];
    const title = 'Debt Settled';
    const body = `${paymentData.fromUser} paid you $${paymentData.amount}`;

    await sendNotificationToUsers(notifyUsers, title, body, {
      type: 'debt_settled',
      tripId: tripId,
      paymentId: snap.id,
      amount: paymentData.amount.toString()
    });
  });

// Send notification when trip plan is updated
exports.notifyTripPlanChanged = functions.firestore
  .document('trips/{tripId}')
  .onUpdate(async (change, context) => {
    const tripId = context.params.tripId;
    const newData = change.after.data();
    const oldData = change.before.data();

    // Only notify if planner content changed
    if (newData.planner === oldData.planner) return;

    const notifyUsers = newData.users;
    const title = 'Trip Plan Updated';
    const body = `The plan for ${newData.name} has been updated`;

    await sendNotificationToUsers(notifyUsers, title, body, {
      type: 'trip_plan_changed',
      tripId: tripId
    });
  });

// Migration function to standardize isActive field
exports.migrateTripActiveField = functions.https.onCall(async (data, context) => {
  // Only allow authenticated users or admin
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'User must be authenticated');
  }

  const tripsRef = admin.firestore().collection('trips');
  const snapshot = await tripsRef.get();

  const batch = admin.firestore().batch();
  let updatedCount = 0;

  snapshot.forEach(doc => {
    const data = doc.data();
    const updateData = {};

    if (data.hasOwnProperty('active') && !data.hasOwnProperty('isActive')) {
      updateData.isActive = data.active;
      updateData.active = admin.firestore.FieldValue.delete();
      batch.update(doc.ref, updateData);
      updatedCount++;
    } else if (data.hasOwnProperty('isactive') && !data.hasOwnProperty('isActive')) {
      updateData.isActive = data.isactive;
      updateData.isactive = admin.firestore.FieldValue.delete();
      batch.update(doc.ref, updateData);
      updatedCount++;
    }
    // If already has isActive, do nothing
  });

  await batch.commit();
  return { updatedCount };
});