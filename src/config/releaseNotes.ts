// Defines the What's New payload; changing the id causes clients to show the release dialog once.
export const CURRENT_RELEASE = {
  id: '2026-12-03-trip-finance-1',
  title: "What's New",
  subtitle: 'Easier trip expenses and payments',
  highlights: [
    'Open a trip and go straight to Expenses & payments.',
    'Record one expense paid by several people.',
  ],
  sections: [
    {
      title: 'Find expenses and payments faster',
      items: [
        'Trips open to Expenses & payments, with the expense list expanded on mobile.',
        'Use Add expense for trip costs like meals or taxis. Use Record payment for money already paid to another traveller.',
      ],
    },
    {
      title: 'Record a bill paid by several people',
      items: [
        'In Add expense, select everyone who contributed under Who paid?',
        'Choose Equal amounts or enter each person’s contribution under Different amounts.',
        'Choose who shares the cost separately. Expense details show what each person paid, and balances update accordingly.',
      ],
    },
    {
      title: 'Fixes',
      items: [
        'New expenses appear once, with balances reflecting the correct amount.',
        'On desktop, scroll the trip menu independently to reach every section.',
      ],
    },
  ],
};
