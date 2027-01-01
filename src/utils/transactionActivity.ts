import { expensePayer, paymentFrom, paymentTo, type Expense as ExpenseAllocation } from '../../functions/expenseMath.mjs';
import { collection, doc, runTransaction, serverTimestamp } from 'firebase/firestore';
import type { DocumentData, Firestore } from 'firebase/firestore';

export type TimestampLike = { toDate?: () => Date } | Date | string | number | null | undefined;

export interface ExpenseSnapshot extends ExpenseAllocation {
  description: string;
  splitWith: string[];
  category: string;
}

export interface PaymentSnapshot {
  fromUser: string;
  toUser: string;
  amount: number;
  method: string;
}

interface ActivityBase {
  id: string;
  action: 'updated' | 'deleted';
  actor: string;
  timestamp?: TimestampLike;
}

export type TransactionActivity = ActivityBase & { transactionId: string } & (
  | { transactionType: 'expense'; before: ExpenseSnapshot; after: ExpenseSnapshot | null }
  | { transactionType: 'payment'; before: PaymentSnapshot; after: PaymentSnapshot | null }
);

export type TripNameActivity = ActivityBase & {
  activityType: 'trip_name_changed';
  action: 'updated';
  beforeName: string;
  afterName: string;
};

export type TripActivity = TransactionActivity | TripNameActivity;

type TransactionChange = {
  transactionId: string;
  actor: string;
  actorUid: string;
} & (
  | { transactionType: 'expense'; after: ExpenseSnapshot | null }
  | { transactionType: 'payment'; after: PaymentSnapshot | null }
);

// Captures the normalized expense state used by audit history and retry reconciliation.
const expenseSnapshot = (data: DocumentData, tripUsers: string[]): ExpenseSnapshot => ({
  description: data.description || '',
  amount: data.amount,
  paidBy: expensePayer(data),
  ...(data.payerAmounts && { payerAmounts: data.payerAmounts }),
  ...(data.payerPayments && { payerPayments: data.payerPayments }),
  ...(data.payerShares && { payerShares: data.payerShares }),
  ...(data.splitShares && { splitShares: data.splitShares }),
  splitWith: data.splitWith?.length ? [...data.splitWith] : [...tripUsers],
  category: data.category || 'Other',
  splitMode: data.splitMode || 'equal',
  splitValues: data.splitValues || {},
});

// Captures the normalized payment state used by audit history and retry reconciliation.
const paymentSnapshot = (data: DocumentData): PaymentSnapshot => ({
  fromUser: paymentFrom(data),
  toUser: paymentTo(data),
  amount: data.amount,
  method: data.method || '',
});

/** Save the mutation and its history together, reading the latest transaction on retries. */
// Atomically changes an expense/payment and writes its activity event; downstream Timeline reads the event.
export const changeTransactionWithActivity = async (
  db: Firestore,
  tripId: string,
  change: TransactionChange,
  tripUsers: string[],
) => {
  if (!change.actor || !change.actorUid) throw new Error('Sign in again to change this transaction.');

  const transactionRef = doc(db, 'trips', tripId, `${change.transactionType}s`, change.transactionId);
  const activityRef = doc(collection(db, 'trips', tripId, 'transactionActivity'));

  await runTransaction(db, async (transaction) => {
    const current = await transaction.get(transactionRef);
    if (!current.exists()) {
      throw new Error('This transaction has already been deleted.');
    }

    const before = change.transactionType === 'expense'
      ? expenseSnapshot(current.data(), tripUsers)
      : paymentSnapshot(current.data());

    if (change.after) {
      transaction.update(transactionRef, { ...change.after, updatedByUid: change.actorUid, updatedAt: serverTimestamp() });
    } else {
      transaction.delete(transactionRef);
    }

    transaction.set(activityRef, {
      transactionId: change.transactionId,
      transactionType: change.transactionType,
      action: change.after ? 'updated' : 'deleted',
      actor: change.actor,
      actorUid: change.actorUid,
      before,
      after: change.after,
      timestamp: serverTimestamp(),
    });
  });
};

/** Rename a trip and preserve the exact before/after names in Timeline atomically. */
// Renames a trip and records before/after values so Timeline can explain the change.
export const changeTripNameWithActivity = async (
  db: Firestore,
  tripId: string,
  actor: string,
  requestedName: string,
) => {
  if (!actor) throw new Error('Sign in again to rename this trip.');

  const nextName = requestedName.trim();
  if (!nextName) throw new Error('Trip name cannot be empty.');

  const tripRef = doc(db, 'trips', tripId);
  const activityRef = doc(collection(db, 'trips', tripId, 'transactionActivity'));

  return runTransaction(db, async (transaction) => {
    const current = await transaction.get(tripRef);
    if (!current.exists()) throw new Error('This trip no longer exists.');

    const trip = current.data();
    const beforeName = String(trip.name || '').trim();
    if (beforeName === nextName) {
      return { changed: false, beforeName, afterName: nextName, users: [...(trip.users || [])] as string[] };
    }

    transaction.update(tripRef, { name: nextName });
    transaction.set(activityRef, {
      activityType: 'trip_name_changed',
      action: 'updated',
      actor,
      beforeName,
      afterName: nextName,
      timestamp: serverTimestamp(),
    });

    return { changed: true, beforeName, afterName: nextName, users: [...(trip.users || [])] as string[] };
  });
};
