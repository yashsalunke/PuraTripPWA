import React, { useEffect, useRef, useState, useCallback } from 'react';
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
  Fab,
  CircularProgress,
  Stack,
  Chip,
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
} from '@mui/icons-material';
import { collection, query, orderBy, limit, startAfter, getDocs, QueryDocumentSnapshot } from 'firebase/firestore';
import { db } from '../firebase/config';

interface Expense {
  id: string;
  description: string;
  amount: number;
  paidBy: string;
  splitWith?: string[];
  timestamp: any;
  category?: string;
}

interface Payment {
  id: string;
  fromUser: string;
  toUser: string;
  amount: number;
  timestamp: any;
  method?: string;
}

interface Trip {
  id: string;
  name: string;
  users: string[];
  createdBy: string;
}

interface FinancesTabProps {
  trip: Trip;
  expenses: Expense[];
  payments: Payment[];
  getUserName: (email: string) => string;
  calculateBalances: () => Record<string, number>;
  calculateSettlementSuggestions: () => Array<{ from: string; to: string; amount: number }>;
  onExpenseMenuOpen: (event: React.MouseEvent<HTMLElement>, expense: Expense) => void;
  onSettlementClick?: (from: string, to: string, amount: number) => void;
  onOpenAddExpense?: () => void;
  onOpenAddPayment?: () => void;
  onPaymentMenuOpen?: (event: React.MouseEvent<HTMLElement>, payment: Payment) => void;
}

const currency = (amount: number) => `Rs ${amount.toFixed(2)}`;

