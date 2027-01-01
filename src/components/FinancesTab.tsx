import type { Expense as ExpenseAllocation } from '../../functions/expenseMath.mjs';
// Finance UI presents the signed-in user's net position first; group settlement
// detail remains available below for progressive disclosure.
import React, { useState } from 'react';
import {
  Typography,
  Card,
  CardContent,
  Button,
  Box,
  Paper,
  Grow,
  Avatar,
  IconButton,
  Stack,
  Collapse,
  FormControl,
  InputLabel,
  MenuItem,
  Select,
  useMediaQuery,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Menu,
  Drawer,
  Chip,
  Switch,
  FormControlLabel,
} from '@mui/material';
import {
  AttachMoney,
  ReceiptLong,
  MoreVert as MoreVertIcon,
  Add as AddIcon,
  Payment as PaymentIcon,
  Restaurant as FoodIcon,
  DirectionsCar as TransportIcon,
  ConfirmationNumber as TicketIcon,
  Hotel as HotelIcon,
  ShoppingBag as ShoppingIcon,
  Inventory2 as OtherIcon,
  TrendingUp as PositiveIcon,
  TrendingDown as NegativeIcon,
  ExpandMore as ExpandMoreIcon,
  Download as DownloadIcon,
  PictureAsPdf as PdfIcon,
  FilterList as FilterListIcon,
  InfoOutlined as InfoIcon,
} from '@mui/icons-material';
import { useTheme } from '@mui/material/styles';
import { auth } from '../firebase/config';
import { httpsCallable } from 'firebase/functions';
import { functions } from '../firebase/config';
import type { Timestamp } from 'firebase/firestore';
import { buildFinanceCsv, buildFinancePdf, downloadFinanceFile } from '../utils/financeExport';
import { calculateExpenseShares, formatExpensePayers, getExpenseContributions, getExpensePayerSelection, getExpenseSplitSelection, paymentLabel, shareLabel } from '../utils/tripUtils';
import MobilePrimaryAction from './MobilePrimaryAction';

interface Expense extends ExpenseAllocation {
  id: string;
  description: string;
  timestamp: Timestamp;
  category?: string;
  createdByUid?: string;
}

interface Payment {
  id: string;
  fromUser: string;
  toUser: string;
  amount: number;
  timestamp: Timestamp;
  method?: string;
  createdByUid?: string;
}

interface Trip {
  id: string;
  name: string;
  users: string[];
  createdBy: string;
}

interface UserProfile {
  name?: string;
  upiId?: string;
  bankName?: string;
  accountHolderName?: string;
  accountNumber?: string;
  ifscCode?: string;
}

interface FinancesTabProps {
  viewerEmail: string;
  trip: Trip;
  expenses: Expense[];
  payments: Payment[];
  getUserName: (email: string) => string;
  users?: Record<string, UserProfile>;
  // Calculated by Cloud Functions; this screen only displays them.
  balances: Record<string, number>;
  suggestions: Array<{ from: string; to: string; amount: number }>;
  updating: boolean;
  onExpenseMenuOpen: (event: React.MouseEvent<HTMLElement>, expense: Expense) => void;
  onSettlementClick?: (from: string, to: string, amount: number) => void;
  onOpenAddExpense?: () => void;
  onOpenAddPayment?: () => void;
  onPaymentMenuOpen?: (event: React.MouseEvent<HTMLElement>, payment: Payment) => void;
  actionsHidden?: boolean;
  readOnly?: boolean;
}

const currency = (amount: number) => `₹${Math.round(amount).toLocaleString('en-IN')}`;
type FinanceSection = 'balances' | 'settle' | 'payments' | 'expenses';

const financeActionSx = {
  minHeight: 64,
  px: 2,
  py: 1,
  justifyContent: 'flex-start',
  textAlign: 'left',
  textTransform: 'none',
};

