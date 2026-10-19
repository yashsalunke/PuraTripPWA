// Trusted-side boundary: validate auth/input here and make triggers idempotent
// because Firebase can retry deliveries.
// Use v1 compatibility layer for existing function styles while upgrading `firebase-functions` package
const functions = require('firebase-functions/v1');
const { onRequest } = require('firebase-functions/v2/https');
const { onSchedule } = require('firebase-functions/v2/scheduler');
const { defineJsonSecret } = require('firebase-functions/params');
const admin = require('firebase-admin');
const nodemailer = require('nodemailer');
const ffmpegPath = require('ffmpeg-static');
const { spawn } = require('node:child_process');
const os = require('node:os');
const path = require('node:path');
const fs = require('node:fs/promises');
admin.initializeApp();

const requestBuckets = new Map();
function enforceRateLimit(key, limit = 30, windowMs = 60 * 1000) {
  const now = Date.now();
  const current = requestBuckets.get(key) || { startedAt: now, count: 0 };
  if (now - current.startedAt >= windowMs) { current.startedAt = now; current.count = 0; }
  current.count += 1;
  requestBuckets.set(key, current);
  if (current.count > limit) throw new functions.https.HttpsError('resource-exhausted', 'Too many requests. Try again later.');
}
function callerKey(context, name) { return `${name}:${context.auth?.uid || 'anonymous'}`; }

// Returns only whether a verified linked phone exists; it never exposes profile data.
exports.checkPhoneLoginEligibility = functions.https.onCall(async (data, context) => {
  const phoneNumber = String(data?.phoneNumber || '').trim();
  if (!/^\+[1-9]\d{7,14}$/.test(phoneNumber)) {
    throw new functions.https.HttpsError('invalid-argument', 'A valid E.164 phone number is required.');
  }

  const requestIp = context.rawRequest?.ip || context.rawRequest?.headers?.['x-forwarded-for'] || 'unknown';
  enforceRateLimit(`phone-login:${String(requestIp).split(',')[0].trim()}`, 12, 10 * 60 * 1000);

  const users = admin.firestore().collection('users');
  const [phoneSnapshot, mobileSnapshot] = await Promise.all([
    users.where('phoneNumber', '==', phoneNumber).limit(10).get(),
    users.where('mobileNumber', '==', phoneNumber).limit(10).get(),
  ]);
  const profiles = [...phoneSnapshot.docs, ...mobileSnapshot.docs];
  const exists = profiles.some((entry) => {
    const profile = entry.data() || {};
    return profile.phoneLinked === true
      && (profile.phoneNumber === phoneNumber || profile.mobileNumber === phoneNumber);
  });

  return { exists };
});

const runtimeConfigSecret = defineJsonSecret('RUNTIME_CONFIG');
let cachedMailTransport = null;
const DEFAULT_APP_BASE_URL = 'https://puratrip.web.app/';
const LEGACY_APP_BASE_URLS = new Set([
  'https://pura-trip-firebase.web.app',
  'https://pura-trip-firebase.web.app/',
]);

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

function getAppBaseUrl() {
  const configuredUrl = String(getConfigValue('app', 'base_url', 'APP_BASE_URL') || '').trim();
  if (!configuredUrl || LEGACY_APP_BASE_URLS.has(configuredUrl)) {
    return DEFAULT_APP_BASE_URL;
  }

  return configuredUrl;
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

function sanitizeRichHtml(html) {
  const input = String(html || '');
  const allowedTags = new Set(['p', 'br', 'strong', 'b', 'em', 'i', 'u', 'ul', 'ol', 'li', 'a', 'h1', 'h2', 'h3', 'blockquote', 'div', 'span']);
  return input
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/\s(?:href|src)\s*=\s*("|')\s*javascript:[\s\S]*?\1/gi, '')
    .replace(/<\/?([a-z0-9]+)(?:\s[^>]*)?>/gi, (match, tagName) => allowedTags.has(String(tagName).toLowerCase()) ? match : '')
    .replace(/<(a)([^>]*)>/gi, (match, tag, attrs) => {
      const hrefMatch = attrs.match(/\shref\s*=\s*("|')([^"']+)\1/i);
      const href = hrefMatch ? hrefMatch[2] : '';
      if (!href || !/^https?:\/\//i.test(href)) {
        return '<a>';
      }
      return `<${tag} href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">`;
    });
}

function renderBroadcastTextBlock(tagName, content) {
  const cleanedContent = String(content || '').trim();
  if (!cleanedContent) return '';

  const textStyle = 'font-family: Arial, sans-serif; color: #1f2937; font-size: 15px; line-height: 24px; font-weight: normal !important;';

  if (tagName === 'h1') {
    return emailRow(cleanedContent, 'padding: 0 0 18px;', 'font-family: Arial, sans-serif; color: #0f172a; font-size: 26px; line-height: 33px; font-weight: 700;');
  }

  if (tagName === 'h2') {
    return emailRow(cleanedContent, 'padding: 22px 0 14px;', 'font-family: Arial, sans-serif; color: #0f172a; font-size: 22px; line-height: 29px; font-weight: 700;');
  }

  if (tagName === 'h3') {
    return emailRow(cleanedContent, 'padding: 18px 0 8px;', 'font-family: Arial, sans-serif; color: #111827; font-size: 17px; line-height: 24px; font-weight: 700;');
  }

  if (tagName === 'blockquote') {
    return `
      <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="border-collapse: collapse;">
        <tr>
          <td style="padding: 12px 0 18px;">
            <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="border-collapse: collapse; background: #f0f9ff; border-left: 4px solid #38bdf8;">
              <tr>
                <td style="padding: 14px 18px; font-family: Arial, sans-serif; color: #164e63; font-size: 15px; line-height: 24px;">${cleanedContent}</td>
              </tr>
            </table>
          </td>
        </tr>
      </table>
    `;
  }

  if (tagName === 'ul' || tagName === 'ol') {
    const items = [];
    const itemPattern = /<li(?:\s[^>]*)?>([\s\S]*?)<\/li>/gi;
    let itemMatch;
    let index = 1;

    while ((itemMatch = itemPattern.exec(cleanedContent)) !== null) {
      const marker = tagName === 'ol' ? `${index}.` : '&bull;';
      items.push(`
        <tr>
          <td valign="top" width="22" style="padding: 0 8px 10px 0; ${textStyle}">${marker}</td>
          <td valign="top" style="padding: 0 0 10px; ${textStyle}"><span style="font-weight: normal !important;">${itemMatch[1].trim()}</span></td>
        </tr>
      `);
      index++;
    }

    if (items.length === 0) return '';

    return `
      <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="border-collapse: collapse;">
        <tr>
          <td style="padding: 0 0 12px;">
            <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="border-collapse: collapse;">
              ${items.join('')}
            </table>
          </td>
        </tr>
      </table>
    `;
  }

  return emailRow(`<span style="font-weight: normal !important;">${cleanedContent}</span>`, 'padding: 0 0 16px;', textStyle);
}

function emailRow(content, cellStyle, textStyle) {
  return `
    <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="border-collapse: collapse;">
      <tr>
        <td style="${cellStyle}">
          <div style="${textStyle}">${content}</div>
        </td>
      </tr>
    </table>
  `;
}

function htmlToText(html) {
  return String(html || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(?:h1|h2|h3)>/gi, '\n\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<\/div>/gi, '\n')
    .replace(/<\/li>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function isValidEmailAddress(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || ''));
}

async function isAdminUserEmail(email) {
  if (!email) return false;

  const normalizedEmail = String(email).trim();
  if (!normalizedEmail) return false;

  const exactMatch = await admin.firestore()
    .collection('admin')
    .where('email', '==', normalizedEmail)
    .limit(1)
    .get();

  if (!exactMatch.empty) return true;

  const lowercaseEmail = normalizedEmail.toLowerCase();
  if (lowercaseEmail === normalizedEmail) return false;

  const lowercaseMatch = await admin.firestore()
    .collection('admin')
    .where('email', '==', lowercaseEmail)
    .limit(1)
    .get();

  return !lowercaseMatch.empty;
}

async function requireAdminCallable(context) {
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'User must be authenticated');
  }
  const email = context.auth.token && context.auth.token.email;
  if (!(await isAdminUserEmail(email))) {
    throw new functions.https.HttpsError('permission-denied', 'Admin access is required');
  }
}

function cleanAnalyticsMetadata(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).slice(0, 12).map(([key, item]) => [
    String(key).slice(0, 40),
    typeof item === 'string' ? item.slice(0, 180) : typeof item === 'number' || typeof item === 'boolean' ? item : String(item).slice(0, 180),
  ]));
}

function cleanOperationalMetadata(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).slice(0, 12).map(([key, item]) => [
    String(key).slice(0, 40),
    typeof item === 'string' ? item.slice(0, 500) : typeof item === 'number' || typeof item === 'boolean' || item === null ? item : String(item).slice(0, 500),
  ]));
}

