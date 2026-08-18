import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Avatar, Box, Button, Card, CardContent, CircularProgress, Container, Stack, Typography } from '@mui/material';
import { ArrowBack as BackIcon, BarChart as ChartIcon } from '@mui/icons-material';
import { collection, doc, getDoc, getDocs, orderBy, query } from 'firebase/firestore';
import { db } from '../firebase/config';
import { calculateBalances, calculateSettlementSuggestions } from '../utils/tripUtils';

interface Trip {
  id: string;
  name: string;
  users: string[];
}

interface Expense {
  id: string;
  description: string;
  amount: number;
  paidBy: string;
  splitWith?: string[];
}

interface Payment {
  id: string;
  fromUser: string;
  toUser: string;
  amount: number;
}

const currency = (amount: number) => `Rs ${amount.toFixed(2)}`;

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
      const [tripSnap, expensesSnap, paymentsSnap, usersSnap] = await Promise.all([
        getDoc(doc(db, 'trips', tripId)),
        getDocs(query(collection(db, 'trips', tripId, 'expenses'), orderBy('timestamp', 'desc'))),
        getDocs(query(collection(db, 'trips', tripId, 'payments'), orderBy('timestamp', 'desc'))),
        getDocs(collection(db, 'users')),
      ]);

      if (tripSnap.exists()) setTrip({ id: tripSnap.id, ...(tripSnap.data() as Omit<Trip, 'id'>) });
      setExpenses(expensesSnap.docs.map((item) => ({ id: item.id, ...(item.data() as Omit<Expense, 'id'>) })));
      setPayments(paymentsSnap.docs.map((item) => ({ id: item.id, ...(item.data() as Omit<Payment, 'id'>) })));

      const usersMap: Record<string, { name?: string; email?: string }> = {};
      usersSnap.forEach((item) => {
        const data = item.data();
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

    const contribution = trip.users.reduce<Record<string, number>>((acc, email) => {
      acc[email] = expenses.filter((expense) => expense.paidBy === email).reduce((sum, expense) => sum + Number(expense.amount || 0), 0);
      return acc;
    }, {});
    const balances = calculateBalances(expenses, payments, trip);
    const settlements = calculateSettlementSuggestions(expenses, payments, trip);
    const maxContribution = Math.max(1, ...Object.values(contribution));
    const maxBalance = Math.max(1, ...Object.values(balances).map((value) => Math.abs(value)));

    return { contribution, balances, settlements, maxContribution, maxBalance };
  }, [expenses, payments, trip]);

  const getUserName = (email: string) => users[email]?.name || email;

  if (loading || !trip || !analytics) {
    return (
      <Box sx={{ minHeight: '100vh', display: 'grid', placeItems: 'center' }}>
        <CircularProgress />
      </Box>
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
            <Typography variant="overline" color="primary" sx={{ fontWeight: 800 }}>Analytics</Typography>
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
                      <Typography sx={{ width: { sm: 160 }, textAlign: { sm: 'right' }, color: positive ? 'success.main' : 'error.main', fontWeight: 800 }}>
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
