export interface ExpenseFunding {
  amount: number;
  paidBy: string;
  payerAmounts?: Record<string, number>;
}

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

interface Contribution {
  email: string;
  amount: number;
}

export function getExpenseContributions(expense: ExpenseFunding): Contribution[];
export function allocateEqualContributions(amount: number, payers: string[]): Contribution[];
export function calculateExpenseShares(expense: Expense, trip: Trip, wholeRupees?: boolean): Array<Contribution & { percentage?: number }>;
export function calculateBalances(expenses: Expense[], payments: Payment[], trip: Trip): Record<string, number>;