async function writeOperationalEvent(event) {
  try {
    await admin.firestore().collection('operationalEvents').add({
      source: event.source || 'function',
      severity: event.severity || 'error',
      status: 'open',
      eventType: String(event.eventType || 'unknown').slice(0, 100),
      message: String(event.message || 'Unknown operational event').slice(0, 500),
      tripId: event.tripId ? String(event.tripId).slice(0, 160) : null,
      route: event.route ? String(event.route).slice(0, 180) : null,
      uid: event.uid || null,
      email: event.email ? String(event.email).slice(0, 200) : null,
      metadata: cleanOperationalMetadata(event.metadata),
      occurrenceCount: 1,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
      resolvedAt: null,
      resolvedBy: null,
    });
  } catch (loggingError) {
    console.error('Failed to persist operational event', loggingError);
  }
}

exports.reportClientOperationalEvent = functions.https.onCall(async (data, context) => {
  if (!context.auth) throw new functions.https.HttpsError('unauthenticated', 'Sign in is required');
  enforceRateLimit(callerKey(context, 'operational'), 20);
  const allowedSources = new Set(['frontend', 'upload']);
  const allowedSeverities = new Set(['info', 'warning', 'error', 'critical']);
  const source = allowedSources.has(data?.source) ? data.source : 'frontend';
  const severity = allowedSeverities.has(data?.severity) ? data.severity : 'error';
  const eventType = String(data?.eventType || '').trim();
  const message = String(data?.message || '').trim();
  if (!eventType || !message) throw new functions.https.HttpsError('invalid-argument', 'eventType and message are required');
  await writeOperationalEvent({
    source,
    severity,
    eventType,
    message,
    tripId: data?.tripId,
    route: data?.route,
    uid: context.auth.uid,
    email: context.auth.token.email || null,
    metadata: data?.metadata,
  });
  return { logged: true };
});

exports.getOperationalEvents = functions.https.onCall(async (data, context) => {
  await requireAdminCallable(context);
  const requestedLimit = Number(data?.limit || 100);
  const resultLimit = Math.min(200, Math.max(1, Number.isFinite(requestedLimit) ? Math.floor(requestedLimit) : 100));
  const snapshot = await admin.firestore().collection('operationalEvents').orderBy('createdAt', 'desc').limit(500).get();
  const status = ['open', 'resolved'].includes(data?.status) ? data.status : 'all';
  const source = ['frontend', 'upload', 'function', 'notification'].includes(data?.source) ? data.source : 'all';
  const severity = ['info', 'warning', 'error', 'critical'].includes(data?.severity) ? data.severity : 'all';
  const allEvents = snapshot.docs.map((eventDoc) => ({ id: eventDoc.id, ...eventDoc.data() }));
  const filtered = allEvents.filter((event) => (
    (status === 'all' || event.status === status)
    && (source === 'all' || event.source === source)
    && (severity === 'all' || event.severity === severity)
  ));
  return {
    totalCount: allEvents.length,
    openCount: allEvents.filter((event) => event.status !== 'resolved').length,
    events: filtered.slice(0, resultLimit).map((event) => {
      const { createdAt, resolvedAt, ...serializableEvent } = event;
      return {
        ...serializableEvent,
        createdAtMillis: createdAt?.toMillis?.() || null,
        resolvedAtMillis: resolvedAt?.toMillis?.() || null,
      };
    }),
  };
});

exports.updateOperationalEventStatus = functions.https.onCall(async (data, context) => {
  await requireAdminCallable(context);
  const eventId = String(data?.eventId || '').trim();
  const status = data?.status;
  if (!eventId || !['open', 'resolved'].includes(status)) {
    throw new functions.https.HttpsError('invalid-argument', 'A valid eventId and status are required');
  }
  await admin.firestore().doc(`operationalEvents/${eventId}`).update({
    status,
    resolvedAt: status === 'resolved' ? admin.firestore.FieldValue.serverTimestamp() : null,
    resolvedBy: status === 'resolved' ? (context.auth.token.email || context.auth.uid) : null,
  });
  return { updated: true };
});

// Persist a small health snapshot for dashboards and external checks. This is
// intentionally separate from operationalEvents so the monitor does not create
// a self-repeating event stream.
exports.monitorProductionHealth = onSchedule({
  schedule: 'every 15 minutes',
  region: 'us-central1',
  timeZone: 'UTC',
  maxInstances: 1,
  retryCount: 0,
}, async () => {
  const now = Date.now();
  const since = admin.firestore.Timestamp.fromMillis(now - 60 * 60 * 1000);
  const snapshot = await admin.firestore().collection('operationalEvents')
    .where('createdAt', '>=', since)
    .orderBy('createdAt', 'desc')
    .limit(500)
    .get();
  const events = snapshot.docs.map((entry) => entry.data() || {});
  const errors = events.filter((event) => ['error', 'critical'].includes(event.severity));
  const openErrors = errors.filter((event) => event.status !== 'resolved');
  const byType = {};
  errors.forEach((event) => { byType[event.eventType || 'unknown'] = (byType[event.eventType || 'unknown'] || 0) + 1; });
  await admin.firestore().doc('operationalHealth/current').set({
    windowStart: since,
    checkedAt: admin.firestore.FieldValue.serverTimestamp(),
    eventsLastHour: events.length,
    errorsLastHour: errors.length,
    openErrorsLastHour: openErrors.length,
    errorTypesLastHour: byType,
    status: openErrors.length > 0 ? 'degraded' : 'healthy',
  });
});

exports.purgeExpiredPrivacyData = onSchedule({
  schedule: 'every 24 hours',
  region: 'us-central1',
  timeZone: 'UTC',
  maxInstances: 1,
}, async () => {
  const now = Date.now();
  const policies = [
    ['analyticsEvents', 90],
    ['operationalEvents', 180],
    ['notifications', 180],
  ];
  for (const [collection, days] of policies) {
    const cutoff = admin.firestore.Timestamp.fromMillis(now - days * 24 * 60 * 60 * 1000);
    const snapshot = await admin.firestore().collection(collection).where('createdAt', '<', cutoff).limit(400).get();
    if (snapshot.empty) continue;
    const batch = admin.firestore().batch();
    snapshot.docs.forEach((doc) => batch.delete(doc.ref));
    await batch.commit();
  }
});