const FinancesTab: React.FC<FinancesTabProps> = ({
  trip,
  expenses,
  payments,
  getUserName,
  calculateBalances,
  calculateSettlementSuggestions,
  onExpenseMenuOpen,
  onSettlementClick,
  onOpenAddExpense,
  onOpenAddPayment,
  onPaymentMenuOpen,
}) => {
  const fabSize: 'small' | 'medium' | 'large' = 'large';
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

  const EXPENSE_PAGE_SIZE = 25;
  const [pagedExpenses, setPagedExpenses] = useState<Expense[]>(expenses || []);
  const lastExpenseDocRef = useRef<QueryDocumentSnapshot | null>(null);
  const [loadingExpenses, setLoadingExpenses] = useState(false);
  const [hasMoreExpenses, setHasMoreExpenses] = useState(true);
  const expensesSentinelRef = useRef<HTMLDivElement | null>(null);

  const fetchExpensePage = useCallback(async (isFirst = false) => {
    if (!trip?.id) return;
    try {
      setLoadingExpenses(true);
      const q = isFirst
        ? query(collection(db, 'trips', trip.id, 'expenses'), orderBy('timestamp', 'desc'), limit(EXPENSE_PAGE_SIZE))
        : (lastExpenseDocRef.current
            ? query(collection(db, 'trips', trip.id, 'expenses'), orderBy('timestamp', 'desc'), startAfter(lastExpenseDocRef.current), limit(EXPENSE_PAGE_SIZE))
            : query(collection(db, 'trips', trip.id, 'expenses'), orderBy('timestamp', 'desc'), limit(EXPENSE_PAGE_SIZE)));

      const snap = await getDocs(q);
      const docs: Expense[] = [];
      snap.forEach((d) => docs.push({ ...(d.data() as Expense), id: d.id }));

      if (isFirst) setPagedExpenses(docs); else setPagedExpenses((prev) => [...prev, ...docs]);
      lastExpenseDocRef.current = snap.docs[snap.docs.length - 1] || null;
      setHasMoreExpenses(snap.docs.length === EXPENSE_PAGE_SIZE);
    } catch (err) {
      console.error('Failed to fetch expense page', err);
    } finally {
      setLoadingExpenses(false);
    }
  }, [trip?.id]);

  useEffect(() => {
    setPagedExpenses([]);
    lastExpenseDocRef.current = null;
    setHasMoreExpenses(true);
    fetchExpensePage(true);
  }, [trip?.id, fetchExpensePage]);

  useEffect(() => {
    if (!expensesSentinelRef.current) return;
    const obs = new IntersectionObserver((entries) => {
      const e = entries[0];
      if (e.isIntersecting && hasMoreExpenses && !loadingExpenses) {
        fetchExpensePage(false);
      }
    });
    obs.observe(expensesSentinelRef.current);
    return () => obs.disconnect();
  }, [hasMoreExpenses, loadingExpenses, fetchExpensePage]);

  const balances = calculateBalances();
  const suggestions = calculateSettlementSuggestions();

  return (
    <Box>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems={{ xs: 'flex-start', sm: 'center' }} justifyContent="space-between" sx={{ mb: 3 }}>
        <Box>
          <Typography variant="overline" color="primary" sx={{ fontWeight: 800 }}>
            Money
          </Typography>
          <Typography variant="h5">Trip Finances</Typography>
        </Box>
        <Stack direction="row" spacing={1}>
          <Chip icon={<ReceiptLong />} label={`${expenses.length} expenses`} variant="outlined" />
          <Chip icon={<PaymentIcon />} label={`${payments.length} payments`} variant="outlined" />
        </Stack>
      </Stack>

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' }, gap: 3 }}>
        <Stack spacing={3}>
          <Box>
            <Typography variant="h6" sx={{ mb: 2 }}>Current Balances</Typography>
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
          </Box>

          <Box>
            <Typography variant="h6" sx={{ mb: 2 }}>How to Settle Up</Typography>
            {suggestions.length === 0 ? (
              <Grow in>
                <Paper elevation={0} sx={{ p: 4, textAlign: 'center', borderRadius: 2, bgcolor: 'background.paper', border: 1, borderColor: 'divider' }}>
                  <AttachMoney sx={{ fontSize: 48, color: 'text.secondary', mb: 2 }} />
                  <Typography variant="h6" color="text.secondary">
                    All debts are settled. Everyone is even.
                  </Typography>
                </Paper>
              </Grow>
            ) : (
              <Stack spacing={2}>
                {suggestions.map((suggestion, index) => (
                  <Grow in style={{ transformOrigin: '0 0 0' }} timeout={300 + index * 100} key={`${suggestion.from}-${suggestion.to}-${suggestion.amount}`}>
                    <Card>
                      <CardContent sx={{ p: 2.5, '&:last-child': { pb: 2.5 } }}>
                        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ xs: 'flex-start', sm: 'center' }} justifyContent="space-between">
                          <Stack direction="row" spacing={1.5} alignItems="center">
                            <Avatar sx={{ bgcolor: 'primary.main' }}>
                              <PaymentIcon />
                            </Avatar>
                            <Box>
                              <Typography variant="h6">
                                {getUserName(suggestion.from)} pays {getUserName(suggestion.to)}
                              </Typography>
                              <Typography variant="body2" color="text.secondary">
                                Suggested settlement
                              </Typography>
                            </Box>
                          </Stack>
                          <Stack direction="row" spacing={1.5} alignItems="center">
                            <Typography variant="h5" color="primary" sx={{ fontWeight: 800 }}>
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
          </Box>

          <Box>
            <Typography variant="h6" sx={{ mb: 2 }}>Payment History</Typography>
            {payments.length === 0 ? (
              <Grow in>
                <Paper elevation={0} sx={{ p: 4, textAlign: 'center', borderRadius: 2, bgcolor: 'background.paper', border: 1, borderColor: 'divider' }}>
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
                    <Card>
                      <CardContent sx={{ p: 2.5, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2 }}>
                        <Stack direction="row" spacing={1.5} alignItems="center" sx={{ minWidth: 0 }}>
                          <Avatar sx={{ bgcolor: 'primary.main' }}>
                            <AttachMoney />
                          </Avatar>
                          <Box sx={{ minWidth: 0 }}>
                            <Typography variant="h6" sx={{ wordBreak: 'break-word' }}>{getUserName(payment.fromUser)} paid {getUserName(payment.toUser)}</Typography>
                            <Typography variant="body2" color="text.secondary">
                              {payment.timestamp?.toDate().toLocaleDateString()}
                            </Typography>
                          </Box>
                        </Stack>
                        <Stack direction="row" spacing={1} alignItems="center">
                          <Typography variant="h5" color="primary" sx={{ fontWeight: 800, whiteSpace: 'nowrap' }}>
                            {currency(payment.amount)}
                          </Typography>
                          {onPaymentMenuOpen && (
                            <IconButton size="small" onClick={(e) => onPaymentMenuOpen(e, payment)}>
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
          </Box>
        </Stack>

        <Box>
          <Typography variant="h6" sx={{ mb: 2 }}>Expenses</Typography>
          {pagedExpenses.length === 0 ? (
            loadingExpenses ? (
              <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: 180 }}>
                <CircularProgress />
              </Box>
            ) : (
              <Grow in>
                <Paper elevation={0} sx={{ p: 4, textAlign: 'center', borderRadius: 2, bgcolor: 'background.paper', border: 1, borderColor: 'divider' }}>
                  <ReceiptLong sx={{ fontSize: 48, color: 'text.secondary', mb: 2 }} />
                  <Typography variant="h6" color="text.secondary">No expenses added yet</Typography>
                  <Typography variant="body2" color="text.secondary">Use the add button to start tracking trip costs.</Typography>
                </Paper>
              </Grow>
            )
          ) : (
            <>
              <Stack spacing={2}>
                {pagedExpenses.map((expense) => (
                  <Grow in key={expense.id}>
                    <Card sx={{ transition: 'transform 160ms ease, box-shadow 160ms ease', '&:hover': { transform: 'translateY(-2px)' } }}>
                      <CardContent sx={{ p: 2.5, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2 }}>
                        <Stack direction="row" spacing={1.5} alignItems="center" sx={{ minWidth: 0, flex: 1 }}>
                          <Avatar sx={{ bgcolor: 'secondary.main', width: 52, height: 52 }}>
                            {getCategoryIcon(expense.category || 'Other')}
                          </Avatar>
                          <Box sx={{ minWidth: 0, flex: 1 }}>
                            <Typography variant="h6" sx={{ wordBreak: 'break-word' }}>{expense.description}</Typography>
                            <Typography variant="body2" color="text.secondary">
                              Paid by {getUserName(expense.paidBy)}
                            </Typography>
                            <Typography variant="body2" color="text.secondary" sx={{ wordBreak: 'break-word' }}>
                              Split with {(expense.splitWith && expense.splitWith.length > 0 ? expense.splitWith : trip.users).map(email => getUserName(email)).join(', ')}
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                              {expense.timestamp?.toDate().toLocaleDateString()}
                            </Typography>
                          </Box>
                        </Stack>
                        <Stack direction="row" spacing={1} alignItems="center">
                          <Typography variant="h5" color="primary" sx={{ fontWeight: 800, whiteSpace: 'nowrap' }}>
                            {currency(expense.amount)}
                          </Typography>
                          <IconButton onClick={(e) => onExpenseMenuOpen(e, expense)} size="small">
                            <MoreVertIcon />
                          </IconButton>
                        </Stack>
                      </CardContent>
                    </Card>
                  </Grow>
                ))}
              </Stack>

              <div ref={expensesSentinelRef} style={{ height: 1 }} />
              {loadingExpenses && (
                <Box sx={{ display: 'flex', justifyContent: 'center', mt: 2 }}>
                  <CircularProgress size={20} />
                </Box>
              )}
              {!loadingExpenses && hasMoreExpenses && (
                <Typography variant="body2" color="text.secondary" sx={{ mt: 2, textAlign: 'center' }}>
                  Scroll to load more expenses
                </Typography>
              )}
            </>
          )}
        </Box>
      </Box>

      <Box sx={{ position: 'fixed', right: 16, bottom: 80, display: 'flex', flexDirection: 'column', gap: 1, zIndex: 1400 }}>
        {onOpenAddExpense && (
          <Fab color="primary" size={fabSize} onClick={onOpenAddExpense} aria-label="Add expense" title="Add Expense">
            <AddIcon sx={{ fontSize: 28 }} />
          </Fab>
        )}
        {onOpenAddPayment && (
          <Fab color="secondary" size={fabSize} onClick={onOpenAddPayment} aria-label="Add payment" title="Add Payment">
            <PaymentIcon sx={{ fontSize: 28 }} />
          </Fab>
        )}
      </Box>
    </Box>
  );
};

export default FinancesTab;
