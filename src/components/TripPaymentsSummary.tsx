import React, { useEffect, useState } from 'react';
import { Box, Typography } from '@mui/material';
import { collection, getDocs } from 'firebase/firestore';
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
}

interface Payment {
  id: string;
  fromUser: string;
  toUser: string;
  amount: number;
  timestamp: Timestamp;
}

interface Trip {
  id: string;
  users: string[];
}

interface Props {
  tripId: string;
  userEmail: string;
}

const TripPaymentsSummary: React.FC<Props> = ({ tripId, userEmail }) => {
  const [balance, setBalance] = useState<number | null>(null);

  useEffect(() => {
    const fetchTripData = async () => {
      try {
        const expensesSnapshot = await getDocs(collection(db, 'trips', tripId, 'expenses'));
        const expenses: Expense[] = [];
        expensesSnapshot.forEach(doc => expenses.push({ id: doc.id, ...doc.data() } as Expense));

        const paymentsSnapshot = await getDocs(collection(db, 'trips', tripId, 'payments'));
        const payments: Payment[] = [];
        paymentsSnapshot.forEach(doc => payments.push({ id: doc.id, ...doc.data() } as Payment));

        // Need trip users to pass to calculateBalances
        // Fetch trip doc for users
        //const tripDoc = await getDocs(collection(db, 'trips'));
        // As a lightweight approach, try to compute balances by using calculateBalances with users inferred from expenses/payments
        const usersSet = new Set<string>();
        expenses.forEach(e => { usersSet.add(e.paidBy); (e.splitWith || []).forEach(s => usersSet.add(s)); });
        payments.forEach(p => { usersSet.add(p.fromUser); usersSet.add(p.toUser); });
        const trip = { id: tripId, users: Array.from(usersSet) } as Trip;

        const balances = calculateBalances(expenses, payments, trip);
        setBalance(balances[userEmail] || 0);
      } catch (err) {
        console.error('Error fetching trip payments summary', err);
        setBalance(0);
      }
    };

    fetchTripData();
  }, [tripId, userEmail]);

  if (balance === null) return null;

  if (balance > 0.01) {
    return (
      <Box>
        <Typography variant="body2" sx={{ color: 'success.main', fontWeight: 600 }}>
          You Are Owed ₹{Math.round(balance)}
        </Typography>
      </Box>
    );
  }

  if (balance < -0.01) {
    return (
      <Box>
        <Typography variant="body2" sx={{ color: 'error.main', fontWeight: 600 }}>
          You Owe ₹{Math.round(Math.abs(balance))}
        </Typography>
      </Box>
    );
  }

  return (
    <Box>
      <Typography variant="body2" color="text.secondary">Settled</Typography>
    </Box>
  );
};

export default TripPaymentsSummary;