exports.logAnalyticsEvent = functions.https.onCall(async (data, context) => {
  enforceRateLimit(callerKey(context, 'analytics'), 30);
  const eventName = String(data?.eventName || '').trim().slice(0, 80);
  if (!eventName) throw new functions.https.HttpsError('invalid-argument', 'eventName is required');
  const allowedEvents = new Set(['site_visit', 'login', 'activity']);
  if (!allowedEvents.has(eventName)) throw new functions.https.HttpsError('invalid-argument', 'Unsupported event');
  await admin.firestore().collection('analyticsEvents').add({
    eventName,
    uid: context.auth?.uid || null,
    createdAt: admin.firestore.FieldValue.serverTimestamp(),
  });
  return { logged: true };
});

exports.getAdminAnalytics = functions.https.onCall(async (data, context) => {
  await requireAdminCallable(context);
  const requestedDays = Number(data?.days || 30);
  const days = Math.min(90, Math.max(1, Number.isFinite(requestedDays) ? Math.floor(requestedDays) : 30));
  const since = admin.firestore.Timestamp.fromMillis(Date.now() - days * 24 * 60 * 60 * 1000);
  const snapshot = await admin.firestore().collection('analyticsEvents')
    .where('createdAt', '>=', since)
    .orderBy('createdAt', 'desc')
    .limit(10000)
    .get();

  const events = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
  const byEvent = {};
  const byRoute = {};
  const byDay = {};
  const users = new Set();
  const byUser = {};
  events.forEach((event) => {
    byEvent[event.eventName] = (byEvent[event.eventName] || 0) + 1;
    if (event.route) byRoute[event.route] = (byRoute[event.route] || 0) + 1;
    const date = event.createdAt?.toDate?.();
    if (date) {
      const day = date.toISOString().slice(0, 10);
      byDay[day] = (byDay[day] || 0) + 1;
    }
    if (event.uid) users.add(event.uid);
    if (event.uid) {
      byUser[event.uid] = byUser[event.uid] || { interactions: 0, logins: 0, lastInteractionAt: event.createdAt?.toMillis?.() || null };
      byUser[event.uid].interactions += 1;
      if (event.eventName === 'login') byUser[event.uid].logins += 1;
      byUser[event.uid].lastInteractionAt = Math.max(byUser[event.uid].lastInteractionAt || 0, event.createdAt?.toMillis?.() || 0);
    }
  });

  return {
    days,
    totalEvents: events.length,
    uniqueUsers: users.size,
    byEvent,
    byRoute,
    byDay,
    byUser,
    recentEvents: events.slice(0, 100),
  };
});

exports.sendMediaBatchPush = functions.https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'User must be authenticated');
  }
  const tripId = String(data?.tripId || '').trim();
  const title = String(data?.title || 'Media Batch Uploaded').slice(0, 120);
  const body = String(data?.body || '').slice(0, 300);
  if (!tripId || !body) throw new functions.https.HttpsError('invalid-argument', 'tripId and body are required');

  const callerEmail = String(context.auth.token.email || '').trim();
  const tripSnap = await admin.firestore().doc(`trips/${tripId}`).get();
  if (!tripSnap.exists) throw new functions.https.HttpsError('not-found', 'Trip not found');
  const members = tripSnap.data().users || [];
  if (!members.includes(callerEmail) && !(await isAdminUserEmail(callerEmail))) {
    throw new functions.https.HttpsError('permission-denied', 'You are not a member of this trip');
  }

  await sendNotificationToUsers(
    members.filter((email) => email !== callerEmail),
    title,
    body,
    { type: 'media_uploaded', tripId }
  );
  return { sent: true };
});

function notificationPreferenceForType(type) {
  if (String(type || '').startsWith('chat_')) return 'chat';
  if (String(type || '').startsWith('expense_')) return 'expenses';
  if (String(type || '').startsWith('payment_') || type === 'payment_reminder' || type === 'user_settled' || type === 'debt_settled') return 'payments';
  if (type === 'media_uploaded' || type === 'photo_added') return 'media';
  if (type === 'planner_updated' || type === 'trip_plan_changed' || type === 'itinerary_reminder') return 'planner';
  return null;
}

function getTripUrl(tripId) {
  if (!tripId) {
    return null;
  }

  return `${getAppBaseUrl().replace(/\/$/, '')}/trip/${encodeURIComponent(tripId)}`;
}

