import React, { useEffect, useState } from 'react';
import { Card, CardContent, Typography, Box, Avatar, Divider, IconButton, Collapse } from '@mui/material';
import { AttachMoney as MoneyIcon, TrendingUp as OwedIcon, TrendingDown as OwesIcon, ExpandMore as ExpandMoreIcon } from '@mui/icons-material';
import { collection, query, where, getDocs } from 'firebase/firestore';
import { db } from '../firebase/config';
import { Timestamp } from 'firebase/firestore';
import { calculateBalances } from '../utils/tripUtils';

interface Expense {
  id: string;
  description: string;
  amount: number;
  paidBy: string;
  splitWith?: string[];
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
  isActive: boolean;
}

interface User {
  email: string;
  name: string;
}

interface PaymentsSummaryProps {
  userEmail: string;
}

const PaymentsSummary: React.FC<PaymentsSummaryProps> = ({ userEmail }) => {
  const [aggregatedBalances, setAggregatedBalances] = useState<Record<string, number>>({});
  const [users, setUsers] = useState<Record<string, User>>({});
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState(true);

  

  useEffect(() => {
    const fetchAllData = async () => {
      try {
        // Fetch all active trips for the user
        const tripsQuery = query(
          collection(db, 'trips'),
          where('users', 'array-contains', userEmail),
          where('isActive', '==', true)
        );

        const tripsSnapshot = await getDocs(tripsQuery);
        const trips: Trip[] = [];
        tripsSnapshot.forEach(doc => {
          trips.push({ id: doc.id, ...doc.data() } as Trip);
        });

        // Fetch users data
        const usersQuery = query(collection(db, 'users'));
        const usersSnapshot = await getDocs(usersQuery);
        const usersData: Record<string, User> = {};
        usersSnapshot.forEach(doc => {
          const userData = doc.data() as User;
          usersData[userData.email] = userData;
        });
        setUsers(usersData);

        // Aggregate balances across all trips
        const allBalances: Record<string, number> = {};

        for (const trip of trips) {
          // Fetch expenses for this trip
          const expensesQuery = query(collection(db, 'trips', trip.id, 'expenses'));
          const expensesSnapshot = await getDocs(expensesQuery);
          const expenses: Expense[] = [];
          expensesSnapshot.forEach(doc => {
            expenses.push({ id: doc.id, ...doc.data() } as Expense);
          });

          // Fetch payments for this trip
          const paymentsQuery = query(collection(db, 'trips', trip.id, 'payments'));
          const paymentsSnapshot = await getDocs(paymentsQuery);
          const payments: Payment[] = [];
          paymentsSnapshot.forEach(doc => {
            payments.push({ id: doc.id, ...doc.data() } as Payment);
          });

          // Calculate balances for this trip
          const tripBalances = calculateBalances(expenses, payments, trip);

          // Aggregate balances
          Object.entries(tripBalances).forEach(([email, balance]) => {
            if (!allBalances[email]) {
              allBalances[email] = 0;
            }
            allBalances[email] += balance;
          });
        }

        setAggregatedBalances(allBalances);
        setLoading(false);
      } catch (error) {
        console.error('Error fetching payments summary:', error);
        setLoading(false);
      }
    };

    if (userEmail) {
      fetchAllData();
    }
  }, [userEmail]);

  const toggleExpanded = () => setExpanded(prev => !prev);

  const getUserName = (email: string) => {
    return users[email]?.name || email;
  };

  const owes = Object.entries(aggregatedBalances)
    .filter(([email, balance]) => balance > 0.01 && email !== userEmail)
    .map(([email, balance]) => ({ email, amount: balance }))
    .sort((a, b) => b.amount - a.amount);

  const owed = Object.entries(aggregatedBalances)
    .filter(([email, balance]) => balance < -0.01 && email !== userEmail)
    .map(([email, balance]) => ({ email, amount: Math.abs(balance) }))
    .sort((a, b) => b.amount - a.amount);

  const totalOwed = owed.reduce((sum, item) => sum + item.amount, 0);
  const totalOwes = owes.reduce((sum, item) => sum + item.amount, 0);

  if (loading) {
    return (
        <Card sx={{ mb: 4, background: 'linear-gradient(135deg, #ffffff 0%, #f8f9fa 100%)' }} >
        <CardContent>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <Typography variant="h6">Payments Summary</Typography>
            <IconButton onClick={toggleExpanded} aria-label={expanded ? 'Collapse' : 'Expand'} aria-expanded={expanded} color="primary">
              <ExpandMoreIcon sx={{ color: 'inherit', transform: expanded ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 200ms' }} fontSize="medium" />
            </IconButton>
          </Box>
          <Typography>Loading...</Typography>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card  sx={{ mb: 4, background: 'linear-gradient(135deg, #ffffff 0%, #f8f9fa 100%)' }}>
      <CardContent>
        <Box sx={{ mb: 3, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <Typography variant="h6" sx={{ display: 'flex', alignItems: 'center', fontWeight: 600 }}>
            <MoneyIcon sx={{ mr: 2, color: 'primary.main' }} />
            Overall Payments Summary
          </Typography>
          <IconButton onClick={toggleExpanded} aria-label={expanded ? 'Collapse' : 'Expand'} aria-expanded={expanded} color="primary">
            <ExpandMoreIcon sx={{ color: 'inherit', transform: expanded ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 200ms' }} fontSize="medium" />
          </IconButton>
        </Box>

        <Collapse in={expanded} timeout="auto" unmountOnExit>
          <Box sx={{ display: 'flex', flexDirection: { xs: 'column', md: 'row' }, gap: 3 }}>
          {/* You Owe Section */}
          <Box sx={{ flex: 1 }}>
            <Typography variant="h6" sx={{ mb: 2, color: 'error.main', display: 'flex', alignItems: 'center' }}>
              <OwesIcon sx={{ mr: 1 }} />
              You Owe (₹{totalOwes.toFixed(2)})
            </Typography>
            {owes.length === 0 ? (
              <Typography variant="body2" color="text.secondary">
                You don't owe anyone money across all your trips.
              </Typography>
            ) : (
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                {owes.map(({ email, amount }) => (
                  <Box key={email} sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <Box sx={{ display: 'flex', alignItems: 'center' }}>
                      <Avatar sx={{ width: 32, height: 32, mr: 2, bgcolor: 'error.light' }}>
                        {getUserName(email).charAt(0).toUpperCase()}
                      </Avatar>
                      <Typography variant="body1">{getUserName(email)}</Typography>
                    </Box>
                    <Typography variant="body1" sx={{ color: 'error.main', fontWeight: 'bold' }}>
                      ₹{amount.toFixed(2)}
                    </Typography>
                  </Box>
                ))}
              </Box>
            )}
          </Box>

          <Divider orientation="vertical" flexItem sx={{ display: { xs: 'none', md: 'block' } }} />

          {/* You Are Owed Section */}
          <Box sx={{ flex: 1 }}>
            <Typography variant="h6" sx={{ mb: 2, color: 'success.main', display: 'flex', alignItems: 'center' }}>
              <OwedIcon sx={{ mr: 1 }} />
              You Are Owed (₹{totalOwed.toFixed(2)})
            </Typography>
            {owed.length === 0 ? (
              <Typography variant="body2" color="text.secondary">
                No one owes you money across all your trips.
              </Typography>
            ) : (
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                {owed.map(({ email, amount }) => (
                  <Box key={email} sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <Box sx={{ display: 'flex', alignItems: 'center' }}>
                      <Avatar sx={{ width: 32, height: 32, mr: 2, bgcolor: 'success.light' }}>
                        {getUserName(email).charAt(0).toUpperCase()}
                      </Avatar>
                      <Typography variant="body1">{getUserName(email)}</Typography>
                    </Box>
                    <Typography variant="body1" sx={{ color: 'success.main', fontWeight: 'bold' }}>
                      ₹{amount.toFixed(2)}
                    </Typography>
                  </Box>
                ))}
              </Box>
            )}
          </Box>
        </Box>

          {/* Net Balance */}
          <Divider sx={{ my: 2 }} />
          <Box sx={{ textAlign: 'center' }}>
            <Typography variant="h6" sx={{ color: totalOwed - totalOwes >= 0 ? 'success.main' : 'error.main' }}>
              Net Balance: {totalOwed - totalOwes >= 0 ? '+' : ''}₹{(totalOwed - totalOwes).toFixed(2)}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {totalOwed - totalOwes >= 0 ? 'You are owed more than you owe' : 'You owe more than you are owed'}
            </Typography>
          </Box>
        </Collapse>

        
      </CardContent>
    </Card>
  );
};

export default PaymentsSummary;