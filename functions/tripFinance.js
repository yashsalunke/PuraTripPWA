// The only place trip balances and settlements are calculated. Web and Android display
// trips/{tripId}/finance/summary, which clients can read but never write.
const admin = require('firebase-admin');
const { calculateBalances, calculateExpenseShares, calculateSettlementSuggestions, expensePayer, getExpenseContributions, paymentFrom, paymentTo } = require('./expenseMath.mjs');

const SUMMARY_VERSION = 1;
const number = (value) => (Number.isFinite(value) ? value : 0);
const millis = (value) => (typeof value?.toMillis === 'function' ? value.toMillis() : 0);

/** Pure: records must be in the clients' order (newest first), because it breaks ties between equal balances. */
function buildFinanceSummary(users, guests, expenses, payments) {
  const participants = [...new Set([
    ...(Array.isArray(users) ? users : []).filter((id) => typeof id === 'string' && id.trim()),
    ...guests.filter((guest) => !String(guest.mergedInto || '').trim()).map((guest) => guest.id),
  ])];
  const trip = { users: participants };
  const balances = calculateBalances(expenses, payments, trip);
  const paid = new Map();
  const share = new Map();
  const active = new Map();
  const categories = new Map();
  const add = (map, id, amount) => map.set(id, (map.get(id) || 0) + amount);
  const touch = (id, record) => {
    if (id) active.set(id, Math.max(active.get(id) || 0, millis(record.timestamp), millis(record.updatedAt)));
  };
  let totalAmount = 0;
  let paymentTotal = 0;
  for (const expense of expenses) {
    const payers = getExpenseContributions(expense);
    for (const { email, amount } of payers) { add(paid, email, amount); touch(email, expense); }
    for (const { email, amount } of calculateExpenseShares(expense, trip, payers.length > 1)) { add(share, email, amount); touch(email, expense); }
    touch(expensePayer(expense), expense);
    add(categories, typeof expense.category === 'string' && expense.category.trim() ? expense.category : 'Other', number(expense.amount));
    totalAmount += number(expense.amount);
  }
  for (const payment of payments) {
    touch(paymentFrom(payment), payment);
    touch(paymentTo(payment), payment);
    paymentTotal += number(payment.amount);
  }
  return {
    version: SUMMARY_VERSION,
    // Arrays keep display order; Firestore maps do not.
    people: Object.entries(balances).map(([id, balance]) => ({
      id, balance, paid: paid.get(id) || 0, share: share.get(id) || 0, lastActivityAt: active.get(id) || 0,
    })),
    settlements: calculateSettlementSuggestions(expenses, payments, trip),
    categories: [...categories].map(([name, amount]) => ({ name, amount })),
    totalAmount,
    paymentTotal,
    expenseCount: expenses.length,
    paymentCount: payments.length,
  };
}

/** Recalculate one trip. The transaction serialises overlapping triggers, so an older one cannot win. */
async function recomputeTripFinance(tripId) {
  const db = admin.firestore();
  const tripRef = db.doc(`trips/${tripId}`);
  const summaryRef = tripRef.collection('finance').doc('summary');
  return db.runTransaction(async (transaction) => {
    const trip = await transaction.get(tripRef);
    if (!trip.exists) {
      transaction.delete(summaryRef);
      return null;
    }
    const ordered = (name) => transaction.get(tripRef.collection(name).orderBy('timestamp', 'desc'));
    const [expenses, payments, guests] = await Promise.all([
      ordered('expenses'), ordered('payments'), transaction.get(tripRef.collection('dummyUsers')),
    ]);
    const rows = (snapshot) => snapshot.docs.map((entry) => ({ ...entry.data(), id: entry.id }));
    const summary = buildFinanceSummary(trip.data().users, rows(guests), rows(expenses), rows(payments));
    transaction.set(summaryRef, { ...summary, computedAt: admin.firestore.FieldValue.serverTimestamp() });
    // Older app versions still read these totals from the trip itself.
    transaction.update(tripRef, {
      totalAmount: summary.totalAmount,
      expenseCount: summary.expenseCount,
      paymentCount: summary.paymentCount,
      balanceSummary: Object.fromEntries(summary.people.map(({ id, balance }) => [id, balance])),
    });
    return summary;
  }, { maxAttempts: 10 });
}

/** Trip edits only matter to finance when membership changes; this also stops our own update from looping. */
function membershipChanged(change) {
  const users = (snapshot) => (snapshot.exists ? JSON.stringify(snapshot.data().users || []) : null);
  return users(change.before) !== users(change.after);
}

module.exports = { buildFinanceSummary, recomputeTripFinance, membershipChanged };