async function sendNotificationEmail(userEmail, title, message, data = {}) {
  const transport = getMailTransport();
  const settings = getEmailSettings();

  if (!transport || !settings) {
    console.warn('Skipping notification email because SMTP is not configured.');
    return { sent: false, reason: 'smtp_not_configured' };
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
  return { sent: true };
}

// Helper function to send notification to users
async function sendNotificationToUsers(userEmails, title, body, data = {}) {
  const tokenOwners = new Map();

  for (const email of userEmails) {
    // Find user by email and get their FCM token
    const usersSnapshot = await admin.firestore()
      .collection('users')
      .where('email', '==', email)
      .get();
    
    usersSnapshot.forEach(doc => {
      const userData = doc.data();
      const preference = notificationPreferenceForType(data.type);
      const userTokens = [
        userData.fcmToken,
        ...(Array.isArray(userData.fcmTokens) ? userData.fcmTokens : []),
      ].filter((token) => typeof token === 'string' && token.trim());
      if (userData.consentPreferences?.notifications !== false && userData.notificationsEnabled !== false && (!preference || userData.notificationPreferences?.[preference] !== false)) {
        userTokens.forEach((token) => tokenOwners.set(token, doc.ref));
      }
    });
  }

  const tokens = [...tokenOwners.keys()];
  if (tokens.length > 0) {
    const message = {
      // Data-only FCM keeps the service worker as the sole notification renderer.
      // A `notification` payload is also rendered by FCM in the background,
      // which created duplicate browser notifications.
      data: Object.fromEntries(Object.entries({ ...data, title, body }).map(([key, value]) => [key, String(value)])),
      tokens: tokens,
    };

    try {
      const response = await admin.messaging().sendEachForMulticast(message);
      const staleTokenUpdates = response.responses.flatMap((result, index) => {
        const code = result.error && result.error.code;
        return code === 'messaging/registration-token-not-registered' || code === 'messaging/invalid-registration-token'
           ? [tokenOwners.get(tokens[index]).update({
             fcmTokens: admin.firestore.FieldValue.arrayRemove(tokens[index]),
             fcmTokenUpdatedAt: admin.firestore.FieldValue.serverTimestamp(),
           })]
          : [];
      });
      await Promise.all(staleTokenUpdates);
      console.info('FCM notification sent', { type: data.type || null, recipientCount: userEmails.length, tokenCount: tokens.length, successCount: response.successCount, failureCount: response.failureCount });
      await writeOperationalEvent({
        source: 'notification',
        severity: response.failureCount > 0 ? 'warning' : 'info',
        eventType: 'fcm_delivery_result',
        message: `${response.successCount} push notification(s) sent; ${response.failureCount} failed`,
        tripId: data.tripId,
        metadata: { notificationType: data.type || 'unknown', recipientCount: userEmails.length, tokenCount: tokens.length, successCount: response.successCount, failureCount: response.failureCount },
      });
      return response;
    } catch (error) {
      console.error('Failed to send FCM notifications', error);
      await writeOperationalEvent({ source: 'notification', severity: 'error', eventType: 'fcm_delivery_failed', message: error.message || 'FCM delivery failed', tripId: data.tripId, metadata: { notificationType: data.type || 'unknown', recipientCount: userEmails.length, tokenCount: tokens.length } });
    }
  } else {
    console.warn('No active FCM tokens found for notification', { type: data.type || null, recipients: userEmails });
    await writeOperationalEvent({ source: 'notification', severity: 'warning', eventType: 'fcm_no_active_tokens', message: 'No active FCM tokens were available', tripId: data.tripId, metadata: { notificationType: data.type || 'unknown', recipientCount: userEmails.length } });
  }
}

function calculateTripBalances(expenses, payments, members) {
  const balances = Object.fromEntries(uniqueEmails(members).map((email) => [email, 0]));
  expenses.forEach((expense) => {
    const amount = Number(expense.amount) || 0;
    const splitUsers = Array.isArray(expense.splitWith) && expense.splitWith.length
      ? [...new Set(expense.splitWith.filter(Boolean))]
      : uniqueEmails(members);
    if (!amount || !splitUsers.length) return;
    if (balances[expense.paidBy] === undefined) balances[expense.paidBy] = 0;
    balances[expense.paidBy] += amount;
    splitUsers.forEach((email) => {
      if (balances[email] === undefined) balances[email] = 0;
      balances[email] -= amount / splitUsers.length;
    });
  });
  payments.forEach((payment) => {
    const amount = Number(payment.amount) || 0;
    if (balances[payment.fromUser] === undefined) balances[payment.fromUser] = 0;
    if (balances[payment.toUser] === undefined) balances[payment.toUser] = 0;
    balances[payment.fromUser] += amount;
    balances[payment.toUser] -= amount;
  });
  return balances;
}

function formatInr(amount) {
  const rounded = Math.round((Number(amount) || 0) * 100) / 100;
  return Number.isInteger(rounded) ? rounded.toLocaleString('en-IN') : rounded.toFixed(2);
}

async function sendBroadcastEmail(userEmail, subject, htmlBody) {
  const transport = getMailTransport();
  const settings = getEmailSettings();

  if (!transport || !settings) {
    throw new Error('SMTP is not configured.');
  }

  const appUrl = getAppBaseUrl();
  const safeSubject = String(subject || 'PuraTrip update').trim().slice(0, 140);
  const safeHtmlBody = sanitizeRichHtml(htmlBody);
  const plainBody = htmlToText(safeHtmlBody);
  const html = `
    <!doctype html>
    <html>
      <head><meta http-equiv="Content-Type" content="text/html; charset=UTF-8"><meta charset="UTF-8"></head>
      <body style="margin: 0; padding: 0; background: #f5f7fb;">
        <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="border-collapse: collapse; background: #f5f7fb;">
          <tr>
            <td align="center" style="padding: 28px 12px;">
              <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="border-collapse: collapse; max-width: 640px; background: #ffffff; border: 1px solid #e5e7eb; border-radius: 12px; overflow: hidden;">
                <tr>
                  <td style="padding: 26px 32px 18px; background: #0f7db8;">
                    <div style="font-family: Arial, sans-serif; color: #ffffff; font-size: 24px; line-height: 1.2; font-weight: 700;">PuraTrip</div>
                    <div style="font-family: Arial, sans-serif; color: #dff5ff; font-size: 13px; line-height: 1.5; margin-top: 6px;">Group travel planning, made easier.</div>
                  </td>
                </tr>
                <tr>
                  <td style="padding: 30px 32px 10px; font-family: Arial, sans-serif; color: #1f2937;">
                    ${renderBroadcastTextBlock('h1', escapeHtml(safeSubject))}
                    ${safeHtmlBody}
                  </td>
                </tr>
                <tr>
                  <td style="padding: 8px 32px 28px; font-family: Arial, sans-serif;">
                    <a href="${escapeHtml(appUrl)}" style="display: inline-block; background: #0f7db8; color: #ffffff; text-decoration: none; border-radius: 8px; padding: 12px 18px; font-size: 15px; line-height: 1.2; font-weight: 700;">Open PuraTrip</a>
                  </td>
                </tr>
                <tr>
                  <td style="padding: 18px 32px 24px; background: #f8fafc; border-top: 1px solid #e5e7eb; font-family: Arial, sans-serif; color: #64748b; font-size: 12px; line-height: 1.55;">
                    You received this because you have a PuraTrip account.
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </body>
    </html>
  `;

  await transport.sendMail({
    from: settings.from,
    to: userEmail,
    subject: `[PuraTrip] ${safeSubject}`,
    text: `${plainBody}\n\nOpen PuraTrip: ${appUrl}`,
    html,
  });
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
      const delivery = await sendNotificationEmail(
        userEmail,
        notification.title || 'PuraTrip notification',
        notification.message || '',
        {
          tripId: notification.tripId,
          type: notification.type,
          notificationId: snap.id,
        }
      );
      await writeOperationalEvent({ source: 'notification', severity: delivery.sent ? 'info' : 'warning', eventType: 'email_delivery_result', message: delivery.sent ? 'Notification email sent' : 'Notification email skipped because SMTP is not configured', tripId: notification.tripId, email: userEmail, metadata: { notificationType: notification.type || 'unknown', notificationId: snap.id, sent: delivery.sent, reason: delivery.reason || null } });
    } catch (error) {
      console.error('Failed to send notification email', error);
      await writeOperationalEvent({ source: 'notification', severity: 'error', eventType: 'email_delivery_failed', message: error.message || 'Notification email failed', tripId: notification.tripId, email: userEmail, metadata: { notificationType: notification.type || 'unknown', notificationId: snap.id } });
    }
  });

// Every persisted app/email notification gets the same push delivery path.
// Keeping this independent from the email trigger means SMTP failures cannot block FCM.
exports.pushNotificationCreated = functions.firestore
  .document('notifications/{notificationId}')
  .onCreate(async (snap) => {
    const notification = snap.data() || {};
    if (!notification.userEmail) {
      console.warn('Skipping notification push because userEmail is missing.');
      return;
    }

    await sendNotificationToUsers(
      [notification.userEmail],
      notification.title || 'PuraTrip notification',
      notification.message || '',
      {
        tripId: notification.tripId,
        type: notification.type,
        notificationId: snap.id,
      }
    );
  });

