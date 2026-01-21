interface Expense {
  id: string;
  description: string;
  amount: number;
  paidBy: string;
  splitWith?: string[];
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

export const calculateBalances = (expenses: Expense[], payments: Payment[], trip: Trip): Record<string, number> => {
  const balances: Record<string, number> = {};

  // Initialize balances
  trip.users.forEach(email => {
    balances[email] = 0;
  });

  // Add expenses
  expenses.forEach(expense => {
    balances[expense.paidBy] += expense.amount;
    const splitUsers = expense.splitWith && expense.splitWith.length > 0 ? expense.splitWith : trip.users;
    const splitAmount = expense.amount / splitUsers.length;
    splitUsers.forEach(email => {
      balances[email] -= splitAmount;
    });
  });

  // Adjust for payments
  payments.forEach(payment => {
    balances[payment.fromUser] -= payment.amount;
    balances[payment.toUser] += payment.amount;
  });

  return balances;
};

export const calculateSettlementSuggestions = (expenses: Expense[], payments: Payment[], trip: Trip): Array<{ from: string; to: string; amount: number }> => {
  const balances = calculateBalances(expenses, payments, trip);
  const suggestions: Array<{ from: string; to: string; amount: number }> = [];

  // Separate debtors (negative balances) and creditors (positive balances)
  const debtors = Object.entries(balances)
    .filter(([, balance]) => balance < -0.01) // Account for floating point precision
    .map(([email, balance]) => ({ email, amount: Math.abs(balance) }))
    .sort((a, b) => b.amount - a.amount); // Sort by amount owed (descending)

  const creditors = Object.entries(balances)
    .filter(([, balance]) => balance > 0.01) // Account for floating point precision
    .map(([email, balance]) => ({ email, amount: balance }))
    .sort((a, b) => b.amount - a.amount); // Sort by amount owed (descending)

  // Greedy algorithm: match largest debtor with largest creditor
  let i = 0, j = 0;
  while (i < debtors.length && j < creditors.length) {
    const debtor = debtors[i];
    const creditor = creditors[j];

    const settlementAmount = Math.min(debtor.amount, creditor.amount);

    if (settlementAmount > 0.01) { // Only suggest meaningful payments
      suggestions.push({
        from: debtor.email,
        to: creditor.email,
        amount: Math.round(settlementAmount * 100) / 100 // Round to 2 decimal places
      });
    }

    // Update remaining amounts
    debtor.amount -= settlementAmount;
    creditor.amount -= settlementAmount;

    // Move to next debtor/creditor if their amount is settled
    if (debtor.amount <= 0.01) i++;
    if (creditor.amount <= 0.01) j++;
  }

  return suggestions;
};