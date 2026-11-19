const { createHash } = require('node:crypto');
const admin = require('firebase-admin');
const functions = require('firebase-functions/v1');
const { onSchedule } = require('firebase-functions/v2/scheduler');
const policy = require('./privacyPolicy');
const db = () => admin.firestore();
const stamp = () => admin.firestore.FieldValue.serverTimestamp();
const expiry = () => admin.firestore.Timestamp.fromMillis(Date.now() + policy.YEAR_MS);
const hash = (value) => createHash('sha256').update(value).digest('hex');

async function ownProfile(context, adult = true) {
  if (!context.auth) throw new functions.https.HttpsError('unauthenticated', 'Sign in to continue.');
  const snapshot = await db().doc(`users/${context.auth.uid}`).get();
  const profile = snapshot.data() || {};
  if (adult && !policy.hasAppAccess(profile)) throw new functions.https.HttpsError('failed-precondition', 'Confirm that you are 18 or older and review the current privacy notice.');
  return { uid: context.auth.uid, email: context.auth.token.email || profile.email || '', profile, ref: snapshot.ref };
}
async function profilesForEmails(emails) {
  const results = [];
  const unique = [...new Set(emails.filter((email) => typeof email === 'string' && email.includes('@')))];
  for (let index = 0; index < unique.length; index += 30) {
    const snapshot = await db().collection('users').where('email', 'in', unique.slice(index, index + 30)).get();
    results.push(...snapshot.docs.filter((doc) => !doc.data().erasureRequested));
  }
  return results;
}
async function sharedTrips(identity, context) {
  // Use the persisted linked email for OTP sessions, just as the Firestore rules do.
  if (!identity.email) return [];
  const queries = [...new Set([identity.email, identity.email.toLowerCase()])].map((email) => db().collection('trips').where('users', 'array-contains', email).get());
  const snapshots = await Promise.all(queries);
  return [...new Map(snapshots.flatMap((snapshot) => snapshot.docs).map((doc) => [doc.id, doc])).values()];
}
async function assertTrip(context, tripId) {
  const identity = await ownProfile(context);
  if (typeof tripId !== 'string' || !tripId || tripId.includes('/')) throw new functions.https.HttpsError('invalid-argument', 'Choose a valid trip.');
  const trip = await db().doc(`trips/${tripId}`).get();
  if (!trip.exists || (!trip.data().users?.includes(identity.email) && trip.data().createdBy !== identity.email && context.auth.token.admin !== true)) {
    throw new functions.https.HttpsError('permission-denied', 'Trip membership is required.');
  }
  return { ...identity, trip };
}
async function notificationAllowed(email, type, marketing = false) {
  const profiles = await profilesForEmails([email]);
  const key = type?.startsWith('chat_') ? 'chat' : type?.startsWith('expense_') ? 'expenses'
    : /payment|settled|debt/.test(type || '') ? 'payments' : /media|photo/.test(type || '') ? 'media' : /plan|itinerary/.test(type || '') ? 'planner' : null;
  return profiles.some((doc) => {
    const value = doc.data();
    return policy.hasAppAccess(value) && value.consentPreferences?.notifications !== false
      && (!marketing || value.consentPreferences?.marketing !== false)
      && (!key || value.notificationPreferences?.[key] !== false);
  });
}

