// Pure finance calculations are shared by Home, Finances, dashboard summaries,
// and admin preview without reads, writes, or UI side effects.
interface Expense {
  id: string;
  description: string;
  amount: number;
  paidBy: string;
  splitWith?: string[];
  splitMode?: 'equal' | 'percentage' | 'amount';
  splitValues?: Record<string, number>;
}

interface Payment {
  id: string;
  fromUser: string;
  toUser: string;
  amount: number;
}

interface Trip {
  users: string[];
}

// Calculates each member's net balance from complete expenses/payments; consumers use it for badges and settlement views.
export const calculateBalances = (expenses: Expense[], payments: Payment[], trip: Trip): Record<string, number> => {
  const balances: Record<string, number> = {};

  const ensureUser = (email: string) => {
    if (email && !Object.prototype.hasOwnProperty.call(balances, email)) balances[email] = 0;
  };

  // Initialize balances
  (trip.users || []).forEach(ensureUser);

  // Add expenses
  expenses.forEach(expense => {
    ensureUser(expense.paidBy);
    balances[expense.paidBy] += expense.amount;
    const splitUsers = (expense.splitWith && expense.splitWith.length > 0 ? expense.splitWith : (trip.users || []))
      .filter((email, index, users) => email && users.indexOf(email) === index);
    splitUsers.forEach(ensureUser);
    if (splitUsers.length === 0) return;
    if (expense.splitMode === 'percentage' && expense.splitValues) {
      splitUsers.forEach(email => { balances[email] -= expense.amount * (Number(expense.splitValues?.[email] || 0) / 100); });
    } else if (expense.splitMode === 'amount' && expense.splitValues) {
      splitUsers.forEach(email => { balances[email] -= Number(expense.splitValues?.[email] || 0); });
    } else {
      const splitAmount = expense.amount / splitUsers.length;
      splitUsers.forEach(email => { balances[email] -= splitAmount; });
    }
  });

  // Adjust for payments
  payments.forEach(payment => {
    ensureUser(payment.fromUser);
    ensureUser(payment.toUser);
    balances[payment.toUser] -= payment.amount;
    balances[payment.fromUser] += payment.amount;
  });

  return balances;
};

/** Build display-ready whole-rupee shares while keeping equal/percentage totals exact. */
// Allocates one expense across participants; it is pure and drives personal shares and exports.
export const calculateExpenseShares = (expense: Expense, trip: Trip): Array<{ email: string; amount: number; percentage?: number }> => {
  const participants = (expense.splitWith?.length ? expense.splitWith : trip.users)
    .filter((email, index, users) => email && users.indexOf(email) === index);
  if (participants.length === 0) return [];

  if (expense.splitMode === 'amount' && expense.splitValues) {
    return participants.map((email) => ({ email, amount: Math.round(Number(expense.splitValues?.[email] || 0)) }));
  }

  const total = Math.round(Number(expense.amount) || 0);
  const exactShares = participants.map((email) => expense.splitMode === 'percentage' && expense.splitValues
    ? total * Number(expense.splitValues[email] || 0) / 100
    : total / participants.length);
  const roundedShares = exactShares.map((share) => Math.floor(Math.max(0, share)));
  let remainder = total - roundedShares.reduce((sum, share) => sum + share, 0);
  const priority = exactShares
    .map((share, index) => ({ index, fraction: share - Math.floor(share) }))
    .sort((first, second) => second.fraction - first.fraction || first.index - second.index);

  for (let index = 0; remainder > 0 && priority.length > 0; index += 1, remainder -= 1) {
    roundedShares[priority[index % priority.length].index] += 1;
  }
  for (let index = priority.length - 1; remainder < 0 && priority.length > 0; index = index > 0 ? index - 1 : priority.length - 1) {
    const shareIndex = priority[index].index;
    if (roundedShares[shareIndex] > 0) {
      roundedShares[shareIndex] -= 1;
      remainder += 1;
    }
  }

  return participants.map((email, index) => ({
    email,
    amount: roundedShares[index],
    ...(expense.splitMode === 'percentage' ? { percentage: Number(expense.splitValues?.[email] || 0) } : {}),
  }));
};

// Converts balances into payment suggestions; the result drives finance actions without writing data.
export const calculateSettlementSuggestions = (expenses: Expense[], payments: Payment[], trip: Trip): Array<{ from: string; to: string; amount: number }> => {
  const exactBalances = calculateBalances(expenses, payments, trip);
  const balances = Object.fromEntries(Object.entries(exactBalances).map(([email, balance]) => [email, Math.round(balance)]));
  const roundedTotal = Object.values(balances).reduce((total, balance) => total + balance, 0);
  if (roundedTotal !== 0) {
    const adjustmentEmail = Object.entries(exactBalances)
      .sort(([, first], [, second]) => Math.abs(second) - Math.abs(first))[0]?.[0];
    if (adjustmentEmail) balances[adjustmentEmail] -= roundedTotal;
  }
  const suggestions: Array<{ from: string; to: string; amount: number }> = [];

  // Separate debtors (negative balances) and creditors (positive balances)
  const debtors = Object.entries(balances)
    .filter(([, balance]) => balance < 0)
    .map(([email, balance]) => ({ email, amount: Math.abs(balance) }))
    .sort((a, b) => b.amount - a.amount); // Sort by amount owed (descending)

  const creditors = Object.entries(balances)
    .filter(([, balance]) => balance > 0)
    .map(([email, balance]) => ({ email, amount: balance }))
    .sort((a, b) => b.amount - a.amount); // Sort by amount owed (descending)

  // Greedy algorithm: match largest debtor with largest creditor
  let i = 0, j = 0;
  while (i < debtors.length && j < creditors.length) {
    const debtor = debtors[i];
    const creditor = creditors[j];

    const settlementAmount = Math.min(debtor.amount, creditor.amount);

    if (settlementAmount > 0) {
      suggestions.push({
        from: debtor.email,
        to: creditor.email,
        amount: settlementAmount
      });
    }

    // Update remaining amounts
    debtor.amount -= settlementAmount;
    creditor.amount -= settlementAmount;

    // Move to next debtor/creditor if their amount is settled
    if (debtor.amount <= 0) i++;
    if (creditor.amount <= 0) j++;
  }

  return suggestions;
};
