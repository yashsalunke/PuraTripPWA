// Android Models.kt prefers current fields, falling back only for absent/null legacy fields.
const participant = id => typeof id === 'string' && id.trim() ? id : '';
const number = value => Number.isFinite(value) ? value : 0;
export const expensePayer = expense => participant(expense.paidBy ?? expense.payer);
export const paymentFrom = payment => participant(payment.fromUser ?? payment.from);
export const paymentTo = payment => participant(payment.toUser ?? payment.to);

export function getExpenseContributions(expense) {
  const amount = number(expense.amount);
  const paidBy = expensePayer(expense);
  const { payerAmounts } = expense;
  const entries = payerAmounts && typeof payerAmounts === 'object' && !Array.isArray(payerAmounts)
    ? Object.entries(payerAmounts).filter(([, value]) => typeof value === 'number') : [];
  if (entries.length && entries.every(([id, value]) => participant(id) && Number.isSafeInteger(value) && value > 0)
    && entries.reduce((sum, [, value]) => sum + value, 0) === amount) {
    return entries.map(([email, amount]) => ({ email, amount }));
  }
  return paidBy ? [{ email: paidBy, amount }] : [];
}

export function allocateEqualContributions(amount, payers) {
  if (!Number.isSafeInteger(amount) || payers.length === 0 || amount < payers.length) return [];
  const base = Math.floor(amount / payers.length);
  const remainder = amount % payers.length;
  return payers.map((email, index) => ({ email, amount: base + Number(index < remainder) }));
}

export function calculateExpenseShares(expense, trip, wholeRupees = true) {
  const splitWith = Array.isArray(expense.splitWith) ? expense.splitWith.filter(id => typeof id === 'string') : [];
  const participants = [...new Set((splitWith.length ? splitWith : trip.users || []).filter(participant))];
  if (!participants.length) return [];
  const total = number(expense.amount);
  if (expense.splitMode === 'amount') {
    return participants.map((email) => {
      const amount = number(expense.splitValues?.[email]);
      return { email, amount: wholeRupees ? Math.round(amount) : amount };
    });
  }

  const percentages = expense.splitMode === 'percentage'
    ? participants.map((email) => Math.max(0, number(expense.splitValues?.[email])))
    : null;
  if (!wholeRupees) {
    return participants.map((email, index) => ({
      email,
      amount: percentages ? total * percentages[index] / 100 : total / participants.length,
    }));
  }

  const roundedTotal = Math.round(total);
  const percentageTotal = percentages?.reduce((sum, value) => sum + value, 0) || 0;
  const exactShares = participants.map((_, index) => percentages && Number.isFinite(percentageTotal) && percentageTotal > 0
    ? roundedTotal * (percentages[index] / percentageTotal)
    : roundedTotal / participants.length);
  const shares = exactShares.map(Math.floor);
  const remainder = roundedTotal - shares.reduce((sum, share) => sum + share, 0);
  const priority = exactShares.map((share, index) => ({ index, fraction: share - shares[index] }))
    .sort((first, second) => second.fraction - first.fraction || first.index - second.index);
  priority.slice(0, Math.max(0, remainder)).forEach(({ index }) => { shares[index] += 1; });
  return participants.map((email, index) => ({
    email,
    amount: shares[index],
    ...(expense.splitMode === 'percentage' ? { percentage: percentages?.[index] ?? 0 } : {}),
  }));
}

// Android 5's Firestore UserDataWriter builds a Java HashMap for payerAmounts.
// SettlementPlanner keeps that iteration order when two existing debts tie.
// Reproduce the bucket order here only, never in the editor or equal split allocation.
function androidPayerBucket(id, capacity) {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (Math.imul(31, hash) + id.charCodeAt(i)) | 0;
  return (hash ^ (hash >>> 16)) & (capacity - 1);
}

function applyExpense(expense, trip, add, replay = false) {
  const contributions = getExpenseContributions(expense);
  if (replay && contributions.length > 1) {
    let capacity = 16;
    while (capacity * 0.75 < contributions.length) capacity *= 2;
    contributions.sort((a, b) => androidPayerBucket(a.email, capacity) - androidPayerBucket(b.email, capacity)
      || compareId(a.email, b.email));
  }
  contributions.forEach(({ email, amount }) => add(email, amount));
  calculateExpenseShares(expense, trip, contributions.length > 1).forEach(({ email, amount }) => add(email, -amount));
}

