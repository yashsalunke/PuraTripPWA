/* eslint-disable @typescript-eslint/no-unused-vars */
// Analytics payloads are allowlisted and avoid route, UID, email, and UGC.
import { httpsCallable } from 'firebase/functions';
import { functions, hasAnalyticsConsent } from '../firebase/config';
import { logFirebaseAnalyticsEvent } from '../firebase/config';

type AnalyticsMetadata = Record<string, string | number | boolean | null | undefined>;

const logCallable = httpsCallable(functions, 'logAnalyticsEvent');
const adminAnalyticsCallable = httpsCallable(functions, 'getAdminAnalytics');

// Records a privacy-filtered browser event; analytics state is external and does not alter product data.
export const logAnalyticsEvent = (eventName: string, _route = window.location.pathname, _metadata: AnalyticsMetadata = {}) => {
  if (!hasAnalyticsConsent()) return;
  void logCallable({ eventName }).catch(() => {
    if (import.meta.env.DEV) console.error('Manual analytics event failed', { eventName });
  });
};

// Keep native GA4 and the existing manual Firestore analytics in parallel.
// Sends a native analytics event when the Firebase analytics client is available.
export const logNativeAnalyticsEvent = (eventName: string, parameters: AnalyticsMetadata = {}) => {
  void logFirebaseAnalyticsEvent(eventName, parameters).catch((error) => {
    if (import.meta.env.DEV) console.error('Firebase Analytics event failed', { eventName, error });
  });
};

// Loads aggregate admin analytics for the requested window; callers own loading/error UI state.
export const getAdminAnalytics = async (days = 30) => {
  const response = await adminAnalyticsCallable({ days });
  return response.data as {
    days: number;
    totalEvents: number;
    uniqueUsers: number;
    byEvent: Record<string, number>;
    byRoute: Record<string, number>;
    byDay: Record<string, number>;
    byUser: Record<string, { interactions: number; logins: number; lastInteractionAt: number | null }>;
    recentEvents: Array<Record<string, unknown>>;
  };
};

export type AdminAnalytics = Awaited<ReturnType<typeof getAdminAnalytics>>;
/* eslint-disable @typescript-eslint/no-unused-vars */