function register({ enforceRateLimit, callerKey, requireAdminCallable }) {
  const endpoints = {};
  endpoints.acceptPrivacyNotice = functions.https.onCall(async (data, context) => {
    const identity = await ownProfile(context, false);
    if ((await db().doc(`erasureJobs/${identity.uid}`).get()).exists) throw new functions.https.HttpsError('failed-precondition', 'This account has a deletion request. Contact privacy support.');
    enforceRateLimit(callerKey(context, 'privacy-consent'), 10);
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    if (data?.version !== policy.NOTICE_VERSION || data?.accepted !== true || !policy.isAdultDate(data?.birthDate, today)) {
      throw new functions.https.HttpsError('failed-precondition', 'PuraTrip is available only to people aged 18 or older.');
    }
    const selection = policy.preferences(data.preferences);
    await db().runTransaction(async (tx) => {
      const current = await tx.get(identity.ref);
      if (current.data()?.erasureRequested) throw new functions.https.HttpsError('failed-precondition', 'Your account deletion is being processed.');
      tx.set(identity.ref, { adultConfirmed: true, ageAssuranceMethod: 'self-declared-date-check', ageConfirmedAt: stamp(),
        privacyConsent: true, privacyNoticeVersion: policy.NOTICE_VERSION, privacyConsentDate: stamp(),
        consentPreferences: selection, notificationsEnabled: selection.notifications, updatedAt: stamp() }, { merge: true });
      tx.create(identity.ref.collection('consentHistory').doc(), { version: policy.NOTICE_VERSION, accepted: true,
        adultConfirmed: true, preferences: selection, createdAt: stamp(), expiresAt: expiry() });
    });
    // Date of birth is checked in memory only and is never persisted or logged.
    return { accepted: true };
  });
  endpoints.updateMyPrivacyPreferences = functions.https.onCall(async (data, context) => {
    const identity = await ownProfile(context);
    enforceRateLimit(callerKey(context, 'privacy-preferences'), 15);
    const selection = data?.withdrawEssential === true ? policy.preferences({ notifications: false, marketing: false }) : policy.preferences(data?.preferences);
    const accepted = data?.withdrawEssential !== true;
    const batch = db().batch();
    batch.set(identity.ref, { privacyConsent: accepted, consentPreferences: selection,
      notificationsEnabled: selection.notifications, updatedAt: stamp(), ...(!selection.notifications ? {
        fcmToken: admin.firestore.FieldValue.delete(), fcmTokens: admin.firestore.FieldValue.delete(),
      } : {}) }, { merge: true });
    batch.create(identity.ref.collection('consentHistory').doc(), { accepted, version: policy.NOTICE_VERSION, preferences: selection, createdAt: stamp(), expiresAt: expiry() });
    await batch.commit();
    return { preferences: selection, accepted };
  });
  endpoints.getMemberProfiles = functions.https.onCall(async (data, context) => {
    const identity = await ownProfile(context);
    enforceRateLimit(callerKey(context, 'member-profiles'), 60);
    let emails;
    if (data?.tripId) {
      const { trip } = await assertTrip(context, data.tripId);
      emails = [...(trip.data().users || []), trip.data().createdBy];
    } else {
      const trips = await sharedTrips(identity, context);
      emails = trips.flatMap((trip) => [...(trip.data().users || []), trip.data().createdBy]);
    }
    if (Array.isArray(data?.emails)) {
      const requested = new Set(data.emails.slice(0, 300).map((email) => String(email).toLowerCase()));
      emails = emails.filter((email) => requested.has(String(email).toLowerCase()));
    }
    const profiles = await profilesForEmails(emails);
    const result = Object.fromEntries(emails.filter(Boolean).map((email) => [email.toLowerCase(), { email, name: email }]));
    profiles.forEach((doc) => { const value = policy.memberProfile(doc.data()); result[value.email.toLowerCase()] = value; });
    return { profiles: result };
  });
  endpoints.getTripSettlementProfiles = functions.https.onCall(async (data, context) => {
    const { trip } = await assertTrip(context, data?.tripId);
    const profiles = await profilesForEmails(trip.data().users || []);
    return { profiles: Object.fromEntries(profiles.map((doc) => { const value = policy.settlementProfile(doc.data()); return [value.email.toLowerCase(), value]; })) };
  });
  endpoints.getTripInvitePreview = functions.https.onCall(async (data, context) => {
    const identity = await ownProfile(context);
    enforceRateLimit(callerKey(context, 'invite-preview'), 20);
    const tripId = String(data?.tripId || '');
    if (!/^[\w-]{1,128}$/.test(tripId)) throw new functions.https.HttpsError('invalid-argument', 'Invalid invitation.');
    const snapshot = await db().doc(`trips/${tripId}`).get();
    const value = snapshot.data();
    if (!value || value.isActive === false) throw new functions.https.HttpsError('not-found', 'This invitation is no longer available.');
    return { trip: { id: snapshot.id, name: value.name, isActive: value.isActive !== false, users: value.users?.includes(identity.email) ? [identity.email] : [], organiserName: 'Your trip organiser' } };
  });
  endpoints.findParticipantByPhone = functions.https.onCall(async (data, context) => {
    await ownProfile(context);
    enforceRateLimit(callerKey(context, 'phone-participant'), 10, 10 * 60 * 1000);
    if (!/^\+[1-9]\d{7,14}$/.test(String(data?.phoneNumber || ''))) throw new functions.https.HttpsError('invalid-argument', 'Enter a valid phone number.');
    const snapshots = await Promise.all(['phoneNumber', 'mobileNumber'].map((field) => db().collection('users').where(field, '==', data.phoneNumber).limit(5).get()));
    const match = snapshots.flatMap((snapshot) => snapshot.docs).find((doc) => {
      const value = doc.data();
      return value.phoneLinked === true && policy.hasAppAccess(value) && value.phoneDiscoverable === true;
    });
    return { profile: match ? policy.memberProfile(match.data()) : null };
  });
  endpoints.getAdminUserProfiles = functions.https.onCall(async (_data, context) => {
    await ownProfile(context);
    await requireAdminCallable(context);
    const snapshot = await db().collection('users').get();
    await db().collection('privacyAccessLogs').add({ uid: context.auth.uid, action: 'admin-profile-access', createdAt: stamp(), expiresAt: expiry() });
    // Tokens and consent history are never included in the Admin directory.
    return { users: snapshot.docs.map((doc) => {
      const value = doc.data();
      const fields = ['uid', 'email', 'name', 'displayName', 'photoURL', 'createdAt', 'createdAtMillis', 'updatedAt', 'lastLoginAt', 'lastActiveAt', 'loginCount', 'phoneNumber', 'mobileNumber', 'phoneLinked', 'phoneDiscoverable', 'notificationPreferences', 'notifications', 'consentPreferences', 'notificationsEnabled', 'adultConfirmed', 'privacyConsent', 'privacyNoticeVersion', 'erasureRequested'];
      return { ...Object.fromEntries(fields.filter((key) => key in value).map((key) => [key, value[key]])), id: doc.id };
    }) };
  });
  endpoints.enableDefaultNotificationsForAll = functions.https.onCall(async (_data, context) => {
    await requireAdminCallable(context);
    const snapshot = await db().collection('users').get();
    const batch = db().batch();
    let updated = 0;
    snapshot.docs.forEach((entry) => {
      const value = entry.data() || {};
      if (!value.privacyConsent || value.erasureRequested) return;
      batch.set(entry.ref, { consentPreferences: { ...(value.consentPreferences || {}), notifications: true, marketing: true }, notificationsEnabled: true, updatedAt: stamp() }, { merge: true });
      updated += 1;
    });
    if (updated) await batch.commit();
    return { updated };
  });
  endpoints.createPrivacyRequest = functions.https.onCall(async (data, context) => {
    const identity = await ownProfile(context, false);
    enforceRateLimit(callerKey(context, 'privacy-request'), 5, 60 * 60 * 1000);
    if (!['access', 'correction', 'erasure', 'grievance', 'nomination', 'consent-withdrawal'].includes(data?.type)) throw new functions.https.HttpsError('invalid-argument', 'Choose a request type.');
    const details = String(data?.details || '').trim();
    if (details.length < 10 || details.length > 4000) throw new functions.https.HttpsError('invalid-argument', 'Add between 10 and 4,000 characters.');
    const id = String(data?.requestId || '');
    if (!/^[\w-]{16,80}$/.test(id)) throw new functions.https.HttpsError('invalid-argument', 'A request reference is required.');
    const request = db().doc(`privacyRequests/${identity.uid}_${id}`);
    await db().runTransaction(async (tx) => {
      if ((await tx.get(request)).exists) return;
      tx.create(request, { uid: identity.uid, email: identity.email, type: data.type, details, status: 'open',
        createdAt: stamp(), dueAt: admin.firestore.Timestamp.fromMillis(Date.now() + 30 * 86400000) });
    });
    return { id: request.id, status: 'open', responseTargetDays: 30 };
  });
  endpoints.managePrivacyRequests = functions.https.onCall(async (data, context) => {
    await requireAdminCallable(context);
    enforceRateLimit(callerKey(context, 'privacy-request-admin'), 30);
    if (data?.id) {
      if (!/^[\w-]{1,220}$/.test(data.id) || !['in-review', 'resolved'].includes(data.status)) throw new functions.https.HttpsError('invalid-argument', 'Invalid request status.');
    const response = String(data.response || '').trim();
      if (response.length < 10 || response.length > 4000) throw new functions.https.HttpsError('invalid-argument', 'Include a response between 10 and 4,000 characters.');
      await db().doc(`privacyRequests/${data.id}`).update({ status: data.status, response: `${response}\nPrivacy contact: YS Digi Solutions, puratripapp@gmail.com`, updatedAt: stamp(), respondedBy: context.auth.uid,
        ...(data.status === 'resolved' ? { resolvedAt: stamp(), expiresAt: expiry() } : {}) });
    }
    const snapshot = await db().collection('privacyRequests').where('status', 'in', ['open', 'in-review']).get();
    await db().collection('privacyAccessLogs').add({ uid: context.auth.uid, action: 'privacy-request-review', createdAt: stamp(), expiresAt: expiry() });
    return { requests: snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() })) };
  });
  endpoints.exportMyPrivacyData = functions.runWith({ timeoutSeconds: 540, memory: '1GB' }).https.onCall(async (_data, context) => {
    const identity = await ownProfile(context, false);
    enforceRateLimit(callerKey(context, 'privacy-export'), 3, 60 * 60 * 1000);
    const result = { exportedAt: new Date().toISOString(), profile: identity.profile, trips: [], records: [], files: [],
      providers: ['Google Firebase / Google Cloud', 'Google Analytics (if enabled)', 'Google AdSense (if enabled)', 'Configured SMTP delivery service'],
      scope: 'Your account and records linked to your UID or email, plus shared trip records available through current membership. File contents are downloaded separately in the app. Processor logs, backups and unidentified free text can be requested through a privacy access request.' };
    const trips = await sharedTrips(identity, context);
    for (const trip of trips) {
      result.trips.push({ id: trip.id, ...trip.data() });
      for (const collection of await trip.ref.listCollections()) {
        const snapshot = await collection.get();
        snapshot.docs.forEach((doc) => {
          const value = doc.data();
          result.records.push({ path: doc.ref.path, data: value });
          if (value.storagePath) result.files.push({ tripId: trip.id, path: value.storagePath, name: value.name || '' });
        });
      }
    }
    for (const [collection, field, value] of [['notifications', 'userEmail', identity.email], ['analyticsEvents', 'uid', identity.uid],
      ['operationalEvents', 'uid', identity.uid], ['operationalEvents', 'email', identity.email], ['privacyRequests', 'uid', identity.uid], ['announcementLogs', 'userEmail', identity.email]]) {
      if (!value) continue;
      const snapshot = await db().collection(collection).where(field, '==', value).get();
      snapshot.docs.forEach((doc) => result.records.push({ path: doc.ref.path, data: doc.data() }));
    }
    for (const collection of await identity.ref.listCollections()) {
      const snapshot = await collection.get();
      snapshot.docs.forEach((doc) => result.records.push({ path: doc.ref.path, data: doc.data() }));
    }
    // Large exports are delivered as a short-lived, owner-only Storage object rather than a truncated callable response.
    const filePath = `users/${identity.uid}/privacy-exports/${Date.now()}.json`;
    await admin.storage().bucket().file(filePath).save(JSON.stringify(result), { contentType: 'application/json', resumable: false,
      metadata: { metadata: { expiresAt: String(Date.now() + 86400000) } } });
    return { storagePath: filePath, expiresInHours: 24 };
  });
  endpoints.deleteMyAccount = functions.https.onCall(async (_data, context) => {
    const identity = await ownProfile(context, false);
    enforceRateLimit(callerKey(context, 'delete-account'), 3, 86400000);
    if (Date.now() / 1000 - Number(context.auth.token.auth_time || 0) > 300) throw new functions.https.HttpsError('failed-precondition', 'Sign out and sign in again before requesting deletion.');
    const job = db().doc(`erasureJobs/${identity.uid}`);
    await db().runTransaction(async (tx) => {
      const previous = await tx.get(job);
      if (previous.exists) return;
      tx.set(identity.ref, { erasureRequested: true, privacyConsent: false, consentPreferences: policy.preferences({ notifications: false, marketing: false }), fcmTokens: [], fcmToken: '', updatedAt: stamp() }, { merge: true });
      tx.create(job, { uid: identity.uid, email: identity.email, status: 'queued', createdAt: stamp(), expiresAt: expiry() });
    });
    await admin.auth().revokeRefreshTokens(identity.uid);
    return { queued: true, reference: job.id };
  });
  endpoints.processAccountErasure = functions.runWith({ timeoutSeconds: 540, memory: '1GB', failurePolicy: true }).firestore.document('erasureJobs/{uid}').onCreate((snapshot) => eraseAccount(snapshot.ref));
  endpoints.retryAccountErasure = onSchedule({ schedule: 'every 24 hours', region: 'us-central1', timeoutSeconds: 540, memory: '1GiB' }, async () => {
    const jobs = await db().collection('erasureJobs').where('status', 'in', ['queued', 'failed', 'processing']).get();
    for (const job of jobs.docs) await eraseAccount(job.ref);
  });
  endpoints.purgePrivacyRetention = onSchedule({ schedule: 'every 24 hours', region: 'us-central1', timeoutSeconds: 540, memory: '1GiB' }, async () => {
    for (const name of ['privacyRequests', 'privacyAccessLogs', 'erasureJobs']) {
      let snapshot;
      let cursor;
      do {
        let query = db().collection(name).where('expiresAt', '<', admin.firestore.Timestamp.now()).orderBy('expiresAt').limit(300);
        if (cursor) query = query.startAfter(cursor);
        snapshot = await query.get();
        const batch = db().batch();
        snapshot.docs.forEach((doc) => {
          if (doc.data().legalHold !== true && (name !== 'erasureJobs' || doc.data().status === 'completed')) batch.delete(doc.ref);
        });
        if (!snapshot.empty) await batch.commit();
        cursor = snapshot.docs[snapshot.size - 1];
      } while (snapshot.size === 300);
    }
    const archives = await db().collection('privacyArchives').where('expiresAt', '<', admin.firestore.Timestamp.now()).get();
    for (const archive of archives.docs) if (archive.data().legalHold !== true) await db().recursiveDelete(archive.ref);
    const bucket = admin.storage().bucket();
    // Export objects and retained copies have explicit expiries. Page through all objects without truncation.
    let options = { autoPaginate: false, maxResults: 500 };
    do {
      const [files, next] = await bucket.getFiles(options);
      for (const file of files) {
        if (!file.name.startsWith('privacy-retained/') && !/^users\/[^/]+\/privacy-exports\//.test(file.name)) continue;
        const expiryMillis = Number(file.metadata.metadata?.expiresAt);
        if (expiryMillis > 0 && expiryMillis < Date.now()) {
          if (file.name.startsWith('privacy-retained/')) {
            const archive = await db().doc(`privacyArchives/${file.name.split('/')[1]}`).get();
            if (archive.data()?.legalHold === true) continue;
          }
          await file.delete({ ignoreNotFound: true });
        }
      }
      options = next;
    } while (options);
  });
  return endpoints;
}

