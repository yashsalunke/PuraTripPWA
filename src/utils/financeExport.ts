type TimestampLike = { toDate?: () => Date } | Date | string | number | null | undefined;

interface FinanceExpense {
  description: string;
  amount: number;
  paidBy: string;
  splitWith?: string[];
  category?: string;
  timestamp?: TimestampLike;
}

interface FinancePayment {
  fromUser: string;
  toUser: string;
  amount: number;
  method?: string;
  timestamp?: TimestampLike;
}

interface FinanceSettlement { from: string; to: string; amount: number }

export interface FinanceExportData {
  tripName: string;
  expenses: FinanceExpense[];
  payments: FinancePayment[];
  settlements: FinanceSettlement[];
  getUserName: (email: string) => string;
}

const toDate = (value: TimestampLike) => {
  if (!value) return null;
  if (value instanceof Date) return value;
  if (typeof value === 'string' || typeof value === 'number') return new Date(value);
  return value.toDate ? value.toDate() : null;
};

const dateText = (value: TimestampLike) => {
  const date = toDate(value);
  return date && !Number.isNaN(date.getTime()) ? date.toLocaleString('en-IN') : '';
};

const csvCell = (value: unknown) => `"${String(value ?? '').replace(/"/g, '""')}"`;
const amountText = (amount: number) => Math.round(Number(amount) || 0).toLocaleString('en-IN');

export const buildFinanceCsv = ({ tripName, expenses, payments, settlements, getUserName }: FinanceExportData) => {
  const rows: Array<Array<string | number>> = [
    ['PuraTrip Finance Report', tripName],
    ['Type', 'Description', 'From / Paid by', 'To / Split with', 'Category / Method', 'Amount (INR)', 'Date'],
    ...expenses.map((expense) => [
      'Expense', expense.description, getUserName(expense.paidBy),
      (expense.splitWith || []).map(getUserName).join(', '), expense.category || 'Other',
      Math.round(expense.amount), dateText(expense.timestamp),
    ]),
    ...payments.map((payment) => [
      'Payment', '', getUserName(payment.fromUser), getUserName(payment.toUser),
      payment.method || '', Math.round(payment.amount), dateText(payment.timestamp),
    ]),
    ...settlements.map((settlement) => [
      'Suggested settlement', '', getUserName(settlement.from), getUserName(settlement.to),
      '', Math.round(settlement.amount), '',
    ]),
  ];
  return `\uFEFF${rows.map((row) => row.map(csvCell).join(',')).join('\r\n')}`;
};

const pdfSafe = (value: unknown) => String(value ?? '')
  .normalize('NFKD')
  .replace(/[^\x20-\x7E]/g, '')
  .replace(/\\/g, '\\\\')
  .replace(/\(/g, '\\(')
  .replace(/\)/g, '\\)');

const clip = (value: string, length = 88) => value.length > length ? `${value.slice(0, length - 3)}...` : value;

export const buildFinancePdf = ({ tripName, expenses, payments, settlements, getUserName }: FinanceExportData) => {
  const lines = [
    'PuraTrip Finance Report',
    `Trip: ${tripName}`,
    `Generated: ${new Date().toLocaleString('en-IN')}`,
    '',
    `Expenses (${expenses.length})`,
    ...expenses.map((expense) => clip(`${dateText(expense.timestamp)} | ${expense.description} | INR ${amountText(expense.amount)} | Paid by ${getUserName(expense.paidBy)} | ${expense.category || 'Other'}`)),
    '',
    `Payments (${payments.length})`,
    ...payments.map((payment) => clip(`${dateText(payment.timestamp)} | ${getUserName(payment.fromUser)} paid ${getUserName(payment.toUser)} | INR ${amountText(payment.amount)} | ${payment.method || 'Not specified'}`)),
    '',
    `Suggested settlements (${settlements.length})`,
    ...settlements.map((settlement) => clip(`${getUserName(settlement.from)} pays ${getUserName(settlement.to)} | INR ${amountText(settlement.amount)}`)),
  ].map(pdfSafe);

  const pageLines: string[][] = [];
  for (let index = 0; index < lines.length; index += 44) pageLines.push(lines.slice(index, index + 44));
  if (pageLines.length === 0) pageLines.push(['PuraTrip Finance Report']);

  const objects: string[] = [];
  const pageIds = pageLines.map((_, index) => 4 + index * 2);
  objects[0] = '<< /Type /Catalog /Pages 2 0 R >>';
  objects[1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;
  objects[2] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>';

  pageLines.forEach((page, index) => {
    const pageId = pageIds[index];
    const contentId = pageId + 1;
    const commands = `BT\n/F1 10 Tf\n45 750 Td\n${page.map((line, lineIndex) => `${lineIndex ? '0 -16 Td\n' : ''}(${line}) Tj`).join('\n')}\nET`;
    objects[pageId - 1] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${contentId} 0 R >>`;
    objects[contentId - 1] = `<< /Length ${commands.length} >>\nstream\n${commands}\nendstream`;
  });

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets[index + 1] = pdf.length;
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  pdf += offsets.slice(1).map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('');
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return pdf;
};

export const downloadFinanceFile = (content: string, filename: string, mimeType: string) => {
  const url = URL.createObjectURL(new Blob([content], { type: mimeType }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
};
