// src/pages/Home.tsx
import React, { useEffect, useState } from 'react';
import { Container, Typography, Card, CardContent, Box, Chip, Button, Stack, Avatar, CircularProgress, Alert } from '@mui/material';
import { Photo as PhotoIcon, Receipt as ReceiptIcon, AttachMoney as MoneyIcon, Add as AddIcon, FlightTakeoff as TripIcon, PhoneIphone as PhoneIcon } from '@mui/icons-material';
import { alpha } from '@mui/material/styles';
import { collection, query, where, onSnapshot, doc, getDoc } from 'firebase/firestore';
import { db, auth } from '../firebase/config';
import { useNavigate } from 'react-router-dom';
import { onAuthStateChanged, type User } from 'firebase/auth';
import Header from '../components/Header';
import TripPaymentsSummary from '../components/TripPaymentsSummary';
import PageBottomAd from '../components/PageBottomAd';
import { AD_SLOTS } from '../config/ads';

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
  const [user, setUser] = useState<User | null>(null);
  const [phoneLinked, setPhoneLinked] = useState(true);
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

  useEffect(() => {
    if (!user) return;

    const loadProfileStatus = async () => {
      const userDoc = await getDoc(doc(db, 'users', user.uid));
      setPhoneLinked(Boolean(userDoc.exists() && userDoc.data().phoneLinked));
    };

    loadProfileStatus();
  }, [user]);

  if (!user) {
    return (
      <Box sx={{ minHeight: '100vh', display: 'grid', placeItems: 'center' }}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box sx={{ minHeight: '100%', bgcolor: 'background.default' }}>
      <Header />
      <Container maxWidth="xl" sx={{ py: { xs: 2.5, md: 5 }, px: { xs: 1.5, sm: 3 } }}>
        {!phoneLinked && (
          <Alert
            severity="warning"
            icon={<PhoneIcon />}
            action={
              <Button color="inherit" size="small" onClick={() => navigate('/profile')}>
                Link Now
              </Button>
            }
            sx={{ mb: { xs: 2, md: 3 } }}
          >
            Link and verify your mobile number so other trip members can add you by phone number.
          </Alert>
        )}

        <Box
          sx={{
            mb: { xs: 2.5, md: 4 },
            display: 'flex',
            flexDirection: { xs: 'column', md: 'row' },
            alignItems: { xs: 'flex-start', md: 'center' },
            justifyContent: 'space-between',
            gap: 2,
          }}
        >
          <Box>
            <Typography variant="overline" color="primary" sx={{ fontWeight: 800 }}>
              Dashboard
            </Typography>
            <Typography variant="h4" component="h1" sx={{ fontSize: { xs: '1.8rem', sm: '2.125rem' } }}>
              Your Trips {trips.length > 0 ? `(${trips.length})` : ''}
            </Typography>
            <Typography color="text.secondary" sx={{ mt: 0.5 }}>
              Plan together, track money clearly, and keep every trip memory in one place.
            </Typography>
          </Box>
          <Button variant="contained" size="large" startIcon={<AddIcon />} onClick={() => navigate('/create-trip')} sx={{ width: { xs: '100%', sm: 'auto' } }}>
            Create Trip
          </Button>
        </Box>

        {trips.length > 0 ? (
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(2, minmax(0, 1fr))', xl: 'repeat(3, minmax(0, 1fr))' }, gap: { xs: 2, md: 3 } }}>
            {trips.map((trip) => (
              <Card
                key={trip.id}
                onClick={() => navigate(`/trip/${trip.id}`)}
                sx={{
                  cursor: 'pointer',
                  height: '100%',
                  transition: 'transform 160ms ease, box-shadow 160ms ease, border-color 160ms ease',
                  '&:hover': {
                    transform: 'translateY(-3px)',
                    borderColor: 'primary.light',
                    boxShadow: (theme) => `0 24px 60px ${alpha(theme.palette.primary.main, theme.palette.mode === 'dark' ? 0.22 : 0.14)}`,
                  },
                }}
              >
                <CardContent sx={{ p: { xs: 2.25, md: 3 } }}>
                  <Stack direction="row" spacing={2} alignItems="flex-start" sx={{ mb: 2 }}>
                    <Avatar sx={{ bgcolor: 'primary.main', width: 48, height: 48 }}>
                      <TripIcon />
                    </Avatar>
                    <Box sx={{ minWidth: 0, flex: 1 }}>
                      <Typography variant="h6" sx={{ wordBreak: 'break-word' }}>
                        {trip.name}
                      </Typography>
                      <Typography variant="body2" color="text.secondary">
                        {trip.users.length} trip members
                      </Typography>
                    </Box>
                  </Stack>

                  <Stack direction="row" flexWrap="wrap" gap={1} sx={{ mb: 2 }}>
                    <Chip icon={<PhotoIcon />} label={`${trip.photoCount || 0} media`} size="small" variant="outlined" />
                    <Chip icon={<ReceiptIcon />} label={`${trip.expenseCount || 0} expenses`} size="small" variant="outlined" />
                    <Chip icon={<MoneyIcon />} label={`Rs ${trip.totalAmount || 0}`} size="small" color="primary" />
                  </Stack>

                  <Box sx={{ pt: 2, borderTop: 1, borderColor: 'divider' }}>
                    <TripPaymentsSummary tripId={trip.id} userEmail={user.email || ''} />
                  </Box>
                </CardContent>
              </Card>
            ))}
          </Box>
        ) : (
          <Card>
            <CardContent sx={{ p: { xs: 3, md: 5 }, textAlign: 'center' }}>
              <Avatar sx={{ mx: 'auto', mb: 2, bgcolor: 'primary.main', width: 64, height: 64 }}>
                <TripIcon fontSize="large" />
              </Avatar>
              <Typography variant="h5">No trips yet</Typography>
              <Typography color="text.secondary" sx={{ mt: 1, mb: 3 }}>
                Create a trip or join one from an invite link to start planning with your group.
              </Typography>
              <Button variant="contained" startIcon={<AddIcon />} onClick={() => navigate('/create-trip')}>
                Create Your First Trip
              </Button>
            </CardContent>
          </Card>
        )}
        <PageBottomAd adSlot={AD_SLOTS.homeBottom} />
      </Container>
    </Box>
  );
};

export default Home;