const FinancesTab: React.FC<FinancesTabProps> = ({
  viewerEmail,
  trip,
  expenses,
  payments,
  getUserName,
  users = {},
  balances,
  suggestions,
  updating,
  onExpenseMenuOpen,
  onSettlementClick,
  onOpenAddExpense,
  onOpenAddPayment,
  onPaymentMenuOpen,
  actionsHidden = false,
  readOnly = false,
}) => {
  const theme = useTheme();
  const isCompactScreen = useMediaQuery(theme.breakpoints.down('md'));
  const [openSections, setOpenSections] = useState<Record<FinanceSection, boolean>>({
    balances: false,
    settle: false,
    payments: false,
    expenses: true,
  });
  const [desktopOpenSections, setDesktopOpenSections] = useState<Record<FinanceSection, boolean>>({
    balances: true,
    settle: true,
    payments: true,
    expenses: true,
  });
  const [selectedExpenseId, setSelectedExpenseId] = useState<string | null>(null);
  const selectedExpense = expenses.find(row => row.id === selectedExpenseId);
  const selectedPayers = selectedExpense && getExpensePayerSelection(selectedExpense);
  const selectedSplit = selectedExpense && getExpenseSplitSelection(selectedExpense);
  const [selectedPaymentId, setSelectedPaymentId] = useState<string | null>(null);
  const selectedPayment = payments.find(row => row.id === selectedPaymentId);
  const [categoryFilter, setCategoryFilter] = useState('');
  const [spenderFilter, setSpenderFilter] = useState('');
  const [includedPersonFilter, setIncludedPersonFilter] = useState('');
  const [expenseSearch, setExpenseSearch] = useState('');
  const [expenseDateFrom, setExpenseDateFrom] = useState('');
  const [expenseDateTo, setExpenseDateTo] = useState('');
  const [selectedSettlement, setPendingSettlement] = useState<{ from: string; to: string; amount: number } | null>(null);
  const [exportMenuAnchor, setExportMenuAnchor] = useState<HTMLElement | null>(null);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [onlyMine, setOnlyMine] = useState(true);
  const [mobileFilterDraft, setMobileFilterDraft] = useState({
    search: '',
    category: '',
    spender: '',
    includedPerson: '',
    fromDate: '',
    toDate: '',
  });
  const [remindingKey, setRemindingKey] = useState('');

  const getCategoryIcon = (category: string) => {
    switch (category) {
      case 'Food': return <FoodIcon />;
      case 'Transport': return <TransportIcon />;
      case 'Tickets': return <TicketIcon />;
      case 'Accommodation': return <HotelIcon />;
      case 'Shopping': return <ShoppingIcon />;
      default: return <OtherIcon />;
    }
  };

  const pendingSettlement = !updating && selectedSettlement && suggestions.find(row =>
    row.from === selectedSettlement.from && row.to === selectedSettlement.to && row.amount === selectedSettlement.amount);
  const currentUserEmail = trip.users.find(id => id.toLowerCase() === viewerEmail.toLowerCase()) || viewerEmail;
  const expenseCategories = Array.from(new Set(expenses.map((expense) => expense.category || 'Other'))).sort();
  const sortedUsers = [...trip.users].sort((first, second) => getUserName(first).localeCompare(getUserName(second)));
  const filteredExpenses = expenses.filter((expense) => {
    const includedPeople = expense.splitWith?.length ? expense.splitWith : trip.users;
    const payers = getExpenseContributions(expense);
    const expenseDate = expense.timestamp?.toDate ? expense.timestamp.toDate() : null;
    const fromDate = expenseDateFrom ? new Date(`${expenseDateFrom}T00:00:00`) : null;
    const toDate = expenseDateTo ? new Date(`${expenseDateTo}T23:59:59.999`) : null;
    return (!onlyMine || includedPeople.includes(currentUserEmail) || payers.some(({ email }) => email === currentUserEmail))
      && (!categoryFilter || (expense.category || 'Other') === categoryFilter)
      && (!spenderFilter || payers.some(({ email }) => email === spenderFilter))
      && (!includedPersonFilter || includedPeople.includes(includedPersonFilter))
      && (!expenseSearch || expense.description.toLowerCase().includes(expenseSearch.trim().toLowerCase()))
      && (!fromDate || Boolean(expenseDate && expenseDate >= fromDate))
      && (!toDate || Boolean(expenseDate && expenseDate <= toDate));
  });
  const filteredExpenseTotal = filteredExpenses.reduce((sum, expense) => sum + expense.amount, 0);
  const nonZeroBalances = Object.entries(balances)
    .filter(([, balance]) => Math.round(balance) !== 0)
    .sort(([firstEmail], [secondEmail]) => {
      if (firstEmail === currentUserEmail) return -1;
      if (secondEmail === currentUserEmail) return 1;
      return getUserName(firstEmail).localeCompare(getUserName(secondEmail));
    });
  const mySettlements = suggestions.filter((suggestion) =>
    Math.round(suggestion.amount) !== 0
      && (suggestion.from === currentUserEmail || suggestion.to === currentUserEmail),
  );
  const mySettlement = mySettlements[0];
  const myBalance = balances[currentUserEmail] || 0;
  const roundedMyBalance = Math.round(myBalance);
  const displayUserName = (email: string) => email === currentUserEmail ? 'You' : getUserName(email);
  const getMyShare = (expense: Expense) => calculateExpenseShares(expense, trip).find(({ email }) => email === currentUserEmail)?.amount || 0;
  const getPaymentDetails = (email: string) => {
    const profile = users[email];
    if (!profile) return '';
    const details = [profile.upiId ? `UPI: ${profile.upiId}` : '', profile.bankName ? `Bank: ${profile.bankName}` : '', profile.ifscCode ? `IFSC: ${profile.ifscCode}` : '', profile.accountNumber ? `A/C ending ${profile.accountNumber.slice(-4)}` : ''].filter(Boolean);
    return details.join(' · ');
  };
  const settlementTitle = mySettlement
    ? mySettlement.from === currentUserEmail
      ? `You owe ${currency(mySettlement.amount)} to ${getUserName(mySettlement.to)}`
      : `You get ${currency(mySettlement.amount)} from ${getUserName(mySettlement.from)}`
    : roundedMyBalance < 0
      ? `You owe ${currency(Math.abs(roundedMyBalance))}`
      : roundedMyBalance > 0
        ? `You are owed ${currency(roundedMyBalance)}`
        : updating ? 'Updating balances…' : "You're settled";
  const exportData = {
    tripName: trip.name,
    expenses: expenses.map((expense) => ({ ...expense, splitWith: expense.splitWith?.length ? expense.splitWith : trip.users })),
    payments,
    settlements: suggestions,
    getUserName,
  };
  const exportFilename = (extension: string) => `${trip.name.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'trip'}-finances.${extension}`;
  const exportCsv = () => downloadFinanceFile(buildFinanceCsv(exportData), exportFilename('csv'), 'text/csv;charset=utf-8');
  const exportPdf = async () => downloadFinanceFile(await buildFinancePdf(exportData), exportFilename('pdf'), 'application/pdf');
  const clearExpenseFilters = () => {
    setCategoryFilter('');
    setSpenderFilter('');
    setIncludedPersonFilter('');
    setExpenseSearch('');
    setExpenseDateFrom('');
    setExpenseDateTo('');
  };
  const hasExpenseFilters = Boolean(categoryFilter || spenderFilter || includedPersonFilter || expenseSearch || expenseDateFrom || expenseDateTo);
  const activeExpenseFilterCount = [categoryFilter, spenderFilter, includedPersonFilter, expenseSearch, expenseDateFrom, expenseDateTo].filter(Boolean).length;
  const openMobileFilters = () => {
    setMobileFilterDraft({
      search: expenseSearch,
      category: categoryFilter,
      spender: spenderFilter,
      includedPerson: includedPersonFilter,
      fromDate: expenseDateFrom,
      toDate: expenseDateTo,
    });
    setMobileFiltersOpen(true);
  };
  const clearMobileFilterDraft = () => setMobileFilterDraft({ search: '', category: '', spender: '', includedPerson: '', fromDate: '', toDate: '' });
  const applyMobileFilters = () => {
    setExpenseSearch(mobileFilterDraft.search);
    setCategoryFilter(mobileFilterDraft.category);
    setSpenderFilter(mobileFilterDraft.spender);
    setIncludedPersonFilter(mobileFilterDraft.includedPerson);
    setExpenseDateFrom(mobileFilterDraft.fromDate);
    setExpenseDateTo(mobileFilterDraft.toDate);
    setMobileFiltersOpen(false);
  };
  const sectionPanelSx = {
    p: { xs: 1, md: 2 },
    border: 1,
    borderColor: 'divider',
    borderRadius: 2,
    bgcolor: 'background.paper',
  };

  const isSectionOpen = (section: FinanceSection) => (isCompactScreen ? openSections : desktopOpenSections)[section];
  const toggleSection = (section: FinanceSection) => {
    const setSections = isCompactScreen ? setOpenSections : setDesktopOpenSections;
    setSections((prev) => ({ ...prev, [section]: !prev[section] }));
  };

  const renderSectionHeader = ({
    section,
    title,
    summary,
    icon,
    iconColor = 'primary.main',
  }: {
    section: FinanceSection;
    title: string;
    summary?: string;
    icon: React.ReactNode;
    iconColor?: string;
  }) => {
    const open = isSectionOpen(section);

    return (
      <Box
        onClick={() => toggleSection(section)}
        role="button"
        tabIndex={0}
        aria-expanded={open}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            toggleSection(section);
          }
        }}
        sx={{
          mb: open ? 2 : 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: { xs: 'wrap', sm: 'nowrap' },
          gap: 1.5,
          cursor: 'pointer',
          p: { xs: 1.5, md: 0 },
          borderRadius: 1.5,
          bgcolor: 'transparent',
          '&:hover': {
            bgcolor: 'action.hover',
          },
        }}
      >
        <Stack direction="row" spacing={1} alignItems="center" sx={{ minWidth: 0 }}>
          <Box sx={{ color: iconColor, display: 'inline-flex', flexShrink: 0 }}>{icon}</Box>
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="h6">{title}</Typography>
            {summary && <Typography variant="body2" color="text.secondary">{summary}</Typography>}
          </Box>
        </Stack>
        <Stack direction="row" spacing={0.5} alignItems="center" flexShrink={0}>
          <IconButton
            size="small"
            sx={{
              display: 'inline-flex',
              transform: open ? 'rotate(180deg)' : 'rotate(0deg)',
              transition: 'transform 160ms ease',
            }}
            aria-label={open ? `Collapse ${title}` : `Expand ${title}`}
          >
            <ExpandMoreIcon />
          </IconButton>
        </Stack>
      </Box>
    );
  };

  return (
    <>
    <Box sx={{ pb: { xs: 12, md: 0 } }}>
      <Stack direction="row" spacing={1.5} alignItems="flex-start" justifyContent="space-between" sx={{ mb: 2 }}>
        <Typography variant="h5">Expenses & payments</Typography>
        <Button variant="outlined" size="small" startIcon={<DownloadIcon />} onClick={(event) => setExportMenuAnchor(event.currentTarget)} aria-haspopup="menu" aria-expanded={Boolean(exportMenuAnchor)} sx={{ flexShrink: 0 }}>Export</Button>
        <Menu anchorEl={exportMenuAnchor} open={Boolean(exportMenuAnchor)} onClose={() => setExportMenuAnchor(null)}>
          <MenuItem onClick={() => { exportCsv(); setExportMenuAnchor(null); }}><DownloadIcon fontSize="small" sx={{ mr: 1 }} />Export CSV</MenuItem>
          <MenuItem onClick={() => { exportPdf(); setExportMenuAnchor(null); }}><PdfIcon fontSize="small" sx={{ mr: 1 }} />Export PDF</MenuItem>
        </Menu>
      </Stack>

      {!readOnly && (onOpenAddExpense || onOpenAddPayment) && (
        <Paper variant="outlined" sx={{ mb: 2, p: { xs: 1.5, sm: 2 }, borderRadius: 2.5, borderColor: 'primary.main', bgcolor: 'action.hover' }}>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
            {onOpenAddExpense && (
              <Button
                fullWidth variant="contained" startIcon={<ReceiptLong />} onClick={onOpenAddExpense}
                aria-labelledby="finance-add-expense-label" aria-describedby="finance-add-expense-description"
                sx={financeActionSx}
              >
                <Stack component="span">
                  <Typography component="span" id="finance-add-expense-label" sx={{ fontWeight: 600 }}>Add expense</Typography>
                  <Typography component="span" id="finance-add-expense-description" variant="body2">Log a trip cost, like a meal or taxi</Typography>
                </Stack>
              </Button>
            )}
            {onOpenAddPayment && (
              <Button
                fullWidth variant="outlined" startIcon={<PaymentIcon />} onClick={onOpenAddPayment}
                aria-labelledby="finance-record-payment-label" aria-describedby="finance-record-payment-description"
                sx={{ ...financeActionSx, bgcolor: 'background.paper' }}
              >
                <Stack component="span">
                  <Typography component="span" id="finance-record-payment-label" sx={{ fontWeight: 600 }}>Record payment</Typography>
                  <Typography component="span" id="finance-record-payment-description" variant="body2" color="text.secondary">Log money already paid to another traveller</Typography>
                </Stack>
              </Button>
            )}
          </Stack>
        </Paper>
      )}

      <Card sx={{
        mb: 3,
        bgcolor: 'background.paper',
        borderLeft: 4,
        borderLeftColor: 'secondary.main',
      }}>
        <CardContent sx={{ py: 1.5, px: { xs: 1.5, md: 2 }, '&:last-child': { pb: 1.5 } }}>
          <Stack direction="row" spacing={1} alignItems="flex-start" sx={{ mb: mySettlements.length ? 1.25 : 0 }}>
            <InfoIcon sx={{ mt: 0.25, opacity: 0.85 }} />
            <Box>
              <Typography variant="caption" sx={{ opacity: 0.85 }}>Your balance after all recorded activity</Typography>
              <Typography variant="body2" sx={{ mt: 0.25, opacity: 0.9 }}>Expenses create balances. Recorded payments reduce them.</Typography>
            </Box>
          </Stack>
          {mySettlements.length > 0 ? (
            <Stack spacing={0.5}>
              {mySettlements.map((settlement) => {
                const isPaying = settlement.from === currentUserEmail;
                const text = isPaying
                  ? `You owe ${currency(settlement.amount)} to ${getUserName(settlement.to)}`
                  : `You get ${currency(settlement.amount)} from ${getUserName(settlement.from)}`;

                return (
                  <Stack key={`${settlement.from}-${settlement.to}-${settlement.amount}`} direction="row" spacing={0.75} alignItems="center" justifyContent="space-between">
                    <Typography variant="body1" sx={{ color: isPaying ? 'error.main' : 'success.main', fontWeight: 600, lineHeight: 1.25 }}>{text}</Typography>
                    {!readOnly && (isPaying ? (
                      <Button variant="contained" color="secondary" size="small" disabled={updating} onClick={() => setPendingSettlement(settlement)} sx={{ minWidth: 120, px: 1, whiteSpace: 'nowrap' }}>Record payment</Button>
                    ) : (
                      <Stack direction="row" spacing={0.25}>
                        <Button variant="text" size="small" disabled={updating || remindingKey === `${settlement.from}-${settlement.to}`} onClick={async () => {
                          const key = `${settlement.from}-${settlement.to}`;
                          setRemindingKey(key);
                          try {
                            await httpsCallable(functions, 'sendPaymentReminder')({ tripId: trip.id, debtor: settlement.from, amount: settlement.amount });
                          } finally { setRemindingKey(''); }
                        }}>{remindingKey === `${settlement.from}-${settlement.to}` ? 'Sending…' : 'Remind'}</Button>
                        <Button variant="outlined" size="small" disabled={updating} onClick={() => setPendingSettlement(settlement)} sx={{ whiteSpace: 'nowrap' }}>Record payment</Button>
                      </Stack>
                    ))}
                  </Stack>
                );
              })}
            </Stack>
          ) : (
            <Stack direction="row" spacing={0.75} alignItems="center">
              <Typography variant="h6">{settlementTitle}</Typography>
            </Stack>
          )}
        </CardContent>
      </Card>

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'minmax(0, 1.45fr) minmax(320px, 0.85fr)' }, alignItems: 'start', gap: { xs: 2.25, md: 3 } }}>
        <Stack spacing={{ xs: 2.25, md: 3 }} useFlexGap sx={{ order: 2 }}>
          <Box sx={{ ...sectionPanelSx, order: 2, borderLeft: 4, borderLeftColor: 'primary.main' }}>
            {renderSectionHeader({ section: 'balances', title: 'Current balances', summary: `${nonZeroBalances.length} non-zero balance${nonZeroBalances.length === 1 ? '' : 's'}`, icon: <AttachMoney /> })}
            <Collapse in={isSectionOpen('balances')} timeout="auto" unmountOnExit={false}>
              {nonZeroBalances.length === 0 ? (
                <Typography color="text.secondary" sx={{ py: 2, textAlign: 'center' }}>Everyone has a zero balance.</Typography>
              ) : <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)' }, gap: 2 }}>
                {nonZeroBalances.map(([email, balance]) => (
                  <Card key={email}>
                    <CardContent sx={{ p: 2.25, '&:last-child': { pb: 2.25 } }}>
                      <Stack direction="row" spacing={1.5} alignItems="center">
                        <Avatar sx={{ bgcolor: balance >= 0 ? 'success.main' : 'error.main', width: 40, height: 40 }}>
                          {balance >= 0 ? <PositiveIcon /> : <NegativeIcon />}
                        </Avatar>
                        <Box sx={{ minWidth: 0 }}>
                          <Typography variant="body1" sx={{ fontWeight: 600, wordBreak: 'break-word' }}>
                            {displayUserName(email)}
                          </Typography>
                          <Typography variant="h6" sx={{ color: balance >= 0 ? 'success.main' : 'error.main' }}>
                            {balance >= 0 ? `Gets ${currency(balance)}` : `Owes ${currency(Math.abs(balance))}`}
                          </Typography>
                        </Box>
                      </Stack>
                    </CardContent>
                  </Card>
                ))}
              </Box>}
            </Collapse>
          </Box>

          <Box sx={{ ...sectionPanelSx, order: 1, borderLeft: 4, borderLeftColor: 'secondary.main' }}>
            {renderSectionHeader({ section: 'settle', title: 'How to settle up', summary: updating ? 'Updating after the latest change…' : suggestions.length ? `${suggestions.length} suggested payments for the group` : 'Everyone is settled', icon: <PaymentIcon />, iconColor: 'secondary.main' })}
            <Collapse in={isSectionOpen('settle')} timeout="auto" unmountOnExit={false}>
              {suggestions.length === 0 ? (
                <Grow in>
                  <Paper elevation={0} sx={{ p: { xs: 3, md: 4 }, textAlign: 'center', borderRadius: 2, bgcolor: 'background.paper', border: 1, borderColor: 'divider' }}>
                    <AttachMoney sx={{ fontSize: 48, color: 'text.secondary', mb: 2 }} />
                    <Typography variant="h6" color="text.secondary">
                      All debts are settled. Everyone is even.
                    </Typography>
                  </Paper>
                </Grow>
              ) : (
                <Stack spacing={0.75}>
                  {suggestions.map((suggestion, index) => (
                    <Grow in style={{ transformOrigin: '0 0 0' }} timeout={300 + index * 100} key={`${suggestion.from}-${suggestion.to}-${suggestion.amount}`}>
                      <Paper variant="outlined" sx={{ px: 1.25, py: 0.75, bgcolor: suggestion.from === currentUserEmail || suggestion.to === currentUserEmail ? 'action.selected' : 'background.paper', borderColor: suggestion.from === currentUserEmail || suggestion.to === currentUserEmail ? 'primary.main' : 'divider' }}>
                        <Stack direction="row" spacing={1} alignItems="center" justifyContent="space-between">
                          <Box sx={{ minWidth: 0 }}>
                            <Typography variant="body2" sx={{ fontWeight: 600, wordBreak: 'break-word' }}>
                              {displayUserName(suggestion.from)} pays {displayUserName(suggestion.to)} · {currency(suggestion.amount)}
                            </Typography>
                            {getPaymentDetails(suggestion.to) && <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>{getPaymentDetails(suggestion.to)}</Typography>}
                          </Box>
                          <Stack direction="row" spacing={0.5} sx={{ flexShrink: 0 }}>
                            {!readOnly && suggestion.to === currentUserEmail && <Button variant="text" size="small" disabled={updating || remindingKey === `${suggestion.from}-${suggestion.to}`} onClick={async () => {
                              const key = `${suggestion.from}-${suggestion.to}`;
                              setRemindingKey(key);
                              try {
                                await httpsCallable(functions, 'sendPaymentReminder')({ tripId: trip.id, debtor: suggestion.from, amount: suggestion.amount });
                              } finally { setRemindingKey(''); }
                            }}>{remindingKey === `${suggestion.from}-${suggestion.to}` ? 'Sending…' : 'Remind'}</Button>}
                            {!readOnly && <Button variant="outlined" size="small" disabled={updating} onClick={() => setPendingSettlement(suggestion)} sx={{ whiteSpace: 'nowrap' }}>Record payment</Button>}
                          </Stack>
                        </Stack>
                      </Paper>
                    </Grow>
                  ))}
                </Stack>
              )}
            </Collapse>
          </Box>

          <Box sx={{ ...sectionPanelSx, order: 3, borderLeft: 4, borderLeftColor: 'info.main' }}>
            {renderSectionHeader({ section: 'payments', title: 'Payment history', summary: `${payments.length} payments recorded`, icon: <PaymentIcon />, iconColor: 'info.main' })}
            <Collapse in={isSectionOpen('payments')} timeout="auto" unmountOnExit={false}>
              {payments.length === 0 ? (
                <Grow in>
                  <Paper elevation={0} sx={{ p: { xs: 3, md: 4 }, textAlign: 'center', borderRadius: 2, bgcolor: 'background.paper', border: 1, borderColor: 'divider' }}>
                    <AttachMoney sx={{ fontSize: 48, color: 'text.secondary', mb: 2 }} />
                    <Typography variant="h6" color="text.secondary">No payments recorded yet</Typography>
                    <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>Payments appear here after money is sent between travellers.</Typography>
                    {onOpenAddPayment && !readOnly && <Button variant="outlined" startIcon={<PaymentIcon />} onClick={onOpenAddPayment} sx={{ mt: 2 }}>Record a payment</Button>}
                  </Paper>
                </Grow>
              ) : (
                <Stack spacing={2}>
                  {payments.map((payment) => (
                    <Grow in key={payment.id}>
                      <Card onClick={() => setSelectedPaymentId(payment.id)} role="button" tabIndex={0} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setSelectedPaymentId(payment.id); } }} sx={{ cursor: 'pointer', bgcolor: payment.fromUser === currentUserEmail || payment.toUser === currentUserEmail ? 'action.hover' : 'background.paper' }}>
                        <CardContent sx={{ p: { xs: 1.25, sm: 1.5 }, '&:last-child': { pb: { xs: 1.25, sm: 1.5 } }, display: 'grid', gridTemplateColumns: 'auto minmax(0, 1fr) auto', alignItems: 'start', gap: 1.25 }}>
                          <Avatar sx={{ bgcolor: 'info.main', width: 40, height: 40 }}><AttachMoney /></Avatar>
                          <Box sx={{ minWidth: 0 }}>
                            <Typography variant="subtitle1" sx={{ fontWeight: 600, lineHeight: 1.3, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{displayUserName(payment.fromUser)} paid {displayUserName(payment.toUser)}</Typography>
                            <Typography variant="body2" color="text.secondary">
                              {payment.method || 'Payment'} · {payment.timestamp?.toDate ? payment.timestamp.toDate().toLocaleString() : 'Unknown'}
                            </Typography>
                          </Box>
                          <Stack direction="row" spacing={0.25} alignItems="flex-start">
                            <Typography variant="subtitle1" color="primary" sx={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{currency(payment.amount)}</Typography>
                            {onPaymentMenuOpen && !readOnly && (payment.createdByUid === auth.currentUser?.uid || trip.createdBy === currentUserEmail) && <IconButton size="small" aria-label={`Actions for payment from ${displayUserName(payment.fromUser)}`} onClick={(e) => { e.stopPropagation(); onPaymentMenuOpen(e, payment); }}><MoreVertIcon /></IconButton>}
                          </Stack>
                        </CardContent>
                      </Card>
                    </Grow>
                  ))}
                </Stack>
              )}
            </Collapse>
          </Box>
        </Stack>

        <Box sx={{ ...sectionPanelSx, order: 1, borderLeft: 4, borderLeftColor: 'warning.main' }}>
            {renderSectionHeader({ section: 'expenses', title: 'Expenses', summary: `${filteredExpenses.length} shown · ${currency(filteredExpenseTotal)}`, icon: <ReceiptLong />, iconColor: 'warning.main' })}
            <Collapse in={isSectionOpen('expenses')} timeout="auto" unmountOnExit={false}>
            {expenses.length === 0 ? (
              <Grow in>
                <Paper elevation={0} sx={{ p: { xs: 3, md: 4 }, textAlign: 'center', borderRadius: 2, bgcolor: 'background.paper', border: 1, borderColor: 'divider' }}>
                  <ReceiptLong sx={{ fontSize: 48, color: 'text.secondary', mb: 2 }} />
                  <Typography variant="h6" color="text.secondary">No expenses added yet</Typography>
                  <Typography variant="body2" color="text.secondary">Track shared costs, split them fairly, and see who owes whom.</Typography>
                  {onOpenAddExpense && !readOnly && <Button variant="contained" startIcon={<AddIcon />} onClick={onOpenAddExpense} sx={{ mt: 2, display: { xs: 'none', md: 'inline-flex' } }}>Add first expense</Button>}
                </Paper>
              </Grow>
            ) : (
              <>
                <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ display: { xs: 'flex', md: 'none' }, mb: 1 }}>
                  <Button variant="outlined" startIcon={<FilterListIcon />} onClick={openMobileFilters}>
                    Filters{activeExpenseFilterCount ? ` (${activeExpenseFilterCount})` : ''}
                  </Button>
                  {hasExpenseFilters && <Button size="small" onClick={clearExpenseFilters}>Clear all</Button>}
                </Stack>
                {hasExpenseFilters && (
                  <Stack direction="row" spacing={0.75} useFlexGap flexWrap="wrap" sx={{ display: { xs: 'flex', md: 'none' }, mb: 1.5 }}>
                    {expenseSearch && <Chip size="small" label={`Search: ${expenseSearch}`} onDelete={() => setExpenseSearch('')} />}
                    {categoryFilter && <Chip size="small" label={categoryFilter} onDelete={() => setCategoryFilter('')} />}
                    {spenderFilter && <Chip size="small" label={`Paid by: ${displayUserName(spenderFilter)}`} onDelete={() => setSpenderFilter('')} />}
                    {includedPersonFilter && <Chip size="small" label={`Includes: ${displayUserName(includedPersonFilter)}`} onDelete={() => setIncludedPersonFilter('')} />}
                    {expenseDateFrom && <Chip size="small" label={`From: ${expenseDateFrom}`} onDelete={() => setExpenseDateFrom('')} />}
                    {expenseDateTo && <Chip size="small" label={`To: ${expenseDateTo}`} onDelete={() => setExpenseDateTo('')} />}
                  </Stack>
                )}
                <Box sx={{ display: { xs: 'none', md: 'grid' }, gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 1, mb: 1 }}>
                  <TextField size="small" label="Search expenses" value={expenseSearch} onChange={(event) => setExpenseSearch(event.target.value)} />
                  <FormControl size="small" fullWidth>
                    <InputLabel id="expense-category-filter-label">Category</InputLabel>
                    <Select labelId="expense-category-filter-label" label="Category" value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}>
                      <MenuItem value="">All categories</MenuItem>
                      {expenseCategories.map((category) => <MenuItem key={category} value={category}>{category}</MenuItem>)}
                    </Select>
                  </FormControl>
                  <FormControl size="small" fullWidth>
                    <InputLabel id="expense-spender-filter-label">Spender</InputLabel>
                    <Select labelId="expense-spender-filter-label" label="Spender" value={spenderFilter} onChange={(event) => setSpenderFilter(event.target.value)}>
                      <MenuItem value="">All spenders</MenuItem>
                      {sortedUsers.map((email) => <MenuItem key={email} value={email}>{getUserName(email)}</MenuItem>)}
                    </Select>
                  </FormControl>
                  <FormControl size="small" fullWidth>
                    <InputLabel id="expense-included-filter-label">Person included</InputLabel>
                    <Select labelId="expense-included-filter-label" label="Person included" value={includedPersonFilter} onChange={(event) => setIncludedPersonFilter(event.target.value)}>
                      <MenuItem value="">Everyone</MenuItem>
                      {sortedUsers.map((email) => <MenuItem key={email} value={email}>{getUserName(email)}</MenuItem>)}
                    </Select>
                  </FormControl>
                  <TextField size="small" label="From date" type="date" value={expenseDateFrom} onChange={(event) => setExpenseDateFrom(event.target.value)} InputLabelProps={{ shrink: true }} />
                  <TextField size="small" label="To date" type="date" value={expenseDateTo} onChange={(event) => setExpenseDateTo(event.target.value)} InputLabelProps={{ shrink: true }} />
                </Box>
                <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ xs: 'stretch', sm: 'center' }} sx={{ mb: 2, gap: 0.5 }}>
                  <FormControlLabel
                    sx={{ m: 0, alignSelf: { xs: 'flex-start', sm: 'auto' } }}
                    control={<Switch size="small" checked={onlyMine} onChange={(event) => setOnlyMine(event.target.checked)} />}
                    label={<Typography variant="body2">Only show what affects me</Typography>}
                  />
                  <Typography variant="body2" color="text.secondary">{filteredExpenses.length} of {expenses.length} · Total {currency(filteredExpenseTotal)}</Typography>
                  {hasExpenseFilters && <Button size="small" onClick={clearExpenseFilters}>Clear filters</Button>}
                </Stack>
                {filteredExpenses.length === 0 ? (
                  <Typography color="text.secondary" sx={{ py: 2, textAlign: 'center' }}>No expenses match these filters.</Typography>
                ) : (
                <Stack spacing={2}>
                  {filteredExpenses.map((expense) => {
                    const myContribution = getExpenseContributions(expense).find(({ email }) => email === currentUserEmail)?.amount || 0;
                    return (
                    <Grow in key={expense.id}>
                      <Card onClick={() => setSelectedExpenseId(expense.id)} role="button" tabIndex={0} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setSelectedExpenseId(expense.id); } }} sx={{ cursor: 'pointer', bgcolor: myContribution > 0 || (expense.splitWith?.length ? expense.splitWith : trip.users).includes(currentUserEmail) ? 'action.hover' : 'background.paper', transition: 'background-color 160ms ease, border-color 160ms ease', '&:hover': { bgcolor: 'action.selected', borderColor: 'primary.light' } }}>
                        <CardContent sx={{ p: { xs: 1.25, sm: 1.5 }, '&:last-child': { pb: { xs: 1.25, sm: 1.5 } }, display: 'grid', gridTemplateColumns: 'auto minmax(0, 1fr) auto', alignItems: 'start', gap: 1.25 }}>
                          <Avatar sx={{ bgcolor: 'secondary.main', width: 40, height: 40 }}>{getCategoryIcon(expense.category || 'Other')}</Avatar>
                          <Box sx={{ minWidth: 0 }}>
                            <Typography variant="subtitle1" sx={{ fontWeight: 600, lineHeight: 1.3, wordBreak: 'break-word', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{expense.description}</Typography>
                            <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>Paid by {formatExpensePayers(expense, displayUserName)} · {expense.timestamp?.toDate ? expense.timestamp.toDate().toLocaleString() : 'Unknown'}</Typography>
                            <Typography variant="body2" sx={{ color: myContribution > 0 ? 'success.main' : 'text.primary', fontWeight: 600 }}>
                              {myContribution > 0 ? `You paid ${currency(myContribution)}` : `Your share: ${currency(getMyShare(expense))}`}
                            </Typography>
                            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              Split with {(expense.splitWith && expense.splitWith.length > 0 ? expense.splitWith : trip.users).map(displayUserName).join(', ')}
                            </Typography>
                          </Box>
                          <Stack direction="row" spacing={0.25} alignItems="flex-start">
                            <Typography variant="subtitle1" color="primary" sx={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{currency(expense.amount)}</Typography>
                            {!readOnly && (expense.createdByUid === auth.currentUser?.uid || trip.createdBy === currentUserEmail) && <IconButton onClick={(e) => { e.stopPropagation(); onExpenseMenuOpen(e, expense); }} size="small" aria-label={`Actions for ${expense.description}`}><MoreVertIcon /></IconButton>}
                          </Stack>
                        </CardContent>
                      </Card>
                    </Grow>
                    );
                  })}
                </Stack>
                )}

              </>
            )}
          </Collapse>
        </Box>
      </Box>
    </Box>
    <Drawer
      anchor="bottom"
      open={mobileFiltersOpen}
      onClose={() => setMobileFiltersOpen(false)}
      PaperProps={{ sx: { borderRadius: '20px 20px 0 0', maxHeight: '88dvh' } }}
    >
      <Box sx={{ p: 2, pb: 'calc(16px + env(safe-area-inset-bottom))' }}>
        <Typography variant="h6" sx={{ mb: 2 }}>Filter expenses</Typography>
        <Stack spacing={1.5} sx={{ overflowY: 'auto' }}>
          <TextField size="small" label="Search expenses" value={mobileFilterDraft.search} onChange={(event) => setMobileFilterDraft((current) => ({ ...current, search: event.target.value }))} />
          <FormControl size="small" fullWidth>
            <InputLabel id="mobile-expense-category-filter-label">Category</InputLabel>
            <Select labelId="mobile-expense-category-filter-label" label="Category" value={mobileFilterDraft.category} onChange={(event) => setMobileFilterDraft((current) => ({ ...current, category: event.target.value }))}>
              <MenuItem value="">All categories</MenuItem>
              {expenseCategories.map((category) => <MenuItem key={category} value={category}>{category}</MenuItem>)}
            </Select>
          </FormControl>
          <FormControl size="small" fullWidth>
            <InputLabel id="mobile-expense-spender-filter-label">Spender</InputLabel>
            <Select labelId="mobile-expense-spender-filter-label" label="Spender" value={mobileFilterDraft.spender} onChange={(event) => setMobileFilterDraft((current) => ({ ...current, spender: event.target.value }))}>
              <MenuItem value="">All spenders</MenuItem>
              {sortedUsers.map((email) => <MenuItem key={email} value={email}>{displayUserName(email)}</MenuItem>)}
            </Select>
          </FormControl>
          <FormControl size="small" fullWidth>
            <InputLabel id="mobile-expense-included-filter-label">Person included</InputLabel>
            <Select labelId="mobile-expense-included-filter-label" label="Person included" value={mobileFilterDraft.includedPerson} onChange={(event) => setMobileFilterDraft((current) => ({ ...current, includedPerson: event.target.value }))}>
              <MenuItem value="">Everyone</MenuItem>
              {sortedUsers.map((email) => <MenuItem key={email} value={email}>{displayUserName(email)}</MenuItem>)}
            </Select>
          </FormControl>
          <Stack direction="row" spacing={1}>
            <TextField fullWidth size="small" label="From date" type="date" value={mobileFilterDraft.fromDate} onChange={(event) => setMobileFilterDraft((current) => ({ ...current, fromDate: event.target.value }))} InputLabelProps={{ shrink: true }} />
            <TextField fullWidth size="small" label="To date" type="date" value={mobileFilterDraft.toDate} onChange={(event) => setMobileFilterDraft((current) => ({ ...current, toDate: event.target.value }))} InputLabelProps={{ shrink: true }} />
          </Stack>
        </Stack>
        <Stack direction="row" spacing={1} justifyContent="flex-end" sx={{ mt: 2, pt: 1.5, borderTop: 1, borderColor: 'divider' }}>
          <Button onClick={clearMobileFilterDraft}>Clear all</Button>
          <Button variant="contained" onClick={applyMobileFilters}>Apply</Button>
        </Stack>
      </Box>
    </Drawer>
    <MobilePrimaryAction
      label="Add expense"
      icon={<AddIcon sx={{ mr: 1 }} />}
      onClick={() => onOpenAddExpense?.()}
      hidden={actionsHidden || mobileFiltersOpen || Boolean(selectedExpense || selectedPayment || pendingSettlement)}
      disabled={!onOpenAddExpense}
    />

    <Dialog open={Boolean(selectedExpense)} onClose={() => setSelectedExpenseId(null)} fullWidth maxWidth="sm">
      <DialogTitle>{selectedExpense?.description || 'Expense details'}</DialogTitle>
      <DialogContent dividers>
        {selectedExpense && (
          <Stack spacing={1.25}>
            <Typography variant="h5" color="primary">{currency(selectedExpense.amount)}</Typography>
            <Typography><strong>Category:</strong> {selectedExpense.category || 'Other'}</Typography>
            <Box>
              <Typography variant="subtitle2" sx={{ fontWeight: 600, mb: 0.5 }}>Paid by</Typography>
              <Stack spacing={0.5}>
                {getExpenseContributions(selectedExpense).map(({ email, amount }) => (
                  <Stack key={email} direction="row" justifyContent="space-between" gap={2}>
                    <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>{displayUserName(email)}
                      {selectedPayers && <Box component="span" display="block">{paymentLabel(selectedPayers, email, currency)}</Box>}
                    </Typography>
                    <Typography variant="body2" sx={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{currency(amount)}</Typography>
                  </Stack>
                ))}
              </Stack>
            </Box>
            <Typography><strong>Split method:</strong> {selectedSplit?.mode === 'shares' ? 'By shares' : selectedExpense.splitMode === 'percentage' ? 'Percentage' : selectedExpense.splitMode === 'amount' ? 'Custom amount' : 'Equal'}</Typography>
            <Typography><strong>Participants:</strong> {(selectedExpense.splitWith?.length ? selectedExpense.splitWith : trip.users).map((email) => getUserName(email)).join(', ')}</Typography>
            <Box>
              <Typography variant="subtitle2" sx={{ fontWeight: 600, mb: 0.5 }}>Per-person share</Typography>
              <Stack spacing={0.5}>
                {calculateExpenseShares(selectedExpense, trip).map(({ email, amount, percentage }) => (
                  <Stack key={email} direction="row" justifyContent="space-between" gap={2}>
                    <Typography variant="body2" color="text.secondary">{displayUserName(email)}{selectedSplit?.mode === 'shares' ? ' (' + shareLabel(selectedSplit.values[email]) + ')' : percentage !== undefined ? ` (${percentage}%)` : ''}</Typography>
                    <Typography variant="body2" sx={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{currency(amount)}</Typography>
                  </Stack>
                ))}
              </Stack>
            </Box>
            <Typography variant="body2" color="text.secondary"><strong>Date:</strong> {selectedExpense.timestamp?.toDate ? selectedExpense.timestamp.toDate().toLocaleString() : 'Unknown'}</Typography>
          </Stack>
        )}
      </DialogContent>
      <DialogActions><Button onClick={() => setSelectedExpenseId(null)}>Close</Button></DialogActions>
    </Dialog>
    <Dialog open={Boolean(selectedPayment)} onClose={() => setSelectedPaymentId(null)} fullWidth maxWidth="sm">
      <DialogTitle>Payment details</DialogTitle>
      <DialogContent dividers>
        {selectedPayment && (
          <Stack spacing={1.25}>
            <Typography variant="h5" color="primary">{currency(selectedPayment.amount)}</Typography>
            <Typography><strong>From:</strong> {getUserName(selectedPayment.fromUser)}</Typography>
            <Typography><strong>To:</strong> {getUserName(selectedPayment.toUser)}</Typography>
            <Typography><strong>Payment method:</strong> {selectedPayment.method || 'Not specified'}</Typography>
            <Typography variant="body2" color="text.secondary"><strong>Date:</strong> {selectedPayment.timestamp?.toDate ? selectedPayment.timestamp.toDate().toLocaleString() : 'Unknown'}</Typography>
          </Stack>
        )}
      </DialogContent>
      <DialogActions><Button onClick={() => setSelectedPaymentId(null)}>Close</Button></DialogActions>
    </Dialog>
    <Dialog open={Boolean(pendingSettlement)} onClose={() => setPendingSettlement(null)} fullWidth maxWidth="xs">
      <DialogTitle>Record this payment?</DialogTitle>
      <DialogContent dividers>
        {pendingSettlement && (
          <Stack spacing={1}>
            <Typography><strong>From:</strong> {displayUserName(pendingSettlement.from)}</Typography>
            <Typography><strong>To:</strong> {displayUserName(pendingSettlement.to)}</Typography>
            <Typography><strong>Amount:</strong> {currency(pendingSettlement.amount)}</Typography>
            {getPaymentDetails(pendingSettlement.to) && <Typography variant="body2" color="text.secondary">{getPaymentDetails(pendingSettlement.to)}</Typography>}
            <Typography variant="body2" color="text.secondary">PuraTrip does not send money. After the payment is made outside the app, continue to record it and update everyone’s balance.</Typography>
          </Stack>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={() => setPendingSettlement(null)}>Cancel</Button>
        <Button variant="contained" onClick={() => {
          if (pendingSettlement) onSettlementClick?.(pendingSettlement.from, pendingSettlement.to, pendingSettlement.amount);
          setPendingSettlement(null);
        }}>Continue</Button>
      </DialogActions>
    </Dialog>
    </>
  );
};

export default FinancesTab;