exports.sendAdminBroadcastEmail = functions
  .runWith({ secrets: [runtimeConfigSecret], timeoutSeconds: 540, memory: '512MB' })
  .https
  .onCall(async (data, context) => {
    if (!context.auth) {
      throw new functions.https.HttpsError('unauthenticated', 'User must be authenticated.');
    }

    const callerEmail = context.auth.token.email;
    const callerIsAdmin = await isAdminUserEmail(callerEmail);
    if (!callerIsAdmin) {
      throw new functions.https.HttpsError('permission-denied', 'Only admins can send broadcast emails.');
    }

    const subject = String(data && data.subject ? data.subject : '').trim();
    const htmlBody = String(data && data.htmlBody ? data.htmlBody : '').trim();
    const plainBody = htmlToText(htmlBody);

    if (!subject || subject.length < 3) {
      throw new functions.https.HttpsError('invalid-argument', 'Subject is required.');
    }

    if (!plainBody || plainBody.length < 3) {
      throw new functions.https.HttpsError('invalid-argument', 'Message body is required.');
    }

    const testMode = data && data.testMode === true;
    let emails;
    if (testMode) {
      const adminSnapshot = await admin.firestore().collection('admin').get();
      emails = uniqueEmails([
        callerEmail,
        ...adminSnapshot.docs.map((doc) => (doc.data() || {}).email),
      ].map((email) => String(email || '').trim().toLowerCase()));
    } else {
      const usersSnapshot = await admin.firestore().collection('users').get();
      emails = uniqueEmails(usersSnapshot.docs.map((doc) => {
        const userData = doc.data() || {};
        return userData.email;
      }));
    }

    if (emails.length === 0) {
      return { sent: 0, failed: 0, total: 0 };
    }

    const results = [];
    const concurrency = 8;
    for (let index = 0; index < emails.length; index += concurrency) {
      const batch = emails.slice(index, index + concurrency);
      const batchResults = await Promise.all(batch.map(async (email) => {
        try {
          await sendBroadcastEmail(email, subject, htmlBody);
          return { email, sent: true };
        } catch (error) {
          console.error('Failed to send broadcast email', email, error);
          return { email, sent: false, error: error.message || 'Unknown error' };
        }
      }));
      results.push(...batchResults);
    }
    enforceRateLimit(callerKey(context, 'broadcast'), 3, 60 * 60 * 1000);

    const sent = results.filter((result) => result.sent).length;
    const failures = results.filter((result) => !result.sent).map((result) => ({ email: result.email, error: result.error }));
    const failed = failures.length;

    // Broadcast updates also reach users by push, independently of SMTP results.
    await sendNotificationToUsers(emails, subject, plainBody.slice(0, 300), {
      type: 'admin_broadcast',
      url: '/',
    });

    await writeOperationalEvent({ source: 'function', severity: failed > 0 ? 'warning' : 'info', eventType: 'broadcast_delivery_result', message: `${sent} broadcast email(s) sent; ${failed} failed`, email: callerEmail, metadata: { sent, failed, total: emails.length, testMode } });

    await admin.firestore().collection('adminBroadcasts').add({
      subject,
      htmlBody: sanitizeRichHtml(htmlBody),
      textBody: plainBody,
      sent,
      failed,
      total: emails.length,
      mode: testMode ? 'test' : 'all',
      failures: failures.slice(0, 50),
      createdBy: callerEmail || null,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
    });

    return {
      sent,
      failed,
      total: emails.length,
      mode: testMode ? 'test' : 'all',
      failures: failures.slice(0, 10),
    };
  });

exports.sendReleasePushNotification = functions
  .https
  .onCall(async (data, context) => {
    if (!context.auth) throw new functions.https.HttpsError('unauthenticated', 'User must be authenticated.');
    if (!(await isAdminUserEmail(context.auth.token.email))) throw new functions.https.HttpsError('permission-denied', 'Only admins can send release notifications.');

    const version = String(data?.version || '').trim();
    const title = String(data?.title || 'PuraTrip has a new update').trim();
    const body = String(data?.body || 'Open PuraTrip to get the latest improvements.').trim();
    if (!version) throw new functions.https.HttpsError('invalid-argument', 'Release version is required.');

    const notificationRef = admin.firestore().doc(`releaseNotifications/${version}`);
    const existing = await notificationRef.get();
    if (existing.exists) return { sent: 0, total: 0, alreadySent: true, version };

    const usersSnapshot = await admin.firestore().collection('users').get();
    const emails = uniqueEmails(usersSnapshot.docs.map((userDoc) => userDoc.data()?.email));
    await sendNotificationToUsers(emails, title, body, { type: 'release_update', url: '/', version });
    await notificationRef.set({ version, title, body, sentAt: admin.firestore.FieldValue.serverTimestamp(), sentBy: context.auth.token.email || context.auth.uid, recipientCount: emails.length });
    return { sent: emails.length, total: emails.length, alreadySent: false, version };
  });

// Keep trip totals and per-member balances server-maintained. Clients can use the
// trip document for summaries without re-reading every expense and payment.
async function recomputeTripSummary(tripId) {
    const tripRef = admin.firestore().doc(`trips/${tripId}`);

    const expensesSnapshot = await admin.firestore()
      .collection(`trips/${tripId}/expenses`)
      .get();

    const paymentsSnapshot = await admin.firestore().collection(`trips/${tripId}/payments`).get();
    const tripSnapshot = await tripRef.get();
    const members = (tripSnapshot.data() || {}).users || [];
    let totalAmount = 0;
    let expenseCount = 0;
    const expenses = [];

    expensesSnapshot.forEach(doc => {
      const data = doc.data();
      totalAmount += data.amount || 0;
      expenseCount++;
      expenses.push(data);
    });
    const payments = paymentsSnapshot.docs.map((entry) => entry.data());
    await tripRef.update({
      totalAmount,
      expenseCount,
      paymentCount: payments.length,
      balanceSummary: calculateTripBalances(expenses, payments, members),
    });
}

exports.updateTripSummaryOnExpense = functions.firestore
  .document('trips/{tripId}/expenses/{expenseId}')
  .onWrite((change, context) => recomputeTripSummary(context.params.tripId));

exports.updateTripSummaryOnPayment = functions.firestore
  .document('trips/{tripId}/payments/{paymentId}')
  .onWrite((change, context) => recomputeTripSummary(context.params.tripId));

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
      await writeOperationalEvent({ source: 'function', severity: 'warning', eventType: 'photo_count_increment_failed', message: e.message || 'Photo count increment failed', tripId });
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
      await writeOperationalEvent({ source: 'function', severity: 'warning', eventType: 'photo_count_decrement_failed', message: e.message || 'Photo count decrement failed', tripId });
    }
  });

// Deliver scheduled itinerary reminders. Each due item is cleared after dispatch
// so later scheduler runs do not send it again.
exports.sendItineraryReminders = onSchedule({
  schedule: 'every 5 minutes',
  region: 'us-central1',
  timeZone: 'UTC',
  maxInstances: 1,
  retryCount: 0,
}, async () => {
  const now = Date.now();
  const oldestAccepted = now - 24 * 60 * 60 * 1000;
  const dueSnapshot = await admin.firestore().collectionGroup('itinerary')
    .where('reminderAtMillis', '>=', oldestAccepted)
    .where('reminderAtMillis', '<=', now)
    .limit(100)
    .get();

  for (const itemDoc of dueSnapshot.docs) {
    const item = itemDoc.data() || {};
    const tripRef = itemDoc.ref.parent.parent;
    if (!tripRef) continue;

    try {
      if (item.status === 'done' || item.status === 'cancelled') {
        await itemDoc.ref.update({ reminderAtMillis: null });
        continue;
      }

      const tripSnapshot = await tripRef.get();
      if (!tripSnapshot.exists) {
        await itemDoc.ref.update({ reminderAtMillis: null });
        continue;
      }

      const trip = tripSnapshot.data() || {};
      const members = uniqueEmails(trip.users || []);
      const recipients = item.owner && members.includes(item.owner) ? [item.owner] : members;
      const title = `Upcoming: ${String(item.title || 'Trip activity').slice(0, 90)}`;
      const body = `${trip.name || 'Your trip'} · ${item.date || ''} at ${item.startTime || ''}${item.location ? ` · ${item.location}` : ''}`;

      const notificationBatch = admin.firestore().batch();
      recipients.forEach((userEmail) => {
        notificationBatch.set(admin.firestore().collection('notifications').doc(), {
          userEmail,
          tripId: tripRef.id,
          type: 'itinerary_reminder',
          title,
          message: body,
          read: false,
          relatedItineraryId: itemDoc.id,
          createdAt: admin.firestore.FieldValue.serverTimestamp(),
        });
      });
      notificationBatch.update(itemDoc.ref, {
        reminderAtMillis: null,
        reminderSentAt: admin.firestore.FieldValue.serverTimestamp(),
      });
      await notificationBatch.commit();
    } catch (error) {
      console.error('Itinerary reminder failed', { itineraryId: itemDoc.id, error });
      await writeOperationalEvent({
        source: 'function',
        severity: 'error',
        eventType: 'itinerary_reminder_failed',
        message: error.message || 'Itinerary reminder failed',
        tripId: tripRef.id,
        metadata: { itineraryId: itemDoc.id },
      });
    }
  }
});

