import React from 'react';
import { Avatar, Box, Card, CardContent, Chip, Stack, Typography } from '@mui/material';
import {
  AutoAwesome as RecapIcon,
  AttachMoney as MoneyIcon,
  PhotoLibrary as MediaIcon,
  People as PeopleIcon,
  Description as DocumentIcon,
} from '@mui/icons-material';

interface TripRecapTabProps {
  trip: { name: string; users: string[]; totalAmount?: number };
  expenses: Array<{ amount: number; category?: string; paidBy: string }>;
  payments: Array<{ amount: number }>;
  photos: Array<{ id: string }>;
  documents: Array<{ id: string }>;
  getUserName: (email: string) => string;
}

const currency = (amount: number) => `Rs ${Math.round(amount)}`;

const TripRecapTab: React.FC<TripRecapTabProps> = ({ trip, expenses, payments, photos, documents, getUserName }) => {
  const totalExpense = expenses.reduce((sum, expense) => sum + Number(expense.amount || 0), 0);
  const topCategory = Object.entries(
    expenses.reduce<Record<string, number>>((acc, expense) => {
      const category = expense.category || 'Other';
      acc[category] = (acc[category] || 0) + Number(expense.amount || 0);
      return acc;
    }, {})
  ).sort((a, b) => b[1] - a[1])[0];
  const topContributor = Object.entries(
    expenses.reduce<Record<string, number>>((acc, expense) => {
      acc[expense.paidBy] = (acc[expense.paidBy] || 0) + Number(expense.amount || 0);
      return acc;
    }, {})
  ).sort((a, b) => b[1] - a[1])[0];

  const stats = [
    { label: 'Members', value: trip.users.length, icon: <PeopleIcon /> },
    { label: 'Spent', value: currency(totalExpense || trip.totalAmount || 0), icon: <MoneyIcon /> },
    { label: 'Media', value: photos.length, icon: <MediaIcon /> },
    { label: 'Docs', value: documents.length, icon: <DocumentIcon /> },
  ];

  return (
    <Box>
      <Box sx={{ mb: { xs: 2, md: 3 } }}>
        <Typography variant="overline" color="primary" sx={{ fontWeight: 800 }}>
          Memories
        </Typography>
        <Typography variant="h5" sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <RecapIcon color="primary" />
          Trip Recap
        </Typography>
      </Box>

      <Stack spacing={2.25}>
        <Card>
          <CardContent sx={{ p: { xs: 2.25, md: 3 } }}>
            <Typography variant="h5" sx={{ wordBreak: 'break-word' }}>{trip.name}</Typography>
            <Stack direction="row" flexWrap="wrap" gap={1} sx={{ mt: 2 }}>
              {stats.map((stat) => (
                <Chip key={stat.label} icon={stat.icon} label={`${stat.label}: ${stat.value}`} variant="outlined" />
              ))}
            </Stack>
          </CardContent>
        </Card>

        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(2, minmax(0, 1fr))' }, gap: 2 }}>
          <Card>
            <CardContent>
              <Stack direction="row" spacing={1.5} alignItems="center">
                <Avatar sx={{ bgcolor: 'primary.main' }}><MoneyIcon /></Avatar>
                <Box>
                  <Typography variant="h6">Top Spending Category</Typography>
                  <Typography color="text.secondary">
                    {topCategory ? `${topCategory[0]} - ${currency(topCategory[1])}` : 'No expenses yet'}
                  </Typography>
                </Box>
              </Stack>
            </CardContent>
          </Card>
          <Card>
            <CardContent>
              <Stack direction="row" spacing={1.5} alignItems="center">
                <Avatar sx={{ bgcolor: 'secondary.main' }}><PeopleIcon /></Avatar>
                <Box>
                  <Typography variant="h6">Top Contributor</Typography>
                  <Typography color="text.secondary">
                    {topContributor ? `${getUserName(topContributor[0])} - ${currency(topContributor[1])}` : 'No contributors yet'}
                  </Typography>
                </Box>
              </Stack>
            </CardContent>
          </Card>
        </Box>

        <Card>
          <CardContent>
            <Typography variant="h6">Trip Snapshot</Typography>
            <Typography color="text.secondary" sx={{ mt: 1 }}>
              {trip.users.map(getUserName).join(', ') || 'No members'} shared {photos.length} media items,
              {` ${documents.length} documents, ${expenses.length} expenses, and ${payments.length} payments.`}
            </Typography>
          </CardContent>
        </Card>
      </Stack>
    </Box>
  );
};

export default TripRecapTab;
