export function getExpenseContributions(expense) {
  const { amount, paidBy, payerAmounts } = expense;
  const entries = payerAmounts && typeof payerAmounts === 'object' && !Array.isArray(payerAmounts)
    ? Object.entries(payerAmounts) : [];
  if (entries.length && entries.every(([id, value]) => id && Number.isSafeInteger(value) && value > 0)
    && entries.reduce((sum, [, value]) => sum + value, 0) === amount) {
    return entries.map(([email, amount]) => ({ email, amount }));
  }
  return typeof paidBy === 'string' && paidBy ? [{ email: paidBy, amount: Number(amount) || 0 }] : [];
}

export function allocateEqualContributions(amount, payers) {
  if (!Number.isSafeInteger(amount) || payers.length === 0 || amount < payers.length) return [];
  const base = Math.floor(amount / payers.length);
  const remainder = amount % payers.length;
  return payers.map((email, index) => ({ email, amount: base + Number(index < remainder) }));
}

export function calculateExpenseShares(expense, trip, wholeRupees = true) {
  const splitWith = Array.isArray(expense.splitWith) && expense.splitWith.length ? expense.splitWith : trip.users || [];
  const participants = [...new Set(splitWith.filter((id) => typeof id === 'string' && id))];
  if (!participants.length) return [];
  const total = Number(expense.amount) || 0;
  if (expense.splitMode === 'amount' && expense.splitValues) {
    return participants.map((email) => {
      const amount = Number(expense.splitValues[email]) || 0;
      return { email, amount: wholeRupees ? Math.round(amount) : amount };
    });
  }

  const percentages = expense.splitMode === 'percentage' && expense.splitValues
    ? participants.map((email) => Math.max(0, Number(expense.splitValues[email]) || 0))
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

export function calculateBalances(expenses, payments, trip) {
  const balances = new Map((trip.users || []).filter(Boolean).map((email) => [email, 0]));
  const add = (email, amount) => {
    if (email) balances.set(email, (balances.get(email) || 0) + amount);
  };
  for (const expense of expenses) {
    const contributions = getExpenseContributions(expense);
    contributions.forEach(({ email, amount }) => add(email, amount));
    calculateExpenseShares(expense, trip, contributions.length > 1).forEach(({ email, amount }) => add(email, -amount));
  }
  for (const payment of payments) {
    const amount = Number(payment.amount) || 0;
    add(payment.fromUser, amount);
    add(payment.toUser, -amount);
  }
  return Object.fromEntries(balances);
}
