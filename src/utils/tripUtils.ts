import { allocateEqualContributions, getExpenseContributions } from '../../functions/expenseMath.mjs';
import type { Expense, ExpenseFunding } from '../../functions/expenseMath.mjs';

// Balances and settlements are calculated by Cloud Functions only; see financeRecords.ts.
export { calculateExpenseShares, getExpenseContributions } from '../../functions/expenseMath.mjs';
export type { ExpenseFunding };

export type SplitMode = NonNullable<Expense['splitMode']> | 'shares';
type Numbers = Record<string, number>;

export interface ExpensePayerSelection {
  payers: string[];
  mode: 'equal' | 'amount' | 'shares';
  amounts: Record<string, string>;
  extraPayments?: Record<string, string[]>;
  shares?: Record<string, string>;
}

const positiveInteger = (n: number) => Number.isSafeInteger(n) && n > 0;

// Use exact remainders. Firestore may reorder maps, so break ties by stable participant ID.
export function allocateByShares(amount: number, ids: string[], weights: Numbers) {
  if (!positiveInteger(amount) || !ids.length || !ids.every(id => positiveInteger(weights[id]))) return [];
  const total = ids.reduce((sum, id) => sum + BigInt(weights[id]), 0n);
  const rows = ids.map(email => {
    const product = BigInt(amount) * BigInt(weights[email]);
    return { email, amount: Number(product / total), remainder: product % total };
  });
  const remaining = amount - rows.reduce((sum, row) => sum + row.amount, 0);
  [...rows].sort((a, b) => a.remainder === b.remainder
    ? (a.email < b.email ? -1 : 1) : a.remainder > b.remainder ? -1 : 1)
    .slice(0, remaining).forEach(row => row.amount++);
  return rows.map(({ email, amount }) => ({ email, amount }));
}

function matchingShares(amount: number, amounts: Numbers, shares?: Numbers) {
  if (!shares || !Object.keys(shares).length || Object.keys(shares).length !== Object.keys(amounts).length) return false;
  const rows = allocateByShares(amount, Object.keys(amounts), shares);
  return rows.length > 0 && rows.every(row => amounts[row.email] === row.amount);
}

export function getExpenseSplitSelection(expense: Expense) {
  const values = expense.splitValues || {};
  if (expense.splitMode === 'amount' && matchingShares(expense.amount, values, expense.splitShares)) {
    return { mode: 'shares' as const, values: expense.splitShares! };
  }
  return { mode: expense.splitMode || 'equal', values };
}

export function getExpensePayerSelection(expense: ExpenseFunding): ExpensePayerSelection {
  const contributions = getExpenseContributions(expense);
  const payers = contributions.map(row => row.email);
  const amounts = Object.fromEntries(contributions.map(row => [row.email, row.amount]));
  const weighted = matchingShares(expense.amount, amounts, expense.payerShares);
  const extraPayments: Record<string, string[]> = {};
  for (const { email, amount } of contributions) {
    const parts = expense.payerPayments?.[email];
    if (!weighted && Array.isArray(parts) && parts.length > 1 && parts.every(positiveInteger)
      && parts.reduce((sum, n) => sum + n, 0) === amount) {
      amounts[email] = parts[0];
      extraPayments[email] = parts.slice(1).map(String);
    }
  }
  return {
    payers, extraPayments,
    mode: weighted ? 'shares' : payers.length > 1 || Object.keys(extraPayments).length ? 'amount' : 'equal',
    amounts: Object.fromEntries(payers.map(id => [id, String(amounts[id])])),
    shares: weighted ? Object.fromEntries(payers.map(id => [id, String(expense.payerShares![id])])) : {},
  };
}

export function paymentEntries(selection: ExpensePayerSelection, id: string) {
  return [selection.amounts[id] ?? '', ...(selection.extraPayments?.[id] ?? [])];
}

