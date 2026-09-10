import React, { useRef, useState } from 'react';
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
  Chip,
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
} from '@mui/icons-material';
import { useTheme } from '@mui/material/styles';
import { auth } from '../firebase/config';
import type { Timestamp } from 'firebase/firestore';

interface Expense {
  id: string;
  description: string;
  amount: number;
  paidBy: string;
  splitWith?: string[];
  splitMode?: 'equal' | 'percentage' | 'amount';
  splitValues?: Record<string, number>;
  timestamp: Timestamp;
  category?: string;
}

interface Payment {
  id: string;
  fromUser: string;
  toUser: string;
  amount: number;
  timestamp: Timestamp;
  method?: string;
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
  trip: Trip;
  expenses: Expense[];
  payments: Payment[];
  getUserName: (email: string) => string;
  users?: Record<string, UserProfile>;
  calculateBalances: () => Record<string, number>;
  calculateSettlementSuggestions: () => Array<{ from: string; to: string; amount: number }>;
  onExpenseMenuOpen: (event: React.MouseEvent<HTMLElement>, expense: Expense) => void;
  onSettlementClick?: (from: string, to: string, amount: number) => void;
  onOpenAddExpense?: () => void;
  onOpenAddPayment?: () => void;
  onPaymentMenuOpen?: (event: React.MouseEvent<HTMLElement>, payment: Payment) => void;
}

const currency = (amount: number) => `Rs ${Math.round(amount)}`;
type FinanceSection = 'balances' | 'settle' | 'payments' | 'expenses';

