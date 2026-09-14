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
  const [tripsState, setTripsState] = useState<Trip[]>([]);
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
        setTripsState(trips);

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

  const computeSimplifiedSettlements = (balances: Record<string, number>, trips: Trip[]) => {
    const wholeRupeeBalances = Object.fromEntries(
      Object.entries(balances).map(([email, balance]) => [email, Math.round(balance)])
    );
    // Build adjacency map: users who have shared at least one trip
    const adjacency: Record<string, Set<string>> = {};
    trips.forEach(t => {
      t.users.forEach((u: string) => {
        if (!adjacency[u]) adjacency[u] = new Set<string>();
        t.users.forEach((v: string) => {
          if (u !== v) adjacency[u].add(v);
        });
      });
    });

    const creditors = Object.entries(wholeRupeeBalances)
      .filter(([, b]) => b >= 1)
      .map(([email, b]) => ({ email, amount: b }))
      .sort((a, b) => b.amount - a.amount);

    const debtors = Object.entries(wholeRupeeBalances)
      .filter(([, b]) => b <= -1)
      .map(([email, b]) => ({ email, amount: Math.abs(b) }))
      .sort((a, b) => b.amount - a.amount);

    const suggestions: Array<{ from: string; to: string; amount: number }> = [];
    // Greedy matching but only between users who share a trip
    let progress = true;
    let loopGuard = 0;
    while (progress && loopGuard < 1000) {
      progress = false;
      loopGuard++;
      for (const debtor of debtors) {
        if (debtor.amount < 1) continue;
        // find a creditor that shares a trip with this debtor
        let foundIdx = -1;
        for (let k = 0; k < creditors.length; k++) {
          const cred = creditors[k];
          if (cred.amount >= 1 && adjacency[debtor.email] && adjacency[debtor.email].has(cred.email)) {
            foundIdx = k;
            break;
          }
        }
        if (foundIdx === -1) continue;
        const creditor = creditors[foundIdx];
        const amt = Math.min(debtor.amount, creditor.amount);
        if (amt >= 1) {
          suggestions.push({ from: debtor.email, to: creditor.email, amount: Math.round(amt) });
          debtor.amount -= amt;
          creditor.amount -= amt;
          progress = true;
        }
      }
    }
    return suggestions;
  };

  const simplifiedSettlements = computeSimplifiedSettlements(aggregatedBalances, tripsState);

  // Build maps for simplified amounts involving the current user
  const simplifiedPayMap: Record<string, number> = {}; // userEmail -> amount current user should pay them
  const simplifiedReceiveMap: Record<string, number> = {}; // userEmail -> amount they should pay current user
  simplifiedSettlements.forEach(s => {
    if (s.from === userEmail) {
      simplifiedPayMap[s.to] = (simplifiedPayMap[s.to] || 0) + s.amount;
    }
    if (s.to === userEmail) {
      simplifiedReceiveMap[s.from] = (simplifiedReceiveMap[s.from] || 0) + s.amount;
    }
  });

  // Build lists from maps for easy rendering
  const simplifiedPayList = Object.entries(simplifiedPayMap)
    .map(([email, amount]) => ({ email, amount: Math.round(amount) }))
    .filter(({ amount }) => amount >= 1);
  const simplifiedReceiveList = Object.entries(simplifiedReceiveMap)
    .map(([email, amount]) => ({ email, amount: Math.round(amount) }))
    .filter(({ amount }) => amount >= 1);

  // If no simplified settlements exist, compute proportional per-creditor share
  const userBalance = aggregatedBalances[userEmail] || 0;
  let proportionalOweList: Array<{ email: string; amount: number }> = [];
  if (simplifiedPayList.length === 0 && userBalance < -0.01) {
    const creditors = owes; // others with positive balances
    const totalCreditors = creditors.reduce((s, it) => s + it.amount, 0);
    if (totalCreditors > 0.01) {
      proportionalOweList = creditors.map(c => ({
        email: c.email,
        amount: Math.round((c.amount / totalCreditors) * Math.abs(userBalance))
      })).filter(item => item.amount >= 1);
    }
  }

  const displayOweList = simplifiedPayList.length > 0 ? simplifiedPayList : proportionalOweList;
  const displayOwedList = simplifiedReceiveList.length > 0 ? simplifiedReceiveList : owed;

  const displayTotalOwes = displayOweList.reduce((s, it) => s + it.amount, 0);
  const displayTotalOwed = displayOwedList.reduce((s, it) => s + it.amount, 0);

  if (loading) {
    return (
        <Card sx={{ mb: 4, bgcolor: 'background.paper' }} >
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
    <Card  sx={{ mb: 4, bgcolor: 'background.paper' }}>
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
              You Owe (₹{Math.round(displayTotalOwes)})
            </Typography>
            {displayOweList.length === 0 ? (
              <Typography variant="body2" color="text.secondary">
                You don't owe anyone money across all your trips.
              </Typography>
            ) : (
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                {displayOweList.map(({ email, amount }) => (
                  <Box key={email} sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <Box sx={{ display: 'flex', alignItems: 'center' }}>
                      <Avatar sx={{ width: 32, height: 32, mr: 2, bgcolor: 'error.main', color: 'error.contrastText' }}>
                        {getUserName(email).charAt(0).toUpperCase()}
                      </Avatar>
                      <Box>
                        <Typography variant="body1">{getUserName(email)}</Typography>
                        <Typography variant="caption" color="text.secondary">
                          {simplifiedPayList.length > 0 ? 'Simplified settlement' : 'From aggregated balances'}
                        </Typography>
                      </Box>
                    </Box>
                    <Typography variant="body1" sx={{ color: 'error.main', fontWeight: 'bold' }}>
                      ₹{Math.round(amount)}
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
              You Are Owed (₹{Math.round(displayTotalOwed)})
            </Typography>
            {displayOwedList.length === 0 ? (
              <Typography variant="body2" color="text.secondary">
                No one owes you money across all your trips.
              </Typography>
            ) : (
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                {displayOwedList.map(({ email, amount }) => (
                  <Box key={email} sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <Box sx={{ display: 'flex', alignItems: 'center' }}>
                      <Avatar sx={{ width: 32, height: 32, mr: 2, bgcolor: 'success.main', color: 'success.contrastText' }}>
                        {getUserName(email).charAt(0).toUpperCase()}
                      </Avatar>
                      <Box>
                        <Typography variant="body1">{getUserName(email)}</Typography>
                        <Typography variant="caption" color="text.secondary">
                          {simplifiedReceiveList.length > 0 ? 'Simplified settlement' : 'From aggregated balances'}
                        </Typography>
                      </Box>
                    </Box>
                    <Typography variant="body1" sx={{ color: 'success.main', fontWeight: 'bold' }}>
                      ₹{Math.round(amount)}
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
              Net Balance: {totalOwed - totalOwes >= 0 ? '+' : ''}₹{Math.round(totalOwed - totalOwes)}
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