export function calculateBalances(expenses, payments, trip) {
  const balances = new Map((trip.users || []).filter(Boolean).map((email) => [email, 0]));
  const add = (email, amount) => {
    if (email) balances.set(email, (balances.get(email) || 0) + amount);
  };
  for (const expense of expenses) applyExpense(expense, trip, add, true);
  for (const payment of payments) {
    const amount = number(payment.amount);
    add(paymentFrom(payment), amount);
    add(paymentTo(payment), -amount);
  }
  return Object.fromEntries(balances);
}

// Replay in creation order so a new record only consumes capacity on existing
// transfers when a participant can no longer pay or receive that much.
const compareId = (a, b) => a < b ? -1 : a > b ? 1 : 0;

function event(record, payment) {
  const stamp = record.timestamp;
  const millis = stamp?.seconds != null ? stamp.seconds * 1000
    : Number(stamp?.toMillis?.() ?? stamp ?? 0) || 0;
  return { record, payment, millis, nanos: stamp?.nanoseconds || 0 };
}

// Keep fractional rupees with the participant who earned them. Whole-rupee
// records never change rounding elsewhere, even if the largest balance changes.
function roundedChanges(changes, carry) {
  const fractions = [];
  let total = 0;
  let rawTotal = 0;
  for (const [id, change] of changes) {
    if (!Number.isFinite(change)) return new Map();
    rawTotal += change;
    if (!Number.isInteger(change)) {
      const exact = change + (carry.get(id) || 0);
      const base = Math.floor(exact);
      fractions.push({ id, fraction: exact - base });
      changes.set(id, base);
    }
    total += changes.get(id);
  }
  fractions.sort((a, b) => b.fraction - a.fraction || compareId(a.id, b.id));
  for (const { id, fraction } of fractions) {
    const extra = total < 0 && fraction > 0 ? 1 : 0;
    changes.set(id, changes.get(id) + extra);
    carry.set(id, fraction - extra);
    total += extra;
  }
  // Overlapping groups can pool more than a rupee of earlier rounding.
  // Only then release prior rounding, keeping each person's error below ₹1.
  if (total && Math.abs(rawTotal) < 1e-6) {
    const step = Math.sign(total);
    const candidates = [...carry].filter(([, value]) => value * step < 0)
      .sort(([a, x], [b, y]) => step * (x - y) || compareId(a, b));
    for (const [id, value] of candidates) {
      changes.set(id, (changes.get(id) || 0) - step);
      carry.set(id, value + step);
      total -= step;
      if (!total) break;
    }
  }
  // Keep malformed legacy splits' discrepancies inside the original group.
  if (total) {
    const largest = [...changes].sort(([a, x], [b, y]) => Math.abs(y) - Math.abs(x) || compareId(a, b))[0];
    if (largest) changes.set(largest[0], largest[1] - total);
  }
  return new Map([...changes].filter(([, n]) => n !== 0));
}

// Live Play Store Android (5.0-native): match the largest debtor with the largest creditor.
// Ties keep balance order, and fractions are only rounded for display.
export function calculateSettlementSuggestions(expenses, payments, trip) {
  const balances = Object.entries(calculateBalances(expenses, payments, trip));
  const side = sign => balances.filter(([, n]) => n * sign > 0.5)
    .map(([id, n]) => ({ id, amount: n * sign })).sort((a, b) => b.amount - a.amount);
  const debtors = side(-1);
  const creditors = side(1);
  const result = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const amount = Math.min(debtors[i].amount, creditors[j].amount);
    if (amount > 0.5) result.push({ from: debtors[i].id, to: creditors[j].id, amount });
    debtors[i].amount -= amount;
    creditors[j].amount -= amount;
    if (debtors[i].amount <= 0.5) i++;
    if (creditors[j].amount <= 0.5) j++;
  }
  return result;
}

