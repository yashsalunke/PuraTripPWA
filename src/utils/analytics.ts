import { httpsCallable } from 'firebase/functions';
import { functions } from '../firebase/config';

type AnalyticsMetadata = Record<string, string | number | boolean | null | undefined>;

const logCallable = httpsCallable(functions, 'logAnalyticsEvent');
const adminAnalyticsCallable = httpsCallable(functions, 'getAdminAnalytics');

export const logAnalyticsEvent = (eventName: string, route = window.location.pathname, metadata: AnalyticsMetadata = {}) => {
  void logCallable({ eventName, route, metadata }).catch(() => {
    // Analytics must never interrupt the user flow.
  });
};

export const getAdminAnalytics = async (days = 30) => {
  const response = await adminAnalyticsCallable({ days });
  return response.data as {
    days: number;
    totalEvents: number;
    uniqueUsers: number;
    byEvent: Record<string, number>;
    byRoute: Record<string, number>;
    byDay: Record<string, number>;
    recentEvents: Array<Record<string, unknown>>;
  };
};

export type AdminAnalytics = Awaited<ReturnType<typeof getAdminAnalytics>>;
