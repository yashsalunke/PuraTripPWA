// Use v1 compatibility layer for existing function styles while upgrading `firebase-functions` package
const functions = require('firebase-functions/v1');
const { defineJsonSecret } = require('firebase-functions/params');
const admin = require('firebase-admin');
const nodemailer = require('nodemailer');
admin.initializeApp();

const runtimeConfigSecret = defineJsonSecret('RUNTIME_CONFIG');
let cachedMailTransport = null;

function getRuntimeConfig() {
  try {
    return runtimeConfigSecret.value() || {};
  } catch (error) {
    return {};
  }
}

function getConfigValue(section, key, envName) {
  const runtimeConfig = getRuntimeConfig();
  return (runtimeConfig[section] && runtimeConfig[section][key]) || process.env[envName];
}

function getEmailSettings() {
  const host = getConfigValue('smtp', 'host', 'SMTP_HOST');
  const port = Number(getConfigValue('smtp', 'port', 'SMTP_PORT') || 587);
  const user = getConfigValue('smtp', 'user', 'SMTP_USER');
  const pass = getConfigValue('smtp', 'pass', 'SMTP_PASS');
  const from = getConfigValue('smtp', 'from', 'SMTP_FROM') || user;
  const secureConfig = getConfigValue('smtp', 'secure', 'SMTP_SECURE');
  const secure = secureConfig ? secureConfig === 'true' : port === 465;

  if (!host || !user || !pass || !from) {
    return null;
  }

  return { host, port, user, pass, from, secure };
}

function getMailTransport() {
  if (cachedMailTransport) {
    return cachedMailTransport;
  }

  const settings = getEmailSettings();
  if (!settings) {
    return null;
  }

  cachedMailTransport = nodemailer.createTransport({
    host: settings.host,
    port: settings.port,
    secure: settings.secure,
    auth: {
      user: settings.user,
      pass: settings.pass,
    },
  });

  return cachedMailTransport;
}

function escapeHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function getTripUrl(tripId) {
  const baseUrl = getConfigValue('app', 'base_url', 'APP_BASE_URL');
  if (!baseUrl || !tripId) {
    return null;
  }

  return `${baseUrl.replace(/\/$/, '')}/trip/${encodeURIComponent(tripId)}`;
}

async function sendNotificationEmail(userEmail, title, message, data = {}) {
  const transport = getMailTransport();
  const settings = getEmailSettings();

  if (!transport || !settings) {
    console.warn('Skipping notification email because SMTP is not configured.');
    return;
  }

  const tripUrl = getTripUrl(data.tripId);
  const safeTitle = escapeHtml(title || 'PuraTrip notification');
  const safeMessage = escapeHtml(message || '');
  const text = [
    title || 'PuraTrip notification',
    '',
    message || '',
    tripUrl ? `Open trip: ${tripUrl}` : '',
  ].filter(Boolean).join('\n');

  const html = `
    <div style="font-family: Arial, sans-serif; color: #1f2937; line-height: 1.5;">
      <h2 style="color: #1976d2; margin: 0 0 12px;">${safeTitle}</h2>
      <p style="margin: 0 0 16px;">${safeMessage}</p>
      ${tripUrl ? `<p style="margin: 0 0 16px;"><a href="${escapeHtml(tripUrl)}" style="color: #1976d2;">Open this trip in PuraTrip</a></p>` : ''}
      <p style="color: #6b7280; font-size: 12px; margin-top: 24px;">You received this because you have a PuraTrip notification.</p>
    </div>
  `;

  await transport.sendMail({
    from: settings.from,
    to: userEmail,
    subject: `[PuraTrip] ${title || 'New notification'}`,
    text,
    html,
  });
}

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

function uniqueEmails(emails) {
  return Array.from(new Set((emails || []).filter(Boolean)));
}

async function getUserLabel(email) {
  if (!email) {
    return 'Someone';
  }

  try {
    const usersSnapshot = await admin.firestore()
      .collection('users')
      .where('email', '==', email)
      .limit(1)
      .get();

    if (!usersSnapshot.empty) {
      const userData = usersSnapshot.docs[0].data() || {};
      const name = userData.name || userData.displayName || email;
      return name && name !== email ? `${name} (${email})` : email;
    }
  } catch (error) {
    console.warn('Failed to fetch user label', email, error);
  }

  return email;
}

async function getUserLabels(emails) {
  const labels = {};
  await Promise.all(uniqueEmails(emails).map(async (email) => {
    labels[email] = await getUserLabel(email);
  }));
  return labels;
}