exports.sendPaymentReminder = functions.https.onCall(async (data, context) => {
  if (!context.auth) throw new functions.https.HttpsError('unauthenticated', 'User must be authenticated');
  enforceRateLimit(callerKey(context, 'payment-reminder'), 10, 60 * 60 * 1000);
  const tripId = String(data?.tripId || '').trim();
  const debtor = String(data?.debtor || '').trim();
  const amount = Number(data?.amount) || 0;
  const sender = String(context.auth.token.email || '').trim();
  const tripRef = admin.firestore().doc(`trips/${tripId}`);
  const tripSnapshot = await tripRef.get();
  const trip = tripSnapshot.data() || {};
  if (!tripSnapshot.exists || !uniqueEmails(trip.users || []).includes(sender) || !uniqueEmails(trip.users || []).includes(debtor)) {
    throw new functions.https.HttpsError('permission-denied', 'You must be a member of this trip');
  }
  if (!amount || amount < 1 || debtor === sender) throw new functions.https.HttpsError('invalid-argument', 'A valid unpaid settlement is required');
  const notificationRef = admin.firestore().collection('notifications').doc();
  await notificationRef.set({
    userEmail: debtor,
    tripId,
    type: 'payment_reminder',
    title: `Payment reminder: ₹${formatInr(amount)}`,
    message: `${sender} is reminding you about ₹${formatInr(amount)} owed in ${trip.name || 'your trip'}. Open the trip to settle up.`,
    read: false,
    relatedUser: sender,
    createdAt: admin.firestore.FieldValue.serverTimestamp(),
  });
  return { sent: true };
});

// Send polite, bounded settlement reminders without requiring a browser to be open.
// A trip gets one reminder after 24 hours, then every 3 days, capped at 3 reminders.
exports.sendPaymentReminders = onSchedule({
  schedule: 'every 1 hours',
  region: 'us-central1',
  timeZone: 'UTC',
  maxInstances: 1,
  retryCount: 0,
}, async () => {
  const now = Date.now();
  // Do not cap this scan: the previous 100-trip limit silently skipped users
  // once the product grew beyond the first page.
  const tripsSnapshot = await admin.firestore().collection('trips').get();
  for (const tripDoc of tripsSnapshot.docs) {
    const trip = tripDoc.data() || {};
    if (trip.isActive === false || trip.autoPaymentReminders === false) continue;
    const members = uniqueEmails(trip.users || []);
    if (members.length < 2) continue;
    try {
      // New trips use the server-maintained summary. Keep the read fallback for
      // older trips until their first expense/payment change rebuilds it.
      let balances = trip.balanceSummary;
      if (!balances || typeof balances !== 'object') {
        const [expensesSnapshot, paymentsSnapshot] = await Promise.all([
          tripDoc.ref.collection('expenses').get(),
          tripDoc.ref.collection('payments').get(),
        ]);
        const expenses = expensesSnapshot.docs.map((doc) => doc.data() || {});
        const payments = paymentsSnapshot.docs.map((doc) => doc.data() || {});
        balances = calculateTripBalances(expenses, payments, members);
      }
      const debtors = Object.entries(balances).filter(([, amount]) => amount < -1);
      const creditors = Object.entries(balances).filter(([, amount]) => amount > 1);
      const state = trip.paymentReminderState || {};
      let changed = false;
      const activeKeys = new Set();
      for (const [debtor, debtorBalance] of debtors) {
        const userSnapshot = await admin.firestore().collection('users').where('email', '==', debtor).limit(1).get();
        const user = userSnapshot.docs[0]?.data() || {};
        if (user.consentPreferences?.notifications === false || user.autoPaymentReminders === false || user.notificationPreferences?.payments === false) continue;
        for (const [creditor, creditorBalance] of creditors) {
          if (debtor === creditor) continue;
          const key = `${debtor}__${creditor}`;
          activeKeys.add(key);
          const previous = state[key] || {};
          const count = Number(previous.count) || 0;
          const nextDue = Number(previous.nextDueAt) || (now + 24 * 60 * 60 * 1000);
          if (count >= 3 || now < nextDue) continue;
          const amount = Math.min(Math.abs(debtorBalance), creditorBalance);
          if (amount < 1) continue;
          const notificationId = `payment-reminder-${tripDoc.id}-${key}-${count + 1}`.replace(/[^a-zA-Z0-9_-]/g, '_');
          const notificationRef = admin.firestore().collection('notifications').doc(notificationId);
          const notification = {
            userEmail: debtor,
            tripId: tripDoc.id,
            type: 'payment_reminder',
            title: `Payment reminder: ₹${formatInr(amount)}`,
            message: `You still owe ₹${formatInr(amount)} in ${trip.name || 'your trip'}. Open the trip to settle up.`,
            read: false,
            relatedUser: creditor,
            createdAt: admin.firestore.FieldValue.serverTimestamp(),
          };
          await admin.firestore().runTransaction(async (transaction) => {
            const existing = await transaction.get(notificationRef);
            if (!existing.exists) transaction.create(notificationRef, notification);
          });
          state[key] = {
            count: count + 1,
            lastSentAt: now,
            nextDueAt: now + 3 * 24 * 60 * 60 * 1000,
          };
          changed = true;
        }
      }
      // A fully settled pair must be eligible for a fresh reminder later.
      Object.keys(state).forEach((key) => {
        if (!activeKeys.has(key)) {
          delete state[key];
          changed = true;
        }
      });
      if (changed) await tripDoc.ref.update({ paymentReminderState: state });
    } catch (error) {
      console.error('Payment reminder scan failed', { tripId: tripDoc.id, error });
      await writeOperationalEvent({ source: 'function', severity: 'error', eventType: 'payment_reminder_failed', message: error.message || 'Payment reminder scan failed', tripId: tripDoc.id });
    }
  }
});

const decisionConflictCopy = (value = {}) => ({
  title: value.title || '',
  kind: value.kind || 'other',
  options: Array.isArray(value.options) ? value.options : [],
  deadlineAtMillis: Number(value.deadlineAtMillis) || 0,
  status: value.status || 'open',
  confirmedOptionId: value.confirmedOptionId || null,
});

const emergencyConflictCopy = (value = {}) => ({
  category: value.category || 'contact',
  title: value.title || '',
  contactName: value.contactName || '',
  phone: value.phone || '',
  email: value.email || '',
  address: value.address || '',
  reference: value.reference || '',
  notes: value.notes || '',
  documentId: value.documentId || null,
});

// Offline clients save the version they edited. If another member changed the
// same record first, preserve the earlier server copy for an explicit choice.
exports.detectDecisionConflict = functions.firestore
  .document('trips/{tripId}/decisions/{decisionId}')
  .onUpdate(async (change) => {
    const before = change.before.data() || {};
    const after = change.after.data() || {};
    if (after.conflict || after.editToken === before.editToken) return;
    if (Number(after.baseVersion) === Number(before.version)) return;
    await change.after.ref.update({
      conflict: {
        previous: decisionConflictCopy(before),
        detectedAt: admin.firestore.FieldValue.serverTimestamp(),
      },
    });
  });

exports.detectEmergencyPackConflict = functions.firestore
  .document('trips/{tripId}/emergencyPack/{entryId}')
  .onUpdate(async (change) => {
    const before = change.before.data() || {};
    const after = change.after.data() || {};
    if (after.conflict || after.editToken === before.editToken) return;
    if (Number(after.baseVersion) === Number(before.version)) return;
    await change.after.ref.update({
      conflict: {
        previous: emergencyConflictCopy(before),
        detectedAt: admin.firestore.FieldValue.serverTimestamp(),
      },
    });
  });

exports.revokeMySessions = functions.https.onCall(async (data, context) => {
  if (!context.auth) throw new functions.https.HttpsError('unauthenticated', 'User must be authenticated');
  enforceRateLimit(callerKey(context, 'revoke-sessions'), 3, 60 * 60 * 1000);
  await admin.auth().revokeRefreshTokens(context.auth.uid);
  return { revoked: true };
});

exports.deleteMyAccount = functions.https.onCall(async (data, context) => {
  if (!context.auth) throw new functions.https.HttpsError('unauthenticated', 'User must be authenticated');
  enforceRateLimit(callerKey(context, 'delete-account'), 2, 24 * 60 * 60 * 1000);
  const uid = context.auth.uid;
  const email = context.auth.token.email;
  if (!email) throw new functions.https.HttpsError('failed-precondition', 'An email-linked account is required');

  const tripsSnapshot = await admin.firestore().collection('trips').where('users', 'array-contains', email).get();
  const unsettledTrips = [];
  for (const tripDoc of tripsSnapshot.docs) {
    const tripData = tripDoc.data() || {};
    const [expensesSnapshot, paymentsSnapshot] = await Promise.all([
      tripDoc.ref.collection('expenses').get(),
      tripDoc.ref.collection('payments').get(),
    ]);
    let balance = 0;
    expensesSnapshot.forEach((expenseDoc) => {
      const expense = expenseDoc.data() || {};
      const amount = Number(expense.amount) || 0;
      if (expense.paidBy === email) balance += amount;
      const splitUsers = Array.isArray(expense.splitWith) && expense.splitWith.length > 0
        ? [...new Set(expense.splitWith.filter(Boolean))]
        : Array.isArray(tripData.users) ? tripData.users.filter(Boolean) : [];
      if (splitUsers.includes(email) && splitUsers.length > 0) balance -= amount / splitUsers.length;
    });
    paymentsSnapshot.forEach((paymentDoc) => {
      const payment = paymentDoc.data() || {};
      const amount = Number(payment.amount) || 0;
      if (payment.fromUser === email) balance += amount;
      if (payment.toUser === email) balance -= amount;
    });
    if (Math.abs(balance) > 0.01) {
      const absoluteBalance = Math.abs(balance);
      const displayedAmount = Number.isInteger(absoluteBalance) ? absoluteBalance.toLocaleString('en-IN') : absoluteBalance.toFixed(2);
      unsettledTrips.push(`${tripData.name || tripDoc.id} (₹${displayedAmount} ${balance < 0 ? 'to pay' : 'to receive'})`);
    }
  }
  if (unsettledTrips.length > 0) {
    throw new functions.https.HttpsError('failed-precondition', `Settle these trips before deleting your account: ${unsettledTrips.join('; ')}`);
  }

  await Promise.all(tripsSnapshot.docs.map((tripDoc) => tripDoc.ref.update({
    users: admin.firestore.FieldValue.arrayRemove(email),
    ...(tripDoc.data().createdBy === email ? { isActive: false } : {}),
  })));

  const notificationsSnapshot = await admin.firestore().collection('notifications').where('userEmail', '==', email).get();
  await Promise.all(notificationsSnapshot.docs.map((notificationDoc) => notificationDoc.ref.delete()));
  await admin.firestore().doc(`users/${uid}`).delete();
  await admin.auth().deleteUser(uid);
  return { deleted: true };
});

// Migration function to standardize isActive field
exports.migrateTripActiveField = functions.https.onCall(async (data, context) => {
  await requireAdminCallable(context);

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
  await requireAdminCallable(context);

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
  await requireAdminCallable(context);

  const tripsRef = admin.firestore().collection('trips');
  const tripsSnapshot = await tripsRef.get();

  // Note: this may be slow for many trips; run during maintenance window
   let batch = admin.firestore().batch();
  let updated = 0;

  for (const tripDoc of tripsSnapshot.docs) {
    const tripId = tripDoc.id;
    const expensesSnap = await admin.firestore().collection(`trips/${tripId}/expenses`).get();
    const paymentsSnap = await admin.firestore().collection(`trips/${tripId}/payments`).get();
    let totalAmount = 0;
    let expenseCount = 0;
    const expenses = [];
    expensesSnap.forEach((doc) => {
      const d = doc.data() || {};
      totalAmount += d.amount || 0;
      expenseCount++;
      expenses.push(d);
    });

    const payments = paymentsSnap.docs.map((entry) => entry.data() || {});
    batch.update(tripDoc.ref, {
      totalAmount,
      expenseCount,
      paymentCount: payments.length,
      balanceSummary: calculateTripBalances(expenses, payments, tripDoc.data().users || []),
    });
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
    await writeOperationalEvent({ source: 'function', severity: 'error', eventType: 'recompute_totals_failed', message: e.message || 'Totals recomputation failed' });
  }

  return { updated };
});


// HTTPS file download proxy to avoid CORS issues when fetching media from storage
// Usage: GET /download?path=<storage-object-path>&filename=<suggested-filename>&tripId=<optional>
exports.downloadFile = functions.https.onRequest(async (req, res) => {
  if (req.method !== 'GET') return res.status(405).set('Allow', 'GET').send('Method not allowed');
  const clientKey = `download:${req.headers['x-forwarded-for'] || req.ip || 'unknown'}`;
  try { enforceRateLimit(clientKey, 60); } catch (error) { return res.status(429).send('Too many requests'); }
  // CORS preflight
  const requestOrigin = req.get('origin') || '';
  const allowedOrigins = new Set([
    'https://puratrip.web.app',
    'https://puratripdev.web.app',
    'http://localhost:3000',
    'http://127.0.0.1:3000',
  ]);
  if (allowedOrigins.has(requestOrigin)) res.set('Access-Control-Allow-Origin', requestOrigin);
  res.set('Vary', 'Origin');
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
   const inferredTripId = inferredTripMatch ? inferredTripMatch[1] : null;
   const requestedTripId = typeof req.query.tripId === 'string' ? req.query.tripId : null;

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

    if (!inferredTripId || (requestedTripId && requestedTripId !== inferredTripId)) {
      res.status(400).send('The storage path must identify the requested trip');
      return;
    }
    const defaultBucketName = admin.storage().bucket().name;
    if (bucketName && bucketName !== defaultBucketName) {
      res.status(400).send('Invalid storage bucket');
      return;
    }

    if (inferredTripId) {
      // Verify user belongs to the trip
      const tripDoc = await admin.firestore().doc(`trips/${inferredTripId}`).get();
      if (!tripDoc.exists) {
        res.status(404).send('Trip not found');
        return;
      }
      const tripData = tripDoc.data() || {};
      const users = tripData.users || [];
      const isAdmin = await isAdminUserEmail(userEmail);
      if (!users.includes(userEmail) && !isAdmin) {
        res.status(403).send('User not authorized to download this file');
        return;
      }
    }

    const bucket = admin.storage().bucket();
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
    await writeOperationalEvent({ source: 'function', severity: 'error', eventType: 'download_proxy_failed', message: err.message || 'Download proxy failed', tripId: req.query.tripId, metadata: { path: String(req.query.path || '').slice(0, 300) } });
    try { res.status(500).send('Internal error'); } catch (e) {}
  }
});