export function resolveExpensePayers(amount: number, selection: ExpensePayerSelection) {
  const { payers, mode } = selection;
  if (!positiveInteger(amount) || !payers.length || new Set(payers).size !== payers.length) return [];
  if (mode === 'equal') return allocateEqualContributions(amount, payers);
  if (mode === 'shares') {
    const rows = allocateByShares(amount, payers, payerWeights(selection));
    return rows.every(row => row.amount > 0) ? rows : [];
  }
  const contributions = payers.map(email => {
    const parts = paymentEntries(selection, email).map(Number);
    return { email, amount: parts.every(positiveInteger) ? parts.reduce((sum, n) => sum + n, 0) : 0 };
  });
  return contributions.every(row => positiveInteger(row.amount))
    && contributions.reduce((sum, row) => sum + row.amount, 0) === amount ? contributions : [];
}

const payerWeights = (selection: ExpensePayerSelection) =>
  Object.fromEntries(selection.payers.map(id => [id, Number(selection.shares?.[id] ?? 1)]));

// Materialise shares as custom amounts so older clients and server summaries use identical rupees.
export function resolveExpenseAllocation(amount: number, selection: ExpensePayerSelection,
  mode: SplitMode, ids: string[], values: Numbers) {
  const contributions = resolveExpensePayers(amount, selection);
  if (!contributions.length || !ids.length || new Set(ids).size !== ids.length) return null;
  const splitWith = mode === 'equal' ? ids : ids.filter(id => values[id] > 0);
  if (!splitWith.length) return null;
  const entries = mode === 'equal' ? {} : Object.fromEntries(splitWith.map(id => [id, values[id]]));
  if (mode !== 'equal') {
    if (ids.some(id => {
      const n = values[id] ?? 0;
      return !Number.isFinite(n) || n < 0 || (mode !== 'percentage' && !Number.isSafeInteger(n));
    })) return null;
    const sum = Object.values(entries).reduce((sum, n) => sum + n, 0);
    if ((mode === 'percentage' && Math.abs(sum - 100) > 0.01) || (mode === 'amount' && sum !== amount)) return null;
  }
  const payerPayments: Record<string, number[]> = {};
  if (selection.mode === 'amount') {
    for (const id of selection.payers) {
      const parts = paymentEntries(selection, id);
      if (parts.length > 1) payerPayments[id] = parts.map(Number);
    }
  }
  return {
    paidBy: contributions[0].email,
    payerAmounts: contributions.length > 1 ? Object.fromEntries(contributions.map(row => [row.email, row.amount])) : {},
    payerPayments,
    payerShares: selection.mode === 'shares' ? payerWeights(selection) : {},
    splitWith,
    splitMode: mode === 'shares' ? 'amount' as const : mode,
    splitShares: mode === 'shares' ? entries : {},
    splitValues: mode === 'shares'
      ? Object.fromEntries(allocateByShares(amount, splitWith, entries).map(row => [row.email, row.amount]))
      : entries,
  };
}

export const shareLabel = (n: number) => n === 1 ? '1 share' : `${n} shares`;

export function paymentLabel(selection: ExpensePayerSelection, id: string, format: (n: number) => string) {
  if (selection.mode === 'shares') return shareLabel(Number(selection.shares?.[id]));
  const parts = paymentEntries(selection, id);
  return parts.length > 1 ? parts.map(value => format(Number(value))).join(' + ') : '';
}

export function formatExpensePayers(
  expense: ExpenseFunding,
  getUserName: (email: string) => string,
  formatAmount?: (amount: number) => string,
) {
  const contributions = getExpenseContributions(expense);
  if (!formatAmount) return contributions.map(row => getUserName(row.email)).join(', ');
  const selection = getExpensePayerSelection(expense);
  return contributions.map(({ email, amount }) => {
    const label = paymentLabel(selection, email, formatAmount);
    const details = label ? `${label} = ${formatAmount(amount)}` : contributions.length > 1 ? formatAmount(amount) : '';
    return getUserName(email) + (details ? ` (${details})` : '');
  }).join(', ');
}

export function formatSplitShares(expense: Expense, name: (email: string) => string, format: (n: number) => string) {
  const split = getExpenseSplitSelection(expense);
  if (split.mode !== 'shares') return '';
  return Object.keys(split.values).sort().map(id =>
    `${name(id)} (${shareLabel(split.values[id])} = ${format(expense.splitValues![id])})`).join(', ');
}