const FinancesTab: React.FC<FinancesTabProps> = ({
  trip,
  expenses,
  payments,
  getUserName,
  users = {},
  calculateBalances,
  calculateSettlementSuggestions,
  onExpenseMenuOpen,
  onSettlementClick,
  onOpenAddExpense,
  onOpenAddPayment,
  onPaymentMenuOpen,
}) => {
  const theme = useTheme();
  const isCompactScreen = useMediaQuery(theme.breakpoints.down('md'));
  const [openSections, setOpenSections] = useState<Record<FinanceSection, boolean>>({
    balances: false,
    settle: true,
    payments: false,
    expenses: false,
  });
  const [highlightedSection, setHighlightedSection] = useState<FinanceSection | null>(null);
  const [selectedExpense, setSelectedExpense] = useState<Expense | null>(null);
  const [selectedPayment, setSelectedPayment] = useState<Payment | null>(null);
  const [categoryFilter, setCategoryFilter] = useState('');
  const [spenderFilter, setSpenderFilter] = useState('');
  const [includedPersonFilter, setIncludedPersonFilter] = useState('');
  const paymentsSectionRef = useRef<HTMLDivElement | null>(null);
  const expensesSectionRef = useRef<HTMLDivElement | null>(null);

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

  const balances = calculateBalances();
  const suggestions = calculateSettlementSuggestions();
  const expenseCategories = Array.from(new Set(expenses.map((expense) => expense.category || 'Other'))).sort();
  const sortedUsers = [...trip.users].sort((first, second) => getUserName(first).localeCompare(getUserName(second)));
  const filteredExpenses = expenses.filter((expense) => {
    const includedPeople = expense.splitWith?.length ? expense.splitWith : trip.users;
    return (!categoryFilter || (expense.category || 'Other') === categoryFilter)
      && (!spenderFilter || expense.paidBy === spenderFilter)
      && (!includedPersonFilter || includedPeople.includes(includedPersonFilter));
  });
  const currentUserEmail = auth.currentUser?.email || '';
  const mySettlements = suggestions.filter((suggestion) => suggestion.from === currentUserEmail || suggestion.to === currentUserEmail);
  const mySettlement = mySettlements[0];
  const myBalance = balances[currentUserEmail] || 0;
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
    : myBalance < -0.01
      ? `You owe ${currency(Math.abs(myBalance))}`
      : myBalance > 0.01
        ? `You are owed ${currency(myBalance)}`
        : 'All settled';
  const sectionPanelSx = {
    p: { xs: 1, md: 2 },
    border: 1,
    borderColor: 'divider',
    borderRadius: 2,
    bgcolor: 'background.paper',
  };

  const isSectionOpen = (section: FinanceSection) => !isCompactScreen || openSections[section];
  const toggleSection = (section: FinanceSection) => {
    if (!isCompactScreen) return;
    setOpenSections((prev) => ({ ...prev, [section]: !prev[section] }));
  };

  const focusSection = (section: 'payments' | 'expenses') => {
    setOpenSections((prev) => ({ ...prev, [section]: true }));
    setHighlightedSection(section);
    window.setTimeout(() => {
      const target = section === 'payments' ? paymentsSectionRef.current : expensesSectionRef.current;
      target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 0);
    window.setTimeout(() => setHighlightedSection((current) => current === section ? null : current), 1600);
  };

  const SectionHeader = ({
    section,
    title,
    summary,
  }: {
    section: FinanceSection;
    title: string;
    summary?: string;
  }) => {
    const open = isSectionOpen(section);

    return (
      <Box
        onClick={() => toggleSection(section)}
        role={isCompactScreen ? 'button' : undefined}
        tabIndex={isCompactScreen ? 0 : undefined}
        onKeyDown={(event) => {
          if (!isCompactScreen) return;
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
          gap: 1.5,
          cursor: { xs: 'pointer', md: 'default' },
          p: { xs: 1.5, md: 0 },
          borderRadius: 1.5,
          bgcolor: 'transparent',
          '&:hover': {
            bgcolor: { xs: 'action.hover', md: 'transparent' },
          },
        }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="h6">{title}</Typography>
          {summary && (
            <Typography variant="body2" color="text.secondary" sx={{ display: { md: 'none' } }}>
              {summary}
            </Typography>
          )}
        </Box>
        <IconButton
          size="small"
          sx={{
            display: { xs: 'inline-flex', md: 'none' },
            transform: open ? 'rotate(180deg)' : 'rotate(0deg)',
            transition: 'transform 160ms ease',
          }}
          aria-label={open ? `Collapse ${title}` : `Expand ${title}`}
        >
          <ExpandMoreIcon />
        </IconButton>
      </Box>
    );
  };

  return (
    <>
    <Box>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems={{ xs: 'stretch', sm: 'center' }} justifyContent="space-between" sx={{ mb: { xs: 2, md: 3 } }}>
        <Box>
          <Typography variant="overline" color="primary" sx={{ fontWeight: 800 }}>
            Money
          </Typography>
          <Typography variant="h5">Trip Finances</Typography>
        </Box>
      </Stack>

      <Card sx={{ mb: 1.25, color: 'primary.contrastText', background: 'linear-gradient(135deg, #102a43 0%, #176b87 100%)' }}>
        <CardContent sx={{ py: 0.75, px: { xs: 1, md: 1.5 }, '&:last-child': { pb: 0.75 } }}>
          {mySettlements.length > 0 ? (
            <Stack spacing={0.5}>
              {mySettlements.map((settlement) => {
                const isPaying = settlement.from === currentUserEmail;
                const text = isPaying
                  ? `You owe ${currency(settlement.amount)} to ${getUserName(settlement.to)}`
                  : `You get ${currency(settlement.amount)} from ${getUserName(settlement.from)}`;

                return (
                  <Stack key={`${settlement.from}-${settlement.to}-${settlement.amount}`} direction="row" spacing={0.75} alignItems="center" justifyContent="space-between">
                    <Typography variant="body2" sx={{ fontWeight: 700, lineHeight: 1.2 }}>{text}</Typography>
                    <Button variant="contained" color="secondary" size="small" onClick={() => onSettlementClick?.(settlement.from, settlement.to, settlement.amount)} sx={{ minWidth: 92, px: 1, fontWeight: 800, whiteSpace: 'nowrap' }}>
                      Settle up
                    </Button>
                  </Stack>
                );
              })}
            </Stack>
          ) : (
            <Stack direction="row" spacing={0.75} alignItems="center" justifyContent="space-between">
              <Typography variant="body2" sx={{ fontWeight: 700 }}>{settlementTitle}</Typography>
              <Button variant="outlined" color="inherit" size="small" onClick={onOpenAddExpense} sx={{ minWidth: 92, px: 1, borderColor: 'rgba(255,255,255,0.55)', color: 'inherit', whiteSpace: 'nowrap' }}>
                Add expense
              </Button>
            </Stack>
          )}
        </CardContent>
      </Card>

      <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" justifyContent={{ xs: 'stretch', sm: 'flex-end' }} sx={{ mb: { xs: 2.25, md: 3 }, width: '100%', '& .MuiButton-root': { flex: { xs: '1 1 calc(50% - 8px)', sm: '0 0 auto' } }, '& .MuiChip-root': { flex: { xs: '1 1 calc(50% - 8px)', sm: '0 0 auto' }, justifyContent: 'center' } }}>
        {onOpenAddExpense && (
          <Button variant="contained" size="large" startIcon={<AddIcon />} onClick={onOpenAddExpense}>
            Add Expense
          </Button>
        )}
        {onOpenAddPayment && (
          <Button variant="outlined" size="large" startIcon={<PaymentIcon />} onClick={onOpenAddPayment}>
            Add Payment
          </Button>
        )}
        <Chip icon={<ReceiptLong />} label={`${expenses.length} expenses`} variant="outlined" onClick={() => focusSection('expenses')} clickable aria-label="Show expenses" />
        <Chip icon={<PaymentIcon />} label={`${payments.length} payments`} variant="outlined" onClick={() => focusSection('payments')} clickable aria-label="Show payments" />
      </Stack>

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' }, gap: { xs: 2.25, md: 3 } }}>
        <Stack spacing={{ xs: 2.25, md: 3 }}>
          <Box ref={paymentsSectionRef} sx={{ ...sectionPanelSx, transition: 'background-color 180ms ease, box-shadow 180ms ease', ...(highlightedSection === 'payments' && { bgcolor: 'action.selected', boxShadow: 3 }) }}>
            <SectionHeader section="balances" title="Current Balances" summary={`${Object.keys(balances).length} member balances`} />
            <Collapse in={isSectionOpen('balances')} timeout="auto" unmountOnExit={false}>
              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)' }, gap: 2 }}>
                {Object.entries(balances).map(([email, balance]) => (
                  <Card key={email}>
                    <CardContent sx={{ p: 2.25, '&:last-child': { pb: 2.25 } }}>
                      <Stack direction="row" spacing={1.5} alignItems="center">
                        <Avatar sx={{ bgcolor: balance >= 0 ? 'success.main' : 'error.main', width: 40, height: 40 }}>
                          {balance >= 0 ? <PositiveIcon /> : <NegativeIcon />}
                        </Avatar>
                        <Box sx={{ minWidth: 0 }}>
                          <Typography variant="body1" sx={{ fontWeight: 700, wordBreak: 'break-word' }}>
                            {getUserName(email)}
                          </Typography>
                          <Typography variant="h6" sx={{ color: balance >= 0 ? 'success.main' : 'error.main' }}>
                            {balance >= 0 ? `Gets ${currency(balance)}` : `Owes ${currency(Math.abs(balance))}`}
                          </Typography>
                        </Box>
                      </Stack>
                    </CardContent>
                  </Card>
                ))}
              </Box>
            </Collapse>
          </Box>

          <Box sx={sectionPanelSx}>
            <SectionHeader section="settle" title="How to Settle Up" summary={mySettlements.length ? `${mySettlements.length} suggested payments for you` : 'You are settled'} />
            <Collapse in={isSectionOpen('settle')} timeout="auto" unmountOnExit={false}>
              {mySettlements.length === 0 ? (
                <Grow in>
                  <Paper elevation={0} sx={{ p: { xs: 3, md: 4 }, textAlign: 'center', borderRadius: 2, bgcolor: 'background.paper', border: 1, borderColor: 'divider' }}>
                    <AttachMoney sx={{ fontSize: 48, color: 'text.secondary', mb: 2 }} />
                    <Typography variant="h6" color="text.secondary">
                      All debts are settled. Everyone is even.
                    </Typography>
                  </Paper>
                </Grow>
              ) : (
                <Stack spacing={2}>
                  {mySettlements.map((suggestion, index) => (
                    <Grow in style={{ transformOrigin: '0 0 0' }} timeout={300 + index * 100} key={`${suggestion.from}-${suggestion.to}-${suggestion.amount}`}>
                      <Card>
                        <CardContent sx={{ p: 2.5, '&:last-child': { pb: 2.5 } }}>
                          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ xs: 'flex-start', sm: 'center' }} justifyContent="space-between">
                            <Stack direction="row" spacing={1.5} alignItems="center">
                              <Avatar sx={{ bgcolor: 'primary.main' }}>
                                <PaymentIcon />
                              </Avatar>
                              <Box sx={{ minWidth: 0 }}>
                                <Typography variant="h6" sx={{ fontSize: { xs: '1rem', sm: '1.25rem' }, wordBreak: 'break-word' }}>
                                  {getUserName(suggestion.from)} pays {getUserName(suggestion.to)}
                                </Typography>
                                <Typography variant="body2" color="text.secondary">
                                  Suggested settlement
                                </Typography>
                                {getPaymentDetails(suggestion.to) && <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>{getPaymentDetails(suggestion.to)}</Typography>}
                              </Box>
                            </Stack>
                            <Stack direction="row" spacing={1.5} alignItems="center" justifyContent="space-between" sx={{ width: { xs: '100%', sm: 'auto' } }}>
                              <Typography variant="h5" color="primary" sx={{ fontWeight: 800, fontSize: { xs: '1.25rem', sm: '1.5rem' } }}>
                                {currency(suggestion.amount)}
                              </Typography>
                              <Button variant="outlined" size="small" onClick={() => onSettlementClick && onSettlementClick(suggestion.from, suggestion.to, suggestion.amount)}>
                                Mark as Paid
                              </Button>
                            </Stack>
                          </Stack>
                        </CardContent>
                      </Card>
                    </Grow>
                  ))}
                </Stack>
              )}
            </Collapse>
          </Box>

          <Box sx={sectionPanelSx}>
            <SectionHeader section="payments" title="Payment History" summary={`${payments.length} payments recorded`} />
            <Collapse in={isSectionOpen('payments')} timeout="auto" unmountOnExit={false}>
              {payments.length === 0 ? (
                <Grow in>
                  <Paper elevation={0} sx={{ p: { xs: 3, md: 4 }, textAlign: 'center', borderRadius: 2, bgcolor: 'background.paper', border: 1, borderColor: 'divider' }}>
                    <AttachMoney sx={{ fontSize: 48, color: 'text.secondary', mb: 2 }} />
                    <Typography variant="h6" color="text.secondary">
                      No payments recorded yet.
                    </Typography>
                  </Paper>
                </Grow>
              ) : (
                <Stack spacing={2}>
                  {payments.map((payment) => (
                    <Grow in key={payment.id}>
                      <Card onClick={() => setSelectedPayment(payment)} role="button" tabIndex={0} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setSelectedPayment(payment); } }} sx={{ cursor: 'pointer' }}>
                        <CardContent sx={{ p: { xs: 2, md: 2.5 }, display: 'flex', flexDirection: { xs: 'column', sm: 'row' }, alignItems: { xs: 'stretch', sm: 'center' }, justifyContent: 'space-between', gap: { xs: 1.5, md: 2 } }}>
                          <Stack direction="row" spacing={1.5} alignItems="center" sx={{ minWidth: 0 }}>
                            <Avatar sx={{ bgcolor: 'primary.main' }}>
                              <AttachMoney />
                            </Avatar>
                            <Box sx={{ minWidth: 0 }}>
                              <Typography variant="h6" sx={{ fontSize: { xs: '1rem', sm: '1.25rem' }, wordBreak: 'break-word' }}>{getUserName(payment.fromUser)} paid {getUserName(payment.toUser)}</Typography>
                              <Typography variant="body2" color="text.secondary">
                                {payment.timestamp?.toDate ? payment.timestamp.toDate().toLocaleString() : 'Unknown'}
                              </Typography>
                            </Box>
                          </Stack>
                          <Stack direction="row" spacing={1} alignItems="center" justifyContent="space-between" sx={{ width: { xs: '100%', sm: 'auto' }, pl: { xs: 5.75, sm: 0 } }}>
                            <Typography variant="h5" color="primary" sx={{ fontWeight: 800, whiteSpace: 'nowrap', fontSize: { xs: '1.25rem', sm: '1.5rem' } }}>
                              {currency(payment.amount)}
                            </Typography>
                            {onPaymentMenuOpen && (
                              <IconButton size="small" aria-label={`Actions for payment from ${getUserName(payment.fromUser)}`} onClick={(e) => { e.stopPropagation(); onPaymentMenuOpen(e, payment); }}>
                                <MoreVertIcon />
                              </IconButton>
                            )}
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

        <Box ref={expensesSectionRef} sx={{ ...sectionPanelSx, transition: 'background-color 180ms ease, box-shadow 180ms ease', ...(highlightedSection === 'expenses' && { bgcolor: 'action.selected', boxShadow: 3 }) }}>
            <SectionHeader section="expenses" title="Expenses" summary={`${filteredExpenses.length} of ${expenses.length} expenses shown`} />
            <Collapse in={isSectionOpen('expenses')} timeout="auto" unmountOnExit={false}>
            {expenses.length === 0 ? (
              <Grow in>
                <Paper elevation={0} sx={{ p: { xs: 3, md: 4 }, textAlign: 'center', borderRadius: 2, bgcolor: 'background.paper', border: 1, borderColor: 'divider' }}>
                  <ReceiptLong sx={{ fontSize: 48, color: 'text.secondary', mb: 2 }} />
                  <Typography variant="h6" color="text.secondary">No expenses added yet</Typography>
                  <Typography variant="body2" color="text.secondary">Use the add button to start tracking trip costs.</Typography>
                </Paper>
              </Grow>
            ) : (
              <>
                <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, minmax(0, 1fr))' }, gap: 1, mb: 2 }}>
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
                </Box>
                {filteredExpenses.length === 0 ? (
                  <Typography color="text.secondary" sx={{ py: 2, textAlign: 'center' }}>No expenses match these filters.</Typography>
                ) : (
                <Stack spacing={2}>
                  {filteredExpenses.map((expense) => (
                    <Grow in key={expense.id}>
                      <Card onClick={() => setSelectedExpense(expense)} role="button" tabIndex={0} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setSelectedExpense(expense); } }} sx={{ cursor: 'pointer', transition: 'transform 160ms ease, box-shadow 160ms ease', '&:hover': { transform: { sm: 'translateY(-2px)' } } }}>
                        <CardContent sx={{ p: { xs: 2, md: 2.5 }, display: 'flex', flexDirection: { xs: 'column', sm: 'row' }, alignItems: { xs: 'stretch', sm: 'center' }, justifyContent: 'space-between', gap: { xs: 1.5, md: 2 } }}>
                          <Stack direction="row" spacing={1.5} alignItems="center" sx={{ minWidth: 0, flex: 1 }}>
                            <Avatar sx={{ bgcolor: 'secondary.main', width: { xs: 44, sm: 52 }, height: { xs: 44, sm: 52 } }}>
                              {getCategoryIcon(expense.category || 'Other')}
                            </Avatar>
                            <Box sx={{ minWidth: 0, flex: 1 }}>
                              <Typography variant="h6" sx={{ fontSize: { xs: '1rem', sm: '1.25rem' }, wordBreak: 'break-word' }}>{expense.description}</Typography>
                              <Typography variant="body2" color="text.secondary">
                                Paid by {getUserName(expense.paidBy)}
                              </Typography>
                              <Typography variant="body2" color="text.secondary" sx={{ wordBreak: 'break-word' }}>
                                Split with {(expense.splitWith && expense.splitWith.length > 0 ? expense.splitWith : trip.users).map(email => getUserName(email)).join(', ')}
                              </Typography>
                              <Typography variant="caption" color="text.secondary">
                                {expense.timestamp?.toDate ? expense.timestamp.toDate().toLocaleString() : 'Unknown'}
                              </Typography>
                            </Box>
                          </Stack>
                          <Stack direction="row" spacing={1} alignItems="center" justifyContent="space-between" sx={{ width: { xs: '100%', sm: 'auto' }, pl: { xs: 5.5, sm: 0 } }}>
                            <Typography variant="h5" color="primary" sx={{ fontWeight: 800, whiteSpace: 'nowrap', fontSize: { xs: '1.25rem', sm: '1.5rem' } }}>
                              {currency(expense.amount)}
                            </Typography>
                            <IconButton onClick={(e) => { e.stopPropagation(); onExpenseMenuOpen(e, expense); }} size="small" aria-label={`Actions for ${expense.description}`}>
                              <MoreVertIcon />
                            </IconButton>
                          </Stack>
                        </CardContent>
                      </Card>
                    </Grow>
                  ))}
                </Stack>
                )}

              </>
            )}
          </Collapse>
        </Box>
      </Box>
    </Box>
    <Dialog open={Boolean(selectedExpense)} onClose={() => setSelectedExpense(null)} fullWidth maxWidth="sm">
      <DialogTitle>{selectedExpense?.description || 'Expense details'}</DialogTitle>
      <DialogContent dividers>
        {selectedExpense && (
          <Stack spacing={1.25}>
            <Typography variant="h5" color="primary">{currency(selectedExpense.amount)}</Typography>
            <Typography><strong>Category:</strong> {selectedExpense.category || 'Other'}</Typography>
            <Typography><strong>Paid by:</strong> {getUserName(selectedExpense.paidBy)}</Typography>
            <Typography><strong>Split method:</strong> {selectedExpense.splitMode === 'percentage' ? 'Percentage' : selectedExpense.splitMode === 'amount' ? 'Custom amount' : 'Equal'}</Typography>
            <Typography><strong>Participants:</strong> {(selectedExpense.splitWith?.length ? selectedExpense.splitWith : trip.users).map((email) => getUserName(email)).join(', ')}</Typography>
            {selectedExpense.splitValues && selectedExpense.splitMode !== 'equal' && Object.entries(selectedExpense.splitValues as Record<string, number>).map(([email, value]) => (
              <Typography key={email} variant="body2" color="text.secondary">{getUserName(email)}: {selectedExpense.splitMode === 'percentage' ? `${value}% (Rs ${Math.round(selectedExpense.amount * value / 100)})` : currency(value)}</Typography>
            ))}
            <Typography variant="body2" color="text.secondary"><strong>Date:</strong> {selectedExpense.timestamp?.toDate ? selectedExpense.timestamp.toDate().toLocaleString() : 'Unknown'}</Typography>
          </Stack>
        )}
      </DialogContent>
      <DialogActions><Button onClick={() => setSelectedExpense(null)}>Close</Button></DialogActions>
    </Dialog>
    <Dialog open={Boolean(selectedPayment)} onClose={() => setSelectedPayment(null)} fullWidth maxWidth="sm">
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
      <DialogActions><Button onClick={() => setSelectedPayment(null)}>Close</Button></DialogActions>
    </Dialog>
    </>
  );
};

export default FinancesTab;