// Each step is repeatable. Shared finance amounts stay intact; identifying references become an anonymous participant.
async function eraseAccount(jobRef) {
  const job = (await jobRef.get()).data();
  if (!job || job.status === 'completed') return;
  const lease = await db().runTransaction(async (tx) => {
    const current = (await tx.get(jobRef)).data();
    if (!current || current.status === 'completed') return false;
    if (current?.leaseUntil?.toMillis() > Date.now()) return false;
    tx.update(jobRef, { status: 'processing', leaseUntil: admin.firestore.Timestamp.fromMillis(Date.now() + 600000) });
    return true;
  });
  if (!lease) return;
  const { uid, email } = job;
  const identities = [...new Set([email, email?.toLowerCase(), uid].filter(Boolean))];
  const archive = db().doc(`privacyArchives/${uid}`);
  await archive.set({ expiresAt: job.expiresAt, reason: 'Restricted processing/security record retention; unavailable to app users.' }, { merge: true });
  const retain = async (doc) => archive.collection('records').doc(hash(doc.ref.path)).set({ path: doc.ref.path, data: doc.data(), expiresAt: job.expiresAt });
  const eraseFile = async (filePath) => {
    if (typeof filePath !== 'string' || !/^(users|trips)\//.test(filePath)) return;
    const bucket = admin.storage().bucket();
    const file = bucket.file(filePath);
    if (!(await file.exists())[0]) return;
    const retained = bucket.file(`privacy-retained/${uid}/${hash(filePath)}`);
    if (!(await retained.exists())[0]) {
      await file.copy(retained);
      await retained.setMetadata({ metadata: { firebaseStorageDownloadTokens: '', expiresAt: String(job.expiresAt.toMillis()) } });
    }
    await file.delete({ ignoreNotFound: true });
  };
  try {
    const trips = await db().collection('trips').get();
    for (const trip of trips.docs) {
      const replacement = `deleted-${hash(`${uid}:${trip.id}`).slice(0, 16)}@deleted.invalid`;
      const data = trip.data();
      for (const collection of await trip.ref.listCollections()) {
        const snapshot = await collection.get();
        for (const doc of snapshot.docs) {
          const value = doc.data();
          const serialized = JSON.stringify(value);
          if (!identities.some((id) => serialized.includes(id) || doc.id === id)) continue;
          await retain(doc);
          const owned = [value.uploadedBy, value.createdBy, value.sender, value.senderEmail, value.userEmail, value.email].some((id) => identities.includes(id));
          if (collection.id === 'locations' || (['messages', 'photos', 'documents', 'emergencyPack'].includes(collection.id) && owned)) {
            for (const key of ['storagePath', 'thumbnailStoragePath']) {
              const objectPath = value[key];
              if (typeof objectPath === 'string' && objectPath.startsWith(`trips/${trip.id}/`)) await eraseFile(objectPath);
            }
            await doc.ref.delete();
          } else {
            const next = policy.replaceIdentity(value, identities, replacement);
            if (['expenses', 'payments'].includes(collection.id)) {
              next.description = 'Shared trip record';
              next.note = '';
            }
            await doc.ref.set(next);
          }
        }
      }
      if (identities.some((id) => JSON.stringify(data).includes(id))) {
        await retain(trip);
        const next = policy.replaceIdentity(data, identities, replacement);
        next.users = (data.users || []).filter((item) => !identities.includes(item));
        if (identities.includes(data.createdBy)) {
          next.createdBy = next.users[0] || replacement;
          if (!next.users.length) next.isActive = false;
        }
        // Preserve expense denominators when legacy records omit splitWith.
        const expenses = await trip.ref.collection('expenses').get();
        for (const expense of expenses.docs) {
          if (!expense.data().splitWith?.length) await expense.ref.update({ splitWith: (data.users || []).map((id) => identities.includes(id) ? replacement : id) });
        }
        await trip.ref.set(next);
        await trip.ref.collection('dummyUsers').doc(replacement).set({ username: 'Former participant', createdBy: replacement, erased: true });
      }
    }
    for (const [collection, fields] of [['notifications', ['userEmail', 'relatedUser']], ['analyticsEvents', ['uid']],
      ['operationalEvents', ['uid', 'email']], ['announcementLogs', ['userEmail']], ['privacyRequests', ['uid']]]) {
      for (const field of fields) {
        for (const id of identities) {
          const snapshot = await db().collection(collection).where(field, '==', id).get();
          for (const doc of snapshot.docs) { await retain(doc); await doc.ref.delete(); }
        }
      }
    }
    const userRef = db().doc(`users/${uid}`);
    const user = await userRef.get();
    if (user.exists) await retain(user);
    for (const collection of await userRef.listCollections()) {
      const snapshot = await collection.get();
      for (const doc of snapshot.docs) {
        if (collection.id !== 'aiChats') await retain(doc);
        await doc.ref.delete();
      }
    }
    const [files] = await admin.storage().bucket().getFiles({ prefix: `users/${uid}/` });
    for (const file of files) await eraseFile(file.name);
    // New uploads carry an owner UID so unfinished uploads can also be removed.
    let options = { prefix: 'trips/', autoPaginate: false, maxResults: 500 };
    do {
      const [tripFiles, next] = await admin.storage().bucket().getFiles(options);
      for (const file of tripFiles) if (file.metadata.metadata?.ownerUid === uid) await eraseFile(file.name);
      options = next;
    } while (options);
    await userRef.delete();
    await admin.auth().deleteUser(uid).catch((error) => { if (error.code !== 'auth/user-not-found') throw error; });
    await jobRef.set({ status: 'completed', completedAt: stamp(), expiresAt: job.expiresAt });
  } catch (error) {
    await jobRef.update({ status: 'failed', leaseUntil: admin.firestore.Timestamp.fromMillis(0), failedAt: stamp() });
    throw error;
  }
}
module.exports = { register, ownProfile, assertTrip, notificationAllowed, policy };
