import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Avatar, Box, Button, Card, CardContent, Container, Stack, Typography } from '@mui/material';
import { ArrowBack as BackIcon, BarChart as ChartIcon } from '@mui/icons-material';
import { collection, doc, getDoc, getDocs, orderBy, query } from 'firebase/firestore';
import { db } from '../firebase/config';
import { calculateBalances, calculateExpenseShares, calculateSettlementSuggestions, getExpenseContributions, type ExpenseFunding } from '../utils/tripUtils';
import PageLoadingSkeleton from '../components/PageLoadingSkeleton';
import { getMemberProfiles } from '../utils/memberProfiles';

interface Trip {
  id: string;
  name: string;
  users: string[];
}

interface Expense extends ExpenseFunding {
  id: string;
  description: string;
  splitWith?: string[];
  category?: string;
}

interface Payment {
  id: string;
  fromUser: string;
  toUser: string;
  amount: number;
}

const currency = (amount: number) => `₹${Math.round(amount).toLocaleString('en-IN')}`;

const Bar = ({ value, max, color = 'primary.main' }: { value: number; max: number; color?: string }) => (
  <Box sx={{ height: 10, bgcolor: 'action.hover', borderRadius: 1, overflow: 'hidden', minWidth: 96 }}>
    <Box sx={{ width: `${max ? Math.max(4, (value / max) * 100) : 0}%`, height: '100%', bgcolor: color }} />
  </Box>
);

