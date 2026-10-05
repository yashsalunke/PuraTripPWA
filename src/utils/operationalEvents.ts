import { httpsCallable } from 'firebase/functions';
import { auth, functions } from '../firebase/config';

export type OperationalSeverity = 'info' | 'warning' | 'error' | 'critical';
export type OperationalStatus = 'open' | 'resolved';
export type OperationalSource = 'frontend' | 'upload' | 'function' | 'notification';

export interface OperationalEvent {
  id: string;
  source: OperationalSource;
  severity: OperationalSeverity;
  status: OperationalStatus;
  eventType: string;
  message: string;
  tripId?: string | null;
  route?: string | null;
  uid?: string | null;
  email?: string | null;
  metadata: Record<string, string | number | boolean | null>;
  createdAtMillis: number | null;
  resolvedAtMillis: number | null;
  resolvedBy?: string | null;
  occurrenceCount?: number;
}

export interface OperationalEventFilters {
  status?: OperationalStatus | 'all';
  source?: OperationalSource | 'all';
  severity?: OperationalSeverity | 'all';
  limit?: number;
}

const reportCallable = httpsCallable(functions, 'reportClientOperationalEvent');
const listCallable = httpsCallable(functions, 'getOperationalEvents');
const updateCallable = httpsCallable(functions, 'updateOperationalEventStatus');

// Removes unsupported/oversized metadata before an operational event is persisted.
const cleanMetadata = (metadata: Record<string, unknown>) => Object.fromEntries(
  Object.entries(metadata).slice(0, 12).map(([key, value]) => [
    key.slice(0, 40),
    typeof value === 'string' ? value.slice(0, 300) : typeof value === 'number' || typeof value === 'boolean' || value === null ? value : String(value).slice(0, 300),
  ])
);

// Normalizes unknown thrown values into stable logging fields without mutating the error.
export const getErrorDetails = (error: unknown) => {
  if (error instanceof Error) {
    return { message: error.message || error.name, stack: error.stack?.slice(0, 1200) || '' };
  }
  return { message: String(error || 'Unknown error'), stack: '' };
};

// Records a sanitized operational event; the write feeds admin diagnostics and does not alter product records.
export const reportOperationalEvent = (
  eventType: string,
  message: string,
  options: {
    source?: Extract<OperationalSource, 'frontend' | 'upload'>;
    severity?: OperationalSeverity;
    tripId?: string;
    metadata?: Record<string, unknown>;
  } = {}
) => {
  if (!auth.currentUser) return;
  void reportCallable({
    eventType,
    message: message.slice(0, 500),
    source: options.source || 'frontend',
    severity: options.severity || 'error',
    tripId: options.tripId || null,
    route: window.location.pathname,
    metadata: cleanMetadata(options.metadata || {}),
  }).catch(() => {
    // Monitoring must never interrupt the user flow.
  });
};

// Loads filtered operational events for admin monitoring; caller state controls display/loading.
export const getOperationalEvents = async (filters: OperationalEventFilters = {}) => {
  const response = await listCallable(filters);
  return response.data as { events: OperationalEvent[]; openCount: number; totalCount: number };
};

// Updates an event's admin status; downstream panels reflect the new operational workflow state.
export const updateOperationalEventStatus = async (eventId: string, status: OperationalStatus) => {
  await updateCallable({ eventId, status });
};
