export interface ExpenseFunding {
  amount: number;
  paidBy: string;
  payerAmounts?: Record<string, number>;
  payerPayments?: Record<string, number[]>;
  payerShares?: Record<string, number>;
}

export function expensePayer(data: { paidBy?: unknown; payer?: unknown }): string;
export function paymentFrom(data: { fromUser?: unknown; from?: unknown }): string;
export function paymentTo(data: { toUser?: unknown; to?: unknown }): string;

export interface Expense extends ExpenseFunding {
  splitShares?: Record<string, number>;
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

interface Contribution {
  email: string;
  amount: number;
}

export function getExpenseContributions(expense: ExpenseFunding): Contribution[];
export function allocateEqualContributions(amount: number, payers: string[]): Contribution[];
export function calculateExpenseShares(expense: Expense, trip: Trip, wholeRupees?: boolean): Array<Contribution & { percentage?: number }>;
export function calculateBalances(expenses: Expense[], payments: Payment[], trip: Trip): Record<string, number>;

interface DatedRecord {
  id?: string;
  timestamp?: { seconds: number; nanoseconds: number } | Date | number | null;
}

export function calculateSettlementSuggestions(
  expenses: (Expense & DatedRecord)[], payments: (Payment & DatedRecord)[], trip: Trip,
): Array<{ from: string; to: string; amount: number }>;
export const calculateReplaySettlements: typeof calculateSettlementSuggestions;