// Send an email whenever an in-app notification document is created
exports.emailNotificationCreated = functions
  .runWith({ secrets: [runtimeConfigSecret] })
  .firestore
  .document('notifications/{notificationId}')
  .onCreate(async (snap) => {
    const notification = snap.data() || {};
    const userEmail = notification.userEmail;

    if (!userEmail) {
      console.warn('Skipping notification email because userEmail is missing.');
      return;
    }

    try {
      await sendNotificationEmail(
        userEmail,
        notification.title || 'PuraTrip notification',
        notification.message || '',
        {
          tripId: notification.tripId,
          type: notification.type,
          notificationId: snap.id,
        }
      );
    } catch (error) {
      console.error('Failed to send notification email', error);
    }
  });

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

    // Notify only users involved in this expense: payer and split participants.
    const involvedUsers = uniqueEmails([expenseData.paidBy, ...(expenseData.splitWith || [])]);
    const notifyUsers = involvedUsers.filter(email => email !== expenseData.paidBy);

    const labels = await getUserLabels(involvedUsers);
    const title = 'New Expense Added';
    const body = `${labels[expenseData.paidBy] || expenseData.paidBy} added a $${expenseData.amount} expense: ${expenseData.description}`;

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

    // Notify only users involved in this expense: payer and split participants.
    const involvedUsers = uniqueEmails([newData.paidBy, ...(newData.splitWith || [])]);
    const notifyUsers = involvedUsers.filter(email => email !== newData.paidBy);

    const labels = await getUserLabels(involvedUsers);
    const title = 'Expense Updated';
    const body = `${labels[newData.paidBy] || newData.paidBy} updated expense: ${newData.description} ($${newData.amount})`;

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

    // Increment trip photoCount atomically
    try {
      await admin.firestore().doc(`trips/${tripId}`).update({ photoCount: admin.firestore.FieldValue.increment(1) });
    } catch (e) {
      // non-fatal: log and continue
      console.warn('Failed to increment trip.photoCount on photo create', e);
    }

    // Get all users in the trip except the one who uploaded the photo
    const notifyUsers = tripData.users.filter(email => email !== photoData.uploadedBy);

    const uploaderLabel = await getUserLabel(photoData.uploadedBy);
    const title = 'New Photo Added';
    const body = `${uploaderLabel} added a new photo to ${tripData.name}`;

    await sendNotificationToUsers(notifyUsers, title, body, {
      type: 'photo_added',
      tripId: tripId,
      photoId: snap.id
    });
  });

// Decrement trip photoCount when a photo is deleted (clamped to zero)
exports.updatePhotoCountOnDelete = functions.firestore
  .document('trips/{tripId}/photos/{photoId}')
  .onDelete(async (snap, context) => {
    const tripId = context.params.tripId;
    const tripRef = admin.firestore().doc(`trips/${tripId}`);

    try {
      await admin.firestore().runTransaction(async (tx) => {
        const tripSnap = await tx.get(tripRef);
        if (!tripSnap.exists) return;
        const current = tripSnap.data().photoCount || 0;
        const next = Math.max(0, current - 1);
        tx.update(tripRef, { photoCount: next });
      });
    } catch (e) {
      console.warn('Failed to decrement trip.photoCount on photo delete', e);
    }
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
    const labels = await getUserLabels(addedUsers);
    const addedUserLabels = addedUsers.map(email => labels[email] || email).join(', ');
    const title = 'New Member Joined';
    const body = `${addedUserLabels} joined ${newData.name}`;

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

    // Notify only users involved in this payment.
    const notifyUsers = uniqueEmails([paymentData.fromUser, paymentData.toUser]);
    const labels = await getUserLabels(notifyUsers);
    const title = 'Debt Settled';
    const body = `${labels[paymentData.fromUser] || paymentData.fromUser} paid ${labels[paymentData.toUser] || paymentData.toUser} $${paymentData.amount}`;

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

// Migration: recompute photo counts for all trips
exports.recomputePhotoCounts = functions.https.onCall(async (data, context) => {
  // Only allow authenticated users for safety
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'User must be authenticated');
  }

  const tripsRef = admin.firestore().collection('trips');
  const tripsSnapshot = await tripsRef.get();

  // Note: this may be slow for many trips; run during maintenance window
  const batch = admin.firestore().batch();
  let updated = 0;

  for (const tripDoc of tripsSnapshot.docs) {
    const tripId = tripDoc.id;
    const photosSnap = await admin.firestore().collection(`trips/${tripId}/photos`).get();
    const count = photosSnap.size || 0;
    batch.update(tripDoc.ref, { photoCount: count });
    updated++;
  }

  await batch.commit();
  return { updated };
});

