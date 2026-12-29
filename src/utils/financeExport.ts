import type { Expense as ExpenseAllocation } from '../../functions/expenseMath.mjs';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { formatExpensePayers, formatSplitShares } from './tripUtils';

type TimestampLike = { toDate?: () => Date } | Date | string | number | null | undefined;
interface FinanceExpense extends ExpenseAllocation { description: string; category?: string; timestamp?: TimestampLike; }
interface FinancePayment { fromUser: string; toUser: string; amount: number; method?: string; timestamp?: TimestampLike; }
interface FinanceSettlement { from: string; to: string; amount: number }
export interface FinanceExportData { tripName: string; expenses: FinanceExpense[]; payments: FinancePayment[]; settlements: FinanceSettlement[]; getUserName: (email: string) => string; }

// Converts Firestore/date-like values for export formatting without changing source records.
const toDate = (value: TimestampLike) => {
  if (!value) return null;
  if (value instanceof Date) return value;
  if (typeof value === 'string' || typeof value === 'number') return new Date(value);
  return value.toDate ? value.toDate() : null;
};
// Formats dates consistently so CSV/PDF consumers see readable local timestamps.
const dateText = (value: TimestampLike) => { const date = toDate(value); return date && !Number.isNaN(date.getTime()) ? date.toLocaleString('en-IN') : ''; };
// Escapes one CSV field; this prevents commas/quotes from changing exported column structure.
const csvCell = (value: unknown) => `"${String(value ?? '').replace(/"/g, '""')}"`;
// Formats rupee amounts for human-readable reports without changing numeric calculations.
const amountText = (amount: number) => Math.round(Number(amount) || 0).toLocaleString('en-IN');
const inr = (amount: number) => 'INR ' + amountText(amount);

// Builds a CSV snapshot from supplied finance data; it is pure and leaves downloads to the caller.
export const buildFinanceCsv = ({ tripName, expenses, payments, settlements, getUserName }: FinanceExportData) => {
  const rows: Array<Array<string | number>> = [
    ['PuraTrip Finance Report', tripName],
    ['Type', 'Description', 'From / Paid by', 'To / Split with', 'Category / Method', 'Amount (INR)', 'Date'],
    ...expenses.map((expense) => ['Expense', expense.description, formatExpensePayers(expense, getUserName, inr), formatSplitShares(expense, getUserName, inr) || (expense.splitWith || []).map(getUserName).join(', '), expense.category || 'Other', Math.round(expense.amount), dateText(expense.timestamp)]),
    ...payments.map((payment) => ['Payment', '', getUserName(payment.fromUser), getUserName(payment.toUser), payment.method || '', Math.round(payment.amount), dateText(payment.timestamp)]),
    ...settlements.map((settlement) => ['Suggested settlement', '', getUserName(settlement.from), getUserName(settlement.to), '', Math.round(settlement.amount), '']),
  ];
  return `\uFEFF${rows.map((row) => row.map(csvCell).join(',')).join('\r\n')}`;
};

// Wraps report text into PDF-sized lines; it only affects layout in the generated document.
const wrapText = (value: string, maxLength = 96) => {
  const lines: string[] = [];
  let current = '';
  value.split(/\s+/).forEach((word) => {
    if ((current + (current ? ' ' : '') + word).length > maxLength && current) { lines.push(current); current = word; }
    else current += `${current ? ' ' : ''}${word}`;
  });
  if (current) lines.push(current);
  return lines.length ? lines : [''];
};

// pdf-lib owns PDF structure, escaping, offsets, and fonts. This replaces the
// previous hand-built PDF while keeping the same finance sections and download.
// Builds PDF bytes asynchronously; callers must await it before triggering a browser download.
export const buildFinancePdf = async ({ tripName, expenses, payments, settlements, getUserName }: FinanceExportData): Promise<ArrayBuffer> => {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const boldFont = await pdf.embedFont(StandardFonts.HelveticaBold);
  const sections = [
    { title: 'Expenses', lines: expenses.map((expense) => {
      const split = formatSplitShares(expense, getUserName, inr);
      return [
        dateText(expense.timestamp), expense.description, inr(expense.amount),
        'Paid by ' + formatExpensePayers(expense, getUserName, inr),
        ...(split ? ['Split with ' + split] : []), expense.category || 'Other',
      ].join(' | ');
    }) },
    { title: 'Payments', lines: payments.map((payment) => `${dateText(payment.timestamp)} | ${getUserName(payment.fromUser)} paid ${getUserName(payment.toUser)} | INR ${amountText(payment.amount)} | ${payment.method || 'Not specified'}`) },
    { title: 'Suggested settlements', lines: settlements.map((settlement) => `${getUserName(settlement.from)} pays ${getUserName(settlement.to)} | INR ${amountText(settlement.amount)}`) },
  ];
  let page = pdf.addPage();
  let y = page.getHeight() - 46;
  const draw = (text: string, size = 9, bold = false) => {
    if (y < 42) { page = pdf.addPage(); y = page.getHeight() - 46; }
    page.drawText(text, { x: 42, y, size, font: bold ? boldFont : font, color: rgb(0.1, 0.1, 0.1) });
    y -= size + 6;
  };
  draw('PuraTrip Finance Report', 16, true);
  draw(`Trip: ${tripName}`, 11);
  draw(`Generated: ${new Date().toLocaleString('en-IN')}`, 9);
  y -= 8;
  sections.forEach((section) => { draw(`${section.title} (${section.lines.length})`, 11, true); section.lines.forEach((line) => wrapText(line).forEach((wrapped) => draw(wrapped))); y -= 8; });
  const bytes = await pdf.save();
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
};

// Creates a temporary browser URL and downloads report bytes; it changes browser download state only.
export const downloadFinanceFile = (content: BlobPart, filename: string, mimeType: string) => {
  const url = URL.createObjectURL(new Blob([content], { type: mimeType }));
  const anchor = document.createElement('a'); anchor.href = url; anchor.download = filename;
  document.body.appendChild(anchor); anchor.click(); anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
};
