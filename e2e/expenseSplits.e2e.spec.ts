import { expect, test } from '@playwright/test';

for (const width of [390, 1280]) {
  test(`custom payments and independent expense shares at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.route('**/expense-test', route => route.fulfill({
      contentType: 'text/html',
      body: `<meta name="viewport" content="width=device-width"><div id="root"></div><script type="module">
        import React from '/node_modules/.vite/deps/react.js';
        import ReactDOM from '/node_modules/.vite/deps/react-dom_client.js';
        import Dialog from '/src/components/AddExpenseDialog.tsx';
        function Form() {
          const [expensePayers, setExpensePayers] = React.useState({ mode: 'equal', payers: ['Ada'], amounts: {} });
          const [expenseSplitMode, setExpenseSplitMode] = React.useState('equal');
          const [expenseSplitValues, setExpenseSplitValues] = React.useState({});
          return React.createElement(Dialog, {
            open: true, trip: { users: ['Ada', 'Bo', 'Cal'] }, getUserName: id => id,
            expenseDesc: 'Lunch', expenseCategory: 'Food', expenseAmount: '120',
            expensePayers, setExpensePayers, expenseSplitMode, setExpenseSplitMode,
            expenseSplitWith: ['Ada','Bo','Cal'], expenseSplitValues, setExpenseSplitValues
          });
        }
        ReactDOM.createRoot(document.getElementById('root')).render(React.createElement(Form));
      </script>`,
    }));
    await page.goto('/expense-test');
    const select = async (label: string, option: string) => {
      await page.getByRole('combobox', { name: label }).click();
      await page.getByRole('option', { name: option }).click();
    };
    const save = page.getByRole('button', { name: 'Add expense', exact: true });
    await select('How was it paid?', 'By custom amount');
    await page.getByLabel('Payment 1 by Ada').fill('70');
    await page.getByRole('button', { name: 'Add payment by Ada' }).click();
    await expect(save).toBeDisabled();
    await page.getByLabel('Payment 2 by Ada', { exact: true }).fill('50');
    await expect(save).toBeEnabled();
    await page.getByRole('button', { name: 'Remove payment 2 by Ada' }).click();
    await expect(save).toBeDisabled();
    await select('Paid by', 'Bo');
    await page.keyboard.press('Escape');
    await page.getByLabel('Payment 1 by Bo').fill('50');
    await expect(save).toBeEnabled();
    await select('How should it be split?', 'By shares');
    await page.getByLabel('Shares owed by Ada').fill('0');
    await page.getByLabel('Shares owed by Bo').fill('2');
    await expect(page.getByText('₹80', { exact: true })).toBeVisible();
    await select('How was it paid?', 'By shares');
    await page.getByLabel('Shares paid by Bo').fill('3');
    await expect(page.getByText('₹90', { exact: true })).toBeVisible();
    await expect(save).toBeEnabled();
    await page.getByLabel('Shares paid by Bo').fill('0');
    await expect(save).toBeDisabled();
    expect(await page.getByRole('dialog').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  });
}
