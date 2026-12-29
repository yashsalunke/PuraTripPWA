import type { TransactionActivity } from './transactionActivity';
import { formatExpensePayers, formatSplitShares, getExpenseContributions, getExpensePayerSelection, paymentLabel } from './tripUtils';

// Formats transaction amounts for activity labels without changing stored values.
const formatAmount = (amount: number) => `₹${Math.round(amount).toLocaleString('en-IN')}`;

// Converts an activity record into readable change lines; it affects Timeline presentation only.
export const describeTransactionActivity = (
  activity: TransactionActivity,
  getUserName: (email: string) => string,
) => {
  const title = `${getUserName(activity.actor)} ${activity.action === 'deleted' ? 'deleted' : 'edited'} ${activity.transactionType}`;
  const changes: string[] = [];
  const addChange = (label: string, before: string, after: string) => {
    if (before !== after) changes.push(`${label}: ${before} → ${after}`);
  };
  const addUserChange = (label: string, before: string, after: string) => {
    if (before === after) return;
    const beforeName = getUserName(before);
    const afterName = getUserName(after);
    const sameName = beforeName === afterName;
    changes.push(`${label}: ${sameName ? `${beforeName} (${before})` : beforeName} → ${sameName ? `${afterName} (${after})` : afterName}`);
  };

  if (activity.transactionType === 'expense') {
    const { before, after } = activity;
    const expense = after || before;
    const subtitle = `${expense.description} · ${formatAmount(expense.amount)} · Paid by ${formatExpensePayers(expense, getUserName, formatAmount)}`;

    if (activity.action === 'updated' && after) {
      addChange('Description', before.description, after.description);
      addChange('Amount', formatAmount(before.amount), formatAmount(after.amount));
      const breakdown = (snapshot: typeof before) => {
        const selection = getExpensePayerSelection(snapshot);
        return getExpenseContributions(snapshot).sort((a, b) => a.email.localeCompare(b.email))
          .map(({ email, amount }) => {
            const label = paymentLabel(selection, email, formatAmount);
            return `${getUserName(email)} (${label ? label + ' = ' : ''}${formatAmount(amount)})`;
          }).join(', ');
      };
      const hasBreakdown = (snapshot: typeof before) => getExpensePayerSelection(snapshot).mode !== 'equal';
      if (hasBreakdown(before) || hasBreakdown(after)) {
        addChange('Paid by', breakdown(before), breakdown(after));
      } else {
        addUserChange('Paid by', before.paidBy, after.paidBy);
      }
      const split = (snapshot: typeof before) => formatSplitShares(snapshot, getUserName, formatAmount);
      if (split(before) || split(after)) addChange('Shares', split(before) || 'No shares', split(after) || 'No shares');
      addChange('Category', before.category || 'Other', after.category || 'Other');
      const beforeMembers = [...before.splitWith].sort();
      const afterMembers = [...after.splitWith].sort();
      if (JSON.stringify(beforeMembers) !== JSON.stringify(afterMembers)) {
        const memberNames = (members: string[], showEmail = false) => members.length
          ? members.map((email) => showEmail ? `${getUserName(email)} (${email})` : getUserName(email)).sort((a, b) => a.localeCompare(b)).join(', ')
          : 'All members';
        const sameNames = memberNames(beforeMembers) === memberNames(afterMembers);
        changes.push(`Split with: ${memberNames(beforeMembers, sameNames)} → ${memberNames(afterMembers, sameNames)}`);
      }
    }

    return { title, subtitle, changes };
  }

  const { before, after } = activity;
  const payment = after || before;
  const subtitle = `${formatAmount(payment.amount)} · ${getUserName(payment.fromUser)} paid ${getUserName(payment.toUser)}${payment.method ? ` · ${payment.method}` : ''}`;

  if (activity.action === 'updated' && after) {
    addChange('Amount', formatAmount(before.amount), formatAmount(after.amount));
    addUserChange('From', before.fromUser, after.fromUser);
    addUserChange('To', before.toUser, after.toUser);
    addChange('Method', before.method || 'Not specified', after.method || 'Not specified');
  }

  return { title, subtitle, changes };
};