const TripAnalytics: React.FC = () => {
  const { tripId } = useParams<{ tripId: string }>();
  const navigate = useNavigate();
  const [trip, setTrip] = useState<Trip | null>(null);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [users, setUsers] = useState<Record<string, { name?: string; email?: string }>>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!tripId) return;

    const loadAnalytics = async () => {
      setLoading(true);
      const [tripSnap, expensesSnap, paymentsSnap, usersSnap, tripOnlySnap] = await Promise.all([
        getDoc(doc(db, 'trips', tripId)),
        getDocs(query(collection(db, 'trips', tripId, 'expenses'), orderBy('timestamp', 'desc'))),
        getDocs(query(collection(db, 'trips', tripId, 'payments'), orderBy('timestamp', 'desc'))),
        getMemberProfiles(tripId),
        getDocs(collection(db, 'trips', tripId, 'dummyUsers')),
      ]);

      const tripOnly = tripOnlySnap.docs.filter(item => !item.data().mergedInto);
      if (tripSnap.exists()) {
        const data = tripSnap.data() as Omit<Trip, 'id'>;
        const users = [...new Set([...data.users, ...tripOnly.map(item => item.id)])];
        setTrip({ id: tripSnap.id, ...data, users });
      }
      setExpenses(expensesSnap.docs.map((item) => ({ id: item.id, ...(item.data() as Omit<Expense, 'id'>) })));
      setPayments(paymentsSnap.docs.map((item) => ({ id: item.id, ...(item.data() as Omit<Payment, 'id'>) })));

      const usersMap: Record<string, { name?: string; email?: string }> = {};
      tripOnly.forEach(item => {
        usersMap[item.id] = { name: item.data().username?.trim() || 'Trip-only participant' };
      });
      Object.values(usersSnap).forEach((data) => {
        if (data.email) usersMap[data.email] = { email: data.email, name: data.name };
      });
      setUsers(usersMap);
      setLoading(false);
    };

    loadAnalytics().catch((error) => {
      console.error('Failed to load analytics', error);
      setLoading(false);
    });
  }, [tripId]);

  const analytics = useMemo(() => {
    if (!trip) return null;

    const contribution: Record<string, number> = {};
    const expensesByPerson: Record<string, Array<{ expense: Expense; paidAmount: number }>> = {};
    const sharePerPerson = trip.users.reduce<Record<string, number>>((acc, email) => {
      acc[email] = 0;
      return acc;
    }, {});
    expenses.forEach((expense) => {
      const payers = getExpenseContributions(expense);
      payers.forEach(({ email, amount }) => {
        contribution[email] = (contribution[email] || 0) + amount;
        (expensesByPerson[email] ??= []).push({ expense, paidAmount: amount });
      });
      // Match balances and Android: carry single-payer fractions until display.
      calculateExpenseShares(expense, trip, payers.length > 1).forEach(({ email, amount }) => {
        if (Object.hasOwn(sharePerPerson, email)) sharePerPerson[email] += amount;
      });
    });
    const balances = calculateBalances(expenses, payments, trip);
    const settlements = calculateSettlementSuggestions(expenses, payments, trip);
    const categorySpend = expenses.reduce<Record<string, number>>((acc, expense) => {
      const category = expense.category || 'Other';
      acc[category] = (acc[category] || 0) + Number(expense.amount || 0);
      return acc;
    }, {});
    const totalExpense = expenses.reduce((sum, expense) => sum + Number(expense.amount || 0), 0);
    const maxContribution = Math.max(1, ...Object.values(contribution));
    const maxBalance = Math.max(1, ...Object.values(balances).map((value) => Math.abs(value)));
    const maxCategorySpend = Math.max(1, ...Object.values(categorySpend));
    const maxShare = Math.max(1, ...Object.values(sharePerPerson));

    return { contribution, expensesByPerson, sharePerPerson, balances, settlements, categorySpend, totalExpense, maxContribution, maxBalance, maxCategorySpend, maxShare };
  }, [expenses, payments, trip]);

  const getUserName = (email: string) => users[email]?.name || email;

  if (loading || !trip || !analytics) {
    return (
      <PageLoadingSkeleton />
    );
  }

  return (
    <Box sx={{ minHeight: '100vh', bgcolor: 'background.default' }}>
      <Container maxWidth="lg" sx={{ py: { xs: 2, md: 4 }, px: { xs: 1.5, sm: 3 } }}>
        <Stack direction="row" spacing={1.5} alignItems="center" sx={{ mb: 3 }}>
          <Button startIcon={<BackIcon />} onClick={() => navigate(`/trip/${trip.id}`)}>
            Back
          </Button>
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="overline" color="primary" sx={{ fontWeight: 600 }}>Analytics</Typography>
            <Typography variant="h4" sx={{ fontSize: { xs: '1.7rem', md: '2.125rem' }, wordBreak: 'break-word' }}>
              {trip.name}
            </Typography>
          </Box>
        </Stack>

        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(3, minmax(0, 1fr))' }, gap: 2, mb: 2 }}>
          <Card><CardContent><Typography color="text.secondary">Total Expense</Typography><Typography variant="h5">{currency(expenses.reduce((sum, expense) => sum + expense.amount, 0))}</Typography></CardContent></Card>
          <Card><CardContent><Typography color="text.secondary">Payments</Typography><Typography variant="h5">{currency(payments.reduce((sum, payment) => sum + payment.amount, 0))}</Typography></CardContent></Card>
          <Card><CardContent><Typography color="text.secondary">Settlement Items</Typography><Typography variant="h5">{analytics.settlements.length}</Typography></CardContent></Card>
        </Box>

        <Stack spacing={2}>
          <Card>
            <CardContent>
              <Typography variant="h6" sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                <ChartIcon color="primary" /> Contribution Per Person
              </Typography>
              <Stack spacing={1.5}>
                {trip.users.map((email) => (
                  <Stack key={email} direction={{ xs: 'column', sm: 'row' }} spacing={1} alignItems={{ xs: 'stretch', sm: 'center' }}>
                    <Typography sx={{ width: { sm: 220 }, fontWeight: 700, wordBreak: 'break-word' }}>{getUserName(email)}</Typography>
                    <Box sx={{ flex: 1 }}><Bar value={analytics.contribution[email] || 0} max={analytics.maxContribution} /></Box>
                    <Typography sx={{ width: { sm: 120 }, textAlign: { sm: 'right' } }}>{currency(analytics.contribution[email] || 0)}</Typography>
                  </Stack>
                ))}
              </Stack>
            </CardContent>
          </Card>

          <Card>
            <CardContent>
              <Typography variant="h6" sx={{ mb: 2 }}>Category-wise Spend</Typography>
              {Object.keys(analytics.categorySpend).length === 0 ? (
                <Typography color="text.secondary">No expenses added yet.</Typography>
              ) : (
                <Stack spacing={1.5}>
                  {Object.entries(analytics.categorySpend)
                    .sort(([, first], [, second]) => second - first)
                    .map(([category, amount]) => (
                      <Stack key={category} direction={{ xs: 'column', sm: 'row' }} spacing={1} alignItems={{ xs: 'stretch', sm: 'center' }}>
                        <Typography sx={{ width: { sm: 160 }, fontWeight: 700 }}>{category}</Typography>
                        <Box sx={{ flex: 1 }}><Bar value={amount} max={analytics.maxCategorySpend} color="secondary.main" /></Box>
                        <Typography sx={{ width: { sm: 160 }, textAlign: { sm: 'right' }, fontWeight: 600 }}>
                          {currency(amount)} ({Math.round((amount / analytics.totalExpense) * 100)}%)
                        </Typography>
                      </Stack>
                    ))}
                </Stack>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardContent>
              <Typography variant="h6" sx={{ mb: 2 }}>Per-person Share</Typography>
              <Stack spacing={1.5}>
                {trip.users.map((email) => (
                  <Stack key={email} direction={{ xs: 'column', sm: 'row' }} spacing={1} alignItems={{ xs: 'stretch', sm: 'center' }}>
                    <Typography sx={{ width: { sm: 220 }, fontWeight: 700, wordBreak: 'break-word' }}>{getUserName(email)}</Typography>
                    <Box sx={{ flex: 1 }}><Bar value={analytics.sharePerPerson[email] || 0} max={analytics.maxShare} color="info.main" /></Box>
                    <Typography sx={{ width: { sm: 120 }, textAlign: { sm: 'right' }, fontWeight: 600 }}>{currency(analytics.sharePerPerson[email] || 0)}</Typography>
                  </Stack>
                ))}
              </Stack>
            </CardContent>
          </Card>

          <Card>
            <CardContent>
              <Typography variant="h6" sx={{ mb: 2 }}>Expenses Per Person</Typography>
              <Stack spacing={2}>
                {trip.users.map((email) => {
                  const personExpenses = analytics.expensesByPerson[email] || [];
                  const total = analytics.contribution[email] || 0;
                  return (
                    <Box key={email} sx={{ border: 1, borderColor: 'divider', borderRadius: 1.5, p: 1.5 }}>
                      <Stack direction="row" justifyContent="space-between" spacing={1} alignItems="center" sx={{ mb: personExpenses.length ? 1 : 0 }}>
                        <Typography sx={{ fontWeight: 600, wordBreak: 'break-word' }}>{getUserName(email)}</Typography>
                        <Typography sx={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{currency(total)}</Typography>
                      </Stack>
                      {personExpenses.length === 0 ? (
                        <Typography variant="body2" color="text.secondary">No expenses paid.</Typography>
                      ) : (
                        <Stack spacing={0.75}>
                          {personExpenses.map(({ expense, paidAmount }) => (
                            <Stack key={expense.id} direction="row" justifyContent="space-between" spacing={1} alignItems="baseline">
                              <Typography variant="body2" sx={{ minWidth: 0, wordBreak: 'break-word' }}>
                                {expense.description} <Box component="span" sx={{ color: 'text.secondary' }}>({expense.category || 'Other'})</Box>
                              </Typography>
                              <Typography variant="body2" sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>{currency(paidAmount)}</Typography>
                            </Stack>
                          ))}
                        </Stack>
                      )}
                    </Box>
                  );
                })}
              </Stack>
            </CardContent>
          </Card>

          <Card>
            <CardContent>
              <Typography variant="h6" sx={{ mb: 2 }}>Owed / Owes</Typography>
              <Stack spacing={1.5}>
                {trip.users.map((email) => {
                  const balance = analytics.balances[email] || 0;
                  const positive = balance >= 0;
                  return (
                    <Stack key={email} direction={{ xs: 'column', sm: 'row' }} spacing={1} alignItems={{ xs: 'stretch', sm: 'center' }}>
                      <Stack direction="row" spacing={1} alignItems="center" sx={{ width: { sm: 220 } }}>
                        <Avatar sx={{ width: 30, height: 30, bgcolor: positive ? 'success.main' : 'error.main' }}>
                          {getUserName(email)[0]?.toUpperCase()}
                        </Avatar>
                        <Typography sx={{ fontWeight: 700, wordBreak: 'break-word' }}>{getUserName(email)}</Typography>
                      </Stack>
                      <Box sx={{ flex: 1 }}><Bar value={Math.abs(balance)} max={analytics.maxBalance} color={positive ? 'success.main' : 'error.main'} /></Box>
                      <Typography sx={{ width: { sm: 160 }, textAlign: { sm: 'right' }, color: positive ? 'success.main' : 'error.main', fontWeight: 600 }}>
                        {positive ? `Gets ${currency(balance)}` : `Owes ${currency(Math.abs(balance))}`}
                      </Typography>
                    </Stack>
                  );
                })}
              </Stack>
            </CardContent>
          </Card>

          <Card>
            <CardContent>
              <Typography variant="h6" sx={{ mb: 2 }}>Suggested Settlements</Typography>
              {analytics.settlements.length === 0 ? (
                <Typography color="text.secondary">Everyone is settled.</Typography>
              ) : (
                <Stack spacing={1}>
                  {analytics.settlements.map((item) => (
                    <Typography key={`${item.from}-${item.to}-${item.amount}`}>
                      {getUserName(item.from)} pays {getUserName(item.to)}: <strong>{currency(item.amount)}</strong>
                    </Typography>
                  ))}
                </Stack>
              )}
            </CardContent>
          </Card>
        </Stack>
      </Container>
    </Box>
  );
};

export default TripAnalytics;