// Mirrors SettlementPlanner.kt in the newer Android source. Not used by any screen:
// web must keep suggesting what the released Android app suggests.
export function calculateReplaySettlements(expenses, payments, trip) {
  const events = [...expenses.map(row => event(row, false)), ...payments.map(row => event(row, true))];
  events.sort((a, b) => a.millis - b.millis || a.nanos - b.nanos || Number(a.payment) - Number(b.payment)
    || compareId(a.record.id || '', b.record.id || ''));

  const carry = new Map();
  const transfers = new Set();
  const links = new Map();
  function partners(id) {
    if (!links.has(id)) links.set(id, new Map());
    return links.get(id);
  }

  for (const { record, payment } of events) {
    const changes = new Map();
    const add = (id, n) => { if (id) changes.set(id, (changes.get(id) || 0) + n); };
    if (payment) {
      add(paymentFrom(record), number(record.amount));
      add(paymentTo(record), -number(record.amount));
    } else {
      applyExpense(record, trip, add, true);
    }
    const pending = roundedChanges(changes, carry);
    const remaining = id => pending.get(id) || 0;
    const adjust = (row, n) => {
      row.amount += n;
      pending.set(row.from, remaining(row.from) + n);
      pending.set(row.to, remaining(row.to) - n);
      if (row.amount === 0) {
        partners(row.from).delete(row.to);
        partners(row.to).delete(row.from);
        transfers.delete(row);
      }
    };

    // Reduce a direct debt first (especially when recording a payment).
    // Then release any other capacity inside this group before looking outside.
    const internal = [];
    for (const id of pending.keys()) {
      for (const row of partners(id).values()) {
        if (id === row.from && pending.has(row.to)) internal.push(row);
      }
    }
    internal.sort((a, b) => b.amount - a.amount);
    for (const row of internal) {
      const reduction = Math.min(row.amount, remaining(row.from), -remaining(row.to));
      if (reduction > 0) adjust(row, -reduction);
    }
    for (const row of internal) {
      const reduction = Math.min(row.amount, Math.max(remaining(row.from), -remaining(row.to)));
      if (reduction > 0) adjust(row, -reduction);
    }

    // Only shrinking obligations that could not be absorbed internally
    // require outside partners. Prefer one partner covering several people.
    const outside = new Map();
    const reduction = (other, row) => other === row.to ? remaining(row.from) : -remaining(row.to);
    const capacity = new Map();
    for (const id of pending.keys()) {
      for (const [other, row] of partners(id)) {
        if (pending.has(other) || reduction(other, row) <= 0) continue;
        capacity.set(id, (capacity.get(id) || 0) + row.amount);
        if (!outside.has(other)) outside.set(other, []);
        outside.get(other).push(row);
      }
    }
    const score = (id, rows) => rows.reduce((sum, row) => sum +
      Math.min(1, row.amount / reduction(id, row)), 0);
    const priority = [...outside].map(([id, rows]) => ({ id, rows, score: score(id, rows) }))
      .sort((a, b) => b.score - a.score || compareId(a.id, b.id));
    // Remove redundant partners, least useful first. Someone required by one
    // participant may already cover all of another participant's shortfall.
    const participant = (other, row) => other === row.to ? row.from : row.to;
    for (let i = priority.length - 1; i >= 0; i--) {
      const { id, rows } = priority[i];
      if (rows.every(row => capacity.get(participant(id, row)) - row.amount >= reduction(id, row))) {
        for (const row of rows) {
          const user = participant(id, row);
          capacity.set(user, capacity.get(user) - row.amount);
        }
        outside.delete(id);
      }
    }
    for (const { id, rows } of priority) {
      if (!outside.has(id)) continue;
      for (const row of rows) {
        const amount = Math.min(row.amount, reduction(id, row));
        if (amount > 0) adjust(row, -amount);
      }
    }

    // Only residual amounts need matching. Keep one direction and one row per pair.
    const largestFirst = (a, b) => Math.abs(remaining(b)) - Math.abs(remaining(a)) || compareId(a, b);
    const debtors = [...pending.keys()].filter(id => remaining(id) < 0).sort(largestFirst);
    const creditors = [...pending.keys()].filter(id => remaining(id) > 0).sort(largestFirst);
    let i = 0;
    let j = 0;
    while (i < debtors.length && j < creditors.length) {
      const from = debtors[i];
      const to = creditors[j];
      let row = partners(from).get(to);
      if (!row) {
        row = { from, to, amount: 0 };
        partners(from).set(to, row);
        partners(to).set(from, row);
        transfers.add(row);
      }
      adjust(row, Math.min(-remaining(from), remaining(to)));
      if (!remaining(from)) i++;
      if (!remaining(to)) j++;
    }
  }
  return [...transfers];
}
