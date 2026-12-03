import { allocateEqualContributions, calculateBalances, getExpenseContributions } from '../../functions/expenseMath.mjs';
import type { ExpenseFunding } from '../../functions/expenseMath.mjs';

export { calculateBalances, calculateExpenseShares, getExpenseContributions } from '../../functions/expenseMath.mjs';
export type { ExpenseFunding };

interface Expense extends ExpenseFunding {
  splitWith?: string[];
  splitMode?: 'equal' | 'percentage' | 'amount';
  splitValues?: Record<string, number>;
}

interface Payment {
  fromUser: string;
  toUser: string;
  amount: number;
}

interface Trip {
  users: string[];
}

export interface ExpensePayerSelection {
  payers: string[];
  mode: 'equal' | 'amount';
  amounts: Record<string, string>;
}

export function getExpensePayerSelection(expense: ExpenseFunding): ExpensePayerSelection {
  const contributions = getExpenseContributions(expense);
  return {
    payers: contributions.map(({ email }) => email),
    mode: contributions.length > 1 ? 'amount' : 'equal',
    amounts: Object.fromEntries(contributions.map(({ email, amount }) => [email, String(amount)])),
  };
}

export function resolveExpensePayers(amount: number, { payers, mode, amounts }: ExpensePayerSelection) {
  if (mode === 'equal' || payers.length < 2) return allocateEqualContributions(amount, payers);
  const contributions = payers.map((email) => ({ email, amount: Number(amounts[email]) }));
  return contributions.every((entry) => Number.isSafeInteger(entry.amount) && entry.amount > 0)
    && contributions.reduce((sum, entry) => sum + entry.amount, 0) === amount
    ? contributions : [];
}

export function formatExpensePayers(
  expense: ExpenseFunding,
  getUserName: (email: string) => string,
  formatAmount?: (amount: number) => string,
) {
  const contributions = getExpenseContributions(expense);
  return contributions.map(({ email, amount }) => formatAmount && contributions.length > 1
    ? `${getUserName(email)} (${formatAmount(amount)})`
    : getUserName(email)).join(', ');
}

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
