// Firebase is initialized once per browser module instance. Client config is
// not authorization; Firestore and Storage rules enforce access on the server.
import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import { getFunctions } from 'firebase/functions';
import { getAnalytics, isSupported as isAnalyticsSupported, logEvent, type Analytics } from 'firebase/analytics';
import { getMessaging, getToken, onMessage, type MessagePayload } from 'firebase/messaging';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  databaseURL: import.meta.env.VITE_FIREBASE_DATABASE_URL,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID,
};

export const googleApiKey = import.meta.env.VITE_GOOGLE_API_KEY || '';
export const googleAppId = firebaseConfig.messagingSenderId;
export const functionsBaseUrl = (import.meta.env.VITE_FIREBASE_FUNCTIONS_BASE_URL
  || `https://us-central1-${firebaseConfig.projectId}.cloudfunctions.net`).replace(/\/$/, '');

const app = initializeApp(firebaseConfig);
export const firebaseApp = app;
export const auth = getAuth(app);
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
});
export const storage = getStorage(app);
export const functions = getFunctions(app);
export const messaging = typeof window !== 'undefined' && 'serviceWorker' in navigator
  ? getMessaging(app)
  : null;

export const analyticsPromise: Promise<Analytics | null> = isAnalyticsSupported()
  .then((supported) => supported ? getAnalytics(app) : null)
  .catch((error) => {
    if (import.meta.env.DEV) console.error('Firebase Analytics is unavailable', error);
    return null;
  });

export const logFirebaseAnalyticsEvent = async (
  eventName: string,
  parameters: Record<string, string | number | boolean | null | undefined> = {},
) => {
  if (localStorage.getItem('puratrip-analytics-consent') !== 'true') return false;
  const analytics = await analyticsPromise;
  if (!analytics) return false;
  logEvent(analytics, eventName, parameters);
  return true;
};

const getMessagingServiceWorkerRegistration = async (): Promise<ServiceWorkerRegistration | null> => {
  const existing = await navigator.serviceWorker.getRegistration('/');
  if (existing) return existing;

  const response = await fetch('/firebase-messaging-sw.js', { cache: 'no-store' });
  const contentType = response.headers.get('content-type') || '';
  if (!response.ok || !contentType.includes('javascript')) return null;
  return navigator.serviceWorker.register('/firebase-messaging-sw.js');
};

export const requestNotificationPermission = async () => {
  if (!messaging || !('Notification' in window) || !('serviceWorker' in navigator)) return null;
  try {
    if (await Notification.requestPermission() !== 'granted') return null;
    const registration = await getMessagingServiceWorkerRegistration();
    if (!registration) return null;
    return await getToken(messaging, { vapidKey: import.meta.env.VITE_FIREBASE_VAPID_KEY, serviceWorkerRegistration: registration });
  } catch (error) {
    console.error('Error getting notification permission:', error);
    return null;
  }
};

export const syncNotificationToken = async () => {
  if (!messaging || !('Notification' in window) || Notification.permission !== 'granted' || !('serviceWorker' in navigator)) return null;
  try {
    const registration = await getMessagingServiceWorkerRegistration();
    if (!registration) return null;
    return await getToken(messaging, { vapidKey: import.meta.env.VITE_FIREBASE_VAPID_KEY, serviceWorkerRegistration: registration });
  } catch (error) {
    console.error('Could not refresh FCM token', error);
    return null;
  }
};

export const subscribeToForegroundMessages = (listener: (payload: MessagePayload) => void) => (
  messaging ? onMessage(messaging, listener) : () => undefined
);