// Merge a trip-only dummy participant into an authenticated trip member.
// This runs server-side so every financial reference changes atomically and
// the creator cannot partially migrate balances from the client.
exports.mergeDummyTripUser = functions.https.onCall(async (data, context) => {
  if (!context.auth?.token?.email) throw new functions.https.HttpsError('unauthenticated', 'Sign in required.');
  const tripId = String(data?.tripId || '').trim();
  const dummyId = String(data?.dummyId || '').trim();
  const targetEmail = String(data?.targetEmail || '').trim().toLowerCase();
  if (!tripId || !dummyId || !targetEmail) throw new functions.https.HttpsError('invalid-argument', 'Trip, dummy user, and target are required.');

  const db = admin.firestore();
  const tripRef = db.doc(`trips/${tripId}`);
  const dummyRef = tripRef.collection('dummyUsers').doc(dummyId);
  const [tripSnap, dummySnap] = await Promise.all([tripRef.get(), dummyRef.get()]);
  if (!tripSnap.exists || tripSnap.data()?.createdBy !== context.auth.token.email) throw new functions.https.HttpsError('permission-denied', 'Only the trip creator can merge dummy users.');
  if (!dummySnap.exists || dummySnap.data()?.mergedInto) throw new functions.https.HttpsError('failed-precondition', 'Dummy user is missing or already merged.');
  const members = Array.isArray(tripSnap.data()?.users) ? tripSnap.data().users.map((value) => String(value).toLowerCase()) : [];
  if (!members.includes(targetEmail)) throw new functions.https.HttpsError('invalid-argument', 'Target must be a real trip member.');

  const collections = ['expenses', 'payments'];
  const writes = [];
  for (const collectionName of collections) {
    const snapshot = await tripRef.collection(collectionName).get();
    snapshot.forEach((entry) => {
      const value = entry.data() || {};
      const next = { ...value };
      let changed = false;
      if (collectionName === 'expenses') {
        if (value.paidBy === dummyId) { next.paidBy = targetEmail; changed = true; }
        if (Array.isArray(value.splitWith) && value.splitWith.includes(dummyId)) {
          next.splitWith = Array.from(new Set(value.splitWith.map((item) => item === dummyId ? targetEmail : item)));
          changed = true;
        }
        if (value.splitValues && Object.prototype.hasOwnProperty.call(value.splitValues, dummyId)) {
          next.splitValues = { ...value.splitValues, [targetEmail]: Number(value.splitValues[targetEmail] || 0) + Number(value.splitValues[dummyId] || 0) };
          delete next.splitValues[dummyId];
          changed = true;
        }
      } else {
        if (value.fromUser === dummyId) { next.fromUser = targetEmail; changed = true; }
        if (value.toUser === dummyId) { next.toUser = targetEmail; changed = true; }
      }
      if (changed) writes.push({ ref: entry.ref, data: { ...next, mergedDummyUser: dummyId, mergedAt: admin.firestore.FieldValue.serverTimestamp() } });
    });
  }
  for (let index = 0; index < writes.length; index += 400) {
    const batch = db.batch();
    writes.slice(index, index + 400).forEach((write) => batch.set(write.ref, write.data));
    await batch.commit();
  }
  await dummyRef.update({ mergedInto: targetEmail, mergedAt: admin.firestore.FieldValue.serverTimestamp() });
  return { tripId, dummyId, targetEmail, migratedRecords: writes.length };
});

// Generate a JPEG thumbnail server-side for videos that the browser cannot decode (for example HEVC/H.265).
exports.generateMediaThumbnail = onRequest({
  region: 'us-central1',
  memory: '1GiB',
  timeoutSeconds: 540,
  maxInstances: 1,
  concurrency: 1,
}, async (req, res) => {
  if (req.method !== 'POST') return res.status(405).set('Allow', 'POST').send('Method not allowed');
  const requestOrigin = req.get('origin') || '';
  const allowedOrigins = new Set(['https://puratrip.web.app', 'https://puratripdev.web.app', 'http://localhost:3000', 'http://127.0.0.1:3000']);
  if (allowedOrigins.has(requestOrigin)) res.set('Access-Control-Allow-Origin', requestOrigin);
  res.set('Vary', 'Origin');
  res.set('Access-Control-Allow-Headers', 'Authorization, Content-Type');
  res.set('Access-Control-Allow-Methods', 'POST, OPTIONS');
  if (req.method === 'OPTIONS') return res.status(204).send('');
  if (req.method !== 'POST') return res.status(405).send('Method not allowed');

  let inputPath;
  let outputPath;
  try {
    if (!ffmpegPath) return res.status(500).json({ error: 'FFmpeg binary is unavailable in this deployment.' });
    const authHeader = req.get('Authorization') || '';
    if (!authHeader.startsWith('Bearer ')) return res.status(401).send('Missing auth token');
    const decoded = await admin.auth().verifyIdToken(authHeader.slice(7));
    if (!(await isAdminUserEmail(decoded.email || null))) return res.status(403).send('Admin access required');

    const body = req.body || {};
    const storagePath = typeof body.storagePath === 'string' ? body.storagePath : '';
    const tripId = typeof body.tripId === 'string' ? body.tripId : '';
    const mediaId = typeof body.mediaId === 'string' ? body.mediaId : '';
    if (!/^trips\/[^/]+\/media\/[^/]+$/.test(storagePath) || !tripId || !mediaId || !storagePath.startsWith(`trips/${tripId}/`)) {
      return res.status(400).send('Invalid media reference');
    }

    const bucket = admin.storage().bucket();
    inputPath = path.join(os.tmpdir(), `puratrip-video-${Date.now()}-${Math.random().toString(36).slice(2)}.input`);
    outputPath = path.join(os.tmpdir(), `puratrip-video-${Date.now()}-${Math.random().toString(36).slice(2)}.jpg`);
    await bucket.file(storagePath).download({ destination: inputPath });
    const inputStats = await fs.stat(inputPath);
    if (inputStats.size > 1024 * 1024 * 1024) return res.status(413).send('Video is larger than the 1 GiB processing limit');
    await new Promise((resolve, reject) => {
      const process = spawn(ffmpegPath, ['-y', '-ss', '0.5', '-i', inputPath, '-frames:v', '1', '-vf', 'scale=480:-2', '-q:v', '3', outputPath], { windowsHide: true });
      let stderr = '';
      process.stderr.on('data', (chunk) => { stderr += chunk.toString(); });
      process.on('error', reject);
      process.on('close', (code) => code === 0 ? resolve() : reject(new Error(`FFmpeg exited with ${code}: ${stderr.slice(-800)}`)));
    });

    const thumbnailPath = `trips/${tripId}/thumbnails/${mediaId}.jpg`;
    await bucket.upload(outputPath, { destination: thumbnailPath, metadata: { contentType: 'image/jpeg', metadata: { originalPath: storagePath } } });
    await admin.firestore().doc(`trips/${tripId}/photos/${mediaId}`).set({ thumbnailStoragePath: thumbnailPath, thumbnailVersion: 3 }, { merge: true });
    return res.json({ ok: true, thumbnailPath });
  } catch (error) {
    console.error('generateMediaThumbnail error', error);
    const message = error instanceof Error ? error.message : String(error);
    return res.status(500).json({ error: 'Could not generate video thumbnail', details: message.slice(-1000) });
  } finally {
    await Promise.all([inputPath, outputPath].filter(Boolean).map((filePath) => fs.unlink(filePath).catch(() => undefined)));
  }
});