// Migration: recompute expense totals for all trips
exports.recomputeTotals = functions.https.onCall(async (data, context) => {
  // Only allow authenticated users for safety
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'User must be authenticated');
  }

  const tripsRef = admin.firestore().collection('trips');
  const tripsSnapshot = await tripsRef.get();

  // Note: this may be slow for many trips; run during maintenance window
  const batch = admin.firestore().batch();
  let updated = 0;

  for (const tripDoc of tripsSnapshot.docs) {
    const tripId = tripDoc.id;
    const expensesSnap = await admin.firestore().collection(`trips/${tripId}/expenses`).get();
    let totalAmount = 0;
    let expenseCount = 0;
    expensesSnap.forEach((doc) => {
      const d = doc.data() || {};
      totalAmount += d.amount || 0;
      expenseCount++;
    });

    batch.update(tripDoc.ref, { totalAmount, expenseCount });
    updated++;

    // Commit periodically to avoid too-large batches
    if (updated % 400 === 0) {
      await batch.commit();
      // start a new batch
      batch = admin.firestore().batch();
    }
  }

  // There may be remaining operations in the batch
  try {
    await batch.commit();
  } catch (e) {
    // log and continue
    console.warn('Final batch commit failed in recomputeTotals', e);
  }

  return { updated };
});


// HTTPS file download proxy to avoid CORS issues when fetching media from storage
// Usage: GET /download?path=<storage-object-path>&filename=<suggested-filename>&tripId=<optional>
exports.downloadFile = functions.https.onRequest(async (req, res) => {
  // CORS preflight
  const origin = req.get('origin') || '*';
  res.set('Access-Control-Allow-Origin', origin);
  res.set('Access-Control-Allow-Headers', 'Authorization, Content-Type');
  res.set('Access-Control-Allow-Methods', 'GET, OPTIONS');
  if (req.method === 'OPTIONS') {
    res.status(204).send('');
    return;
  }

  if (req.method !== 'GET') {
    res.status(405).send('Method not allowed');
    return;
  }

  const objectPath = req.query.path;
  const filename = req.query.filename || 'download';
  const bucketName = req.query.bucket || null;
  const inferredTripMatch = typeof objectPath === 'string' ? objectPath.match(/^trips\/([^/]+)\//) : null;
  const tripId = req.query.tripId || (inferredTripMatch ? inferredTripMatch[1] : null);

  if (!objectPath || typeof objectPath !== 'string') {
    res.status(400).send('Missing or invalid `path` parameter');
    return;
  }

  try {
    // Authenticate and (optionally) authorize the request
    let uid = null;
    let userEmail = null;
    const authHeader = req.get('Authorization') || req.get('authorization') || '';
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const idToken = authHeader.split('Bearer ')[1];
      try {
        const decoded = await admin.auth().verifyIdToken(idToken);
        uid = decoded.uid;
        userEmail = decoded.email || null;
      } catch (err) {
        // invalid token
        res.status(401).send('Invalid auth token');
        return;
      }
    } else {
      // For now require authentication for downloads
      res.status(401).send('Missing auth token');
      return;
    }

    if (tripId && typeof tripId === 'string') {
      // Verify user belongs to the trip
      const tripDoc = await admin.firestore().doc(`trips/${tripId}`).get();
      if (!tripDoc.exists) {
        res.status(404).send('Trip not found');
        return;
      }
      const tripData = tripDoc.data() || {};
      const users = tripData.users || [];
      if (!users.includes(userEmail)) {
        res.status(403).send('User not authorized to download this file');
        return;
      }
    }

    const bucket = bucketName && typeof bucketName === 'string'
      ? admin.storage().bucket(bucketName)
      : admin.storage().bucket();
    const file = bucket.file(objectPath);

    const [exists] = await file.exists();
    if (!exists) {
      res.status(404).send('File not found');
      return;
    }

    const [meta] = await file.getMetadata();

    // Set headers to force download in browser
    res.set('Content-Type', meta.contentType || 'application/octet-stream');
    // Clean the filename
    const safeFilename = ('' + filename).replace(/["'\\]/g, '_');
    res.set('Content-Disposition', `attachment; filename="${safeFilename}"`);

    // Stream the file
    const stream = file.createReadStream();
    stream.on('error', (err) => {
      console.error('Stream error', err);
      try { res.status(500).send('Failed to stream file'); } catch (e) {}
    });
    stream.pipe(res);
  } catch (err) {
    console.error('downloadFile error', err);
    try { res.status(500).send('Internal error'); } catch (e) {}
  }
});
