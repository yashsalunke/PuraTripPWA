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

// Android 5 still calculates locally and lists payers in Java HashMap order. That order only
// decides ties between people who are no longer trip members.
function androidPayerBucket(id, capacity) {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (Math.imul(31, hash) + id.charCodeAt(i)) | 0;
  return (hash ^ (hash >>> 16)) & (capacity - 1);
}

function applyExpense(expense, trip, add) {
  const contributions = getExpenseContributions(expense);
  if (contributions.length > 1) {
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
  for (const expense of expenses) applyExpense(expense, trip, add);
  for (const payment of payments) {
    const amount = number(payment.amount);
    add(paymentFrom(payment), amount);
    add(paymentTo(payment), -amount);
  }
  return Object.fromEntries(balances);
}

const compareId = (a, b) => a < b ? -1 : a > b ? 1 : 0;

// Same method as Play Store Android 5.0-native: match the largest debtor with the largest creditor.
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
