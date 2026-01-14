// src/pages/Home.tsx
import React, { useEffect, useState } from 'react';
import { Container, Typography, Card, CardContent, Fab, Box, Chip } from '@mui/material';
import { Add as AddIcon, People as PeopleIcon, Photo as PhotoIcon, Receipt as ReceiptIcon, AttachMoney as MoneyIcon } from '@mui/icons-material';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { db, auth } from '../firebase/config';
import { useNavigate } from 'react-router-dom';
import { onAuthStateChanged } from 'firebase/auth';
import Header from '../components/Header';

interface Trip {
  id: string;
  name: string;
  users: string[];
  createdBy: string;
  photoCount: number;
  expenseCount: number;
  totalAmount: number;
  isActive: boolean;
}

const Home: React.FC = () => {
  const [trips, setTrips] = useState<Trip[]>([]);
  const [user, setUser] = useState<any>(null);
  const navigate = useNavigate();

  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(auth, (currentUser) => {
      if (currentUser) {
        setUser(currentUser);
      } else {
        navigate('/login');
      }
    });

    return () => unsubscribeAuth();
  }, [navigate]);

  useEffect(() => {
    if (!user) return;

    const q = query(
      collection(db, 'trips'),
      where('users', 'array-contains', user.email),
      where('isActive', '==', true)
    );

    const unsubscribe = onSnapshot(q, (querySnapshot) => {
      const tripsData: Trip[] = [];
      querySnapshot.forEach((doc) => {
        tripsData.push({ id: doc.id, ...doc.data() } as Trip);
      });
      setTrips(tripsData);
    });

    return () => unsubscribe();
  }, [user]);

  const handleCreateTrip = () => {
    navigate('/create-trip');
  };

  if (!user) return <div>Loading...</div>;

  return (
    <Box sx={{ flexGrow: 1, backgroundColor: '#f5f5f5', minHeight: '100vh' }}>
      <Header />
      <Container maxWidth="xl" sx={{ py: 4 }}>
        <Typography variant="h4" component="h1" gutterBottom sx={{ fontWeight: 'bold', color: '#333' }}>
          Your Trips
        </Typography>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 3 }}>
          {trips.map((trip) => (
            <Box key={trip.id} sx={{ flex: '1 1 300px', maxWidth: '400px' }}>
              <Card
                sx={{
                  cursor: 'pointer',
                  transition: 'transform 0.2s, box-shadow 0.2s',
                  '&:hover': {
                    transform: 'translateY(-4px)',
                    boxShadow: 4,
                  },
                  background: 'linear-gradient(135deg, #ffffff 0%, #f8f9fa 100%)',
                  borderRadius: 2,
                }}
                onClick={() => navigate(`/trip/${trip.id}`)}
              >
                <CardContent sx={{ p: 3 }}>
                  <Typography variant="h6" gutterBottom sx={{ fontWeight: 'bold', color: '#1976d2' }}>
                    {trip.name}
                  </Typography>
                  <Box sx={{ display: 'flex', alignItems: 'center', mb: 1 }}>
                    <PeopleIcon sx={{ mr: 1, color: '#666' }} />
                    <Typography variant="body2" color="text.secondary">
                      {trip.users.length} members
                    </Typography>
                  </Box>
                  <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                    <Chip
                      icon={<PhotoIcon />}
                      label={`${trip.photoCount} photos`}
                      size="small"
                      variant="outlined"
                    />
                    <Chip
                      icon={<ReceiptIcon />}
                      label={`${trip.expenseCount} expenses`}
                      size="small"
                      variant="outlined"
                    />
                    <Chip
                      icon={<MoneyIcon />}
                      label={`$${trip.totalAmount}`}
                      size="small"
                      variant="outlined"
                      color="primary"
                    />
                  </Box>
                </CardContent>
              </Card>
            </Box>
          ))}
        </Box>
        <Fab
          color="primary"
          aria-label="add"
          sx={{
            position: 'fixed',
            bottom: 24,
            right: 24,
            background: 'linear-gradient(45deg, #2196F3 30%, #21CBF3 90%)',
            '&:hover': {
              background: 'linear-gradient(45deg, #1976D2 30%, #1CB5E0 90%)',
            },
          }}
          onClick={handleCreateTrip}
        >
          <AddIcon />
        </Fab>
      </Container>
    </Box>
  );
};

export default Home;