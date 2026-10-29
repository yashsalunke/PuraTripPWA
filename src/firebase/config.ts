// Firebase is initialized once per browser module instance. Client config is
// not authorization; Firestore and Storage rules enforce access on the server.
import { initializeApp } from 'firebase/app';
import { CustomProvider, initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check';
import { getAuth } from 'firebase/auth';
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import { getFunctions } from 'firebase/functions';
import { initializeAnalytics, isSupported as isAnalyticsSupported, logEvent, setAnalyticsCollectionEnabled, setConsent, type Analytics } from 'firebase/analytics';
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
const isLocalDevelopment = import.meta.env.DEV
  && typeof window !== 'undefined'
  && ['localhost', '127.0.0.1'].includes(window.location.hostname);
const appCheckSiteKey = import.meta.env.VITE_FIREBASE_APPCHECK_ENTERPRISE_SITE_KEY;

// The SDK exchanges a local debug token before invoking this provider. A
// production build uses reCAPTCHA Enterprise and never enables debug mode.
if (isLocalDevelopment) {
  (globalThis as typeof globalThis & { FIREBASE_APPCHECK_DEBUG_TOKEN?: boolean }).FIREBASE_APPCHECK_DEBUG_TOKEN = true;
}
export const appCheck = typeof window !== 'undefined' && (isLocalDevelopment || appCheckSiteKey)
  ? initializeAppCheck(app, {
      provider: isLocalDevelopment
        ? new CustomProvider({ getToken: async () => { throw new Error('App Check debug mode is required on localhost.'); } })
        : new ReCaptchaEnterpriseProvider(appCheckSiteKey),
      isTokenAutoRefreshEnabled: true,
    })
  : null;
export const auth = getAuth(app);
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
});
export const storage = getStorage(app);
export const functions = getFunctions(app);
export const messaging = typeof window !== 'undefined' && 'serviceWorker' in navigator
  ? getMessaging(app)
  : null;

let analyticsAllowed = false;
let analyticsInstance: Analytics | null = null;
let analyticsPromise: Promise<Analytics | null> | null = null;
export const hasAnalyticsConsent = () => analyticsAllowed;
export const configureAnalyticsConsent = (allowed: boolean) => {
  analyticsAllowed = allowed;
  try { localStorage.removeItem('puratrip-analytics-consent'); } catch { /* Private mode may disable storage. */ }
  if (analyticsInstance) {
    setAnalyticsCollectionEnabled(analyticsInstance, allowed);
    setConsent({ analytics_storage: allowed ? 'granted' : 'denied', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
  }
  if (!allowed) {
    document.cookie.split(';').forEach((entry) => {
      const key = entry.trim().split('=')[0];
      if (!/^_ga(?:_|$)/.test(key)) return;
      document.cookie = `${key}=; Max-Age=0; path=/`;
      const parts = location.hostname.split('.');
      for (let index = 0; index < parts.length - 1; index++) document.cookie = `${key}=; Max-Age=0; path=/; domain=.${parts.slice(index).join('.')}`;
    });
  }
};

export const logFirebaseAnalyticsEvent = async (
  eventName: string,
  parameters: Record<string, string | number | boolean | null | undefined> = {},
) => {
  if (!analyticsAllowed) return false;
  analyticsPromise ||= isAnalyticsSupported().then((supported) => {
    if (!supported || !analyticsAllowed) return null;
    setConsent({ analytics_storage: 'granted', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
    analyticsInstance = initializeAnalytics(app, { config: { send_page_view: false, page_location: location.origin, page_referrer: '', page_title: 'PuraTrip', allow_google_signals: false, allow_ad_personalization_signals: false } });
    return analyticsInstance;
  }).catch(() => null);
  const analytics = await analyticsPromise;
  if (!analytics || !analyticsAllowed) { if (!analytics) analyticsPromise = null; return false; }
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
