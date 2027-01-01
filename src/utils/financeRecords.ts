import { collection, doc, onSnapshot, onSnapshotsInSync, orderBy, query, type Firestore, type QueryDocumentSnapshot, type QuerySnapshot } from 'firebase/firestore';
import { expensePayer, paymentFrom, paymentTo } from '../../functions/expenseMath.mjs';
import type { DummyTripUser, TripExpense, TripPayment } from '../features/trip/tripWorkspaceTypes';

export interface FinanceRecords {
  expenses: TripExpense[];
  payments: TripPayment[];
  dummyUsers: DummyTripUser[];
}

/** Written only by Cloud Functions (functions/tripFinance.js) at trips/{tripId}/finance/summary. */
export interface FinanceSummary {
  people: Array<{ id: string; balance: number; paid: number; share: number; lastActivityAt: number }>;
  settlements: Array<{ from: string; to: string; amount: number }>;
  categories: Array<{ name: string; amount: number }>;
  totalAmount: number;
  paymentTotal: number;
  expenseCount: number;
  paymentCount: number;
}

/** Publishes null until the server has written this trip's summary. Cached summaries stay readable offline. */
export function watchFinanceSummary(db: Firestore, tripId: string,
  publish: (summary: FinanceSummary | null) => void, fail: (error: Error) => void) {
  return onSnapshot(doc(db, 'trips', tripId, 'finance', 'summary'),
    snapshot => publish(snapshot.exists() ? snapshot.data() as FinanceSummary : null), fail);
}

/** False for the moment between saving a record and the server publishing the recalculated summary. */
export function summaryIsCurrent(summary: FinanceSummary, { expenses, payments }: FinanceRecords) {
  const total = (rows: Array<{ amount: number }>) => rows.reduce((sum, row) => sum + row.amount, 0);
  return summary.expenseCount === expenses.length && summary.paymentCount === payments.length
    && Math.abs(summary.totalAmount - total(expenses)) < 0.01 && Math.abs(summary.paymentTotal - total(payments)) < 0.01;
}

// Keep Firestore IDs and Timestamp precision. Older documents may also contain a stale id.
function expense(entry: QueryDocumentSnapshot): TripExpense {
  const data = entry.data();
  return { ...data, id: entry.id, paidBy: expensePayer(data), amount: Number.isFinite(data.amount) ? data.amount : 0,
    description: typeof data.description === 'string' ? data.description : '',
    splitWith: Array.isArray(data.splitWith) ? data.splitWith.filter(id => typeof id === 'string') : [],
    timestamp: data.timestamp?.seconds != null ? data.timestamp : undefined };
}

function payment(entry: QueryDocumentSnapshot): TripPayment {
  const data = entry.data();
  return { ...data, id: entry.id, fromUser: paymentFrom(data), toUser: paymentTo(data),
    amount: Number.isFinite(data.amount) ? data.amount : 0,
    timestamp: data.timestamp?.seconds != null ? data.timestamp : undefined };
}

export function participantIds(users: string[], dummyUsers: DummyTripUser[]) {
  return [...new Set([...users, ...dummyUsers.filter(user => !user.mergedInto?.trim()).map(user => user.id)])];
}

// Match the Android workspace queries. Never calculate from a partial cache, a
// truncated history, or only one side of a multi-collection update.
export function watchFinanceRecords(db: Firestore, tripId: string,
  publish: (records: FinanceRecords | null) => void, fail: (error: Error) => void) {
  const ref = (name: string) => collection(db, 'trips', tripId, name);
  const ordered = (name: string) => query(ref(name), orderBy('timestamp', 'desc'));
  const options = { includeMetadataChanges: true };
  const waiting = new Set(['expenses', 'payments', 'dummyUsers']);
  let active = true;
  let changed = false;
  let records: FinanceRecords = { expenses: [], payments: [], dummyUsers: [] };
  function receive<K extends keyof FinanceRecords>(key: K, read: (entry: QueryDocumentSnapshot) => FinanceRecords[K][number]) {
    return (snapshot: QuerySnapshot) => {
      changed = true;
      if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) {
        waiting.add(key);
        return;
      }
      waiting.delete(key);
      records = { ...records, [key]: snapshot.docs.map(read) };
    };
  }
  const stops: Array<() => void> = [];
  const close = () => {
    active = false;
    stops.splice(0).forEach(stop => stop());
  };
  const failed = (error: Error) => {
    if (!active) return;
    close();
    fail(error);
  };
  stops.push(
    onSnapshot(ordered('expenses'), options, receive('expenses', expense), failed),
    onSnapshot(ordered('payments'), options, receive('payments', payment), failed),
    onSnapshot(ref('dummyUsers'), options, receive('dummyUsers', entry => ({ ...entry.data(), id: entry.id } as DummyTripUser)), failed),
    onSnapshotsInSync(db, () => {
      if (!active || !changed) return;
      changed = false;
      publish(waiting.size ? null : records);
    }),
  );
  return close;
}
