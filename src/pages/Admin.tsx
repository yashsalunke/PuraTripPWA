import React, { useEffect, useMemo, useState } from 'react';
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Container,
  Divider,
  Stack,
  Typography,
} from '@mui/material';
import {
  AdminPanelSettings as AdminIcon,
  ArrowBack as ArrowBackIcon,
  ExpandMore as ExpandMoreIcon,
  Groups as GroupsIcon,
  PermMedia as MediaIcon,
  ReceiptLong as ExpenseIcon,
  Chat as ChatIcon,
  Payment as PaymentIcon,
  Visibility as VisibilityIcon,
} from '@mui/icons-material';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { collection, getDocs } from 'firebase/firestore';
import { useNavigate } from 'react-router-dom';
import Header from '../components/Header';
import { auth, db } from '../firebase/config';
import { isAdminEmail } from '../utils/admin';

type FirestoreRecord = Record<string, unknown>;

interface AdminTripData {
  id: string;
  trip: FirestoreRecord;
  expenses: FirestoreRecord[];
  payments: FirestoreRecord[];
  photos: FirestoreRecord[];
  messages: FirestoreRecord[];
}

const serializeFirestoreValue = (value: unknown): unknown => {
  if (!value) return value;

  if (typeof value === 'object' && 'toDate' in value && typeof value.toDate === 'function') {
    return value.toDate().toISOString();
  }

  if (Array.isArray(value)) {
    return value.map(serializeFirestoreValue);
  }

  if (typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, nestedValue]) => [key, serializeFirestoreValue(nestedValue)])
    );
  }

  return value;
};

const JsonBlock: React.FC<{ data: unknown }> = ({ data }) => (
  <Box
    component="pre"
    sx={{
      bgcolor: 'background.default',
      border: 1,
      borderColor: 'divider',
      borderRadius: 1,
      fontSize: '0.78rem',
      lineHeight: 1.6,
      m: 0,
      maxHeight: 360,
      overflow: 'auto',
      p: 2,
      whiteSpace: 'pre-wrap',
      wordBreak: 'break-word',
    }}
  >
    {JSON.stringify(serializeFirestoreValue(data), null, 2)}
  </Box>
);

const Admin: React.FC = () => {
  const navigate = useNavigate();
  const [user, setUser] = useState<User | null>(null);
  const [checkingAccess, setCheckingAccess] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loadingData, setLoadingData] = useState(false);
  const [trips, setTrips] = useState<AdminTripData[]>([]);
  const [users, setUsers] = useState<FirestoreRecord[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);

      if (!currentUser) {
        setIsAdmin(false);
        setCheckingAccess(false);
        navigate('/login', { replace: true });
        return;
      }

      try {
        setIsAdmin(await isAdminEmail(currentUser.email));
      } catch (err) {
        setError((err as Error).message || 'Could not verify admin access.');
        setIsAdmin(false);
      } finally {
        setCheckingAccess(false);
      }
    });

    return unsubscribe;
  }, [navigate]);

  useEffect(() => {
    if (!isAdmin) return;

    const loadAdminData = async () => {
      try {
        setLoadingData(true);
        setError('');

        const [tripsSnapshot, usersSnapshot] = await Promise.all([
          getDocs(collection(db, 'trips')),
          getDocs(collection(db, 'users')),
        ]);

        const userRows = usersSnapshot.docs.map((userDoc) => ({
          id: userDoc.id,
          ...userDoc.data(),
        }));

        const tripRows = await Promise.all(
          tripsSnapshot.docs.map(async (tripDoc) => {
            const [expensesSnapshot, paymentsSnapshot, photosSnapshot, messagesSnapshot] = await Promise.all([
              getDocs(collection(db, 'trips', tripDoc.id, 'expenses')),
              getDocs(collection(db, 'trips', tripDoc.id, 'payments')),
              getDocs(collection(db, 'trips', tripDoc.id, 'photos')),
              getDocs(collection(db, 'trips', tripDoc.id, 'messages')),
            ]);

            return {
              id: tripDoc.id,
              trip: { id: tripDoc.id, ...tripDoc.data() },
              expenses: expensesSnapshot.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() })),
              payments: paymentsSnapshot.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() })),
              photos: photosSnapshot.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() })),
              messages: messagesSnapshot.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() })),
            };
          })
        );

        setUsers(userRows);
        setTrips(tripRows);
      } catch (err) {
        setError((err as Error).message || 'Could not load admin data.');
      } finally {
        setLoadingData(false);
      }
    };

    loadAdminData();
  }, [isAdmin]);

  const totals = useMemo(() => {
    return trips.reduce(
      (acc, trip) => ({
        expenses: acc.expenses + trip.expenses.length,
        payments: acc.payments + trip.payments.length,
        photos: acc.photos + trip.photos.length,
        messages: acc.messages + trip.messages.length,
      }),
      { expenses: 0, payments: 0, photos: 0, messages: 0 }
    );
  }, [trips]);

  if (checkingAccess) {
    return (
      <Box sx={{ minHeight: '100vh', display: 'grid', placeItems: 'center' }}>
        <CircularProgress />
      </Box>
    );
  }

  if (!isAdmin) {
    return (
      <Box sx={{ minHeight: '100vh', bgcolor: 'background.default' }}>
        <Header />
        <Container maxWidth="sm" sx={{ py: { xs: 3, md: 5 } }}>
          <Alert severity="error">
            You do not have permission to access the admin page.
          </Alert>
          <Button startIcon={<ArrowBackIcon />} onClick={() => navigate('/')} sx={{ mt: 2 }}>
            Back to trips
          </Button>
        </Container>
      </Box>
    );
  }

  return (
    <Box sx={{ minHeight: '100vh', bgcolor: 'background.default' }}>
      <Header />
      <Container maxWidth="xl" sx={{ py: { xs: 3, md: 5 }, px: { xs: 1.5, sm: 3 } }}>
        <Button startIcon={<ArrowBackIcon />} color="inherit" onClick={() => navigate('/')} sx={{ mb: 2 }}>
          Back to trips
        </Button>

        <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems={{ xs: 'flex-start', md: 'center' }} justifyContent="space-between" sx={{ mb: 3 }}>
          <Box>
            <Typography variant="overline" color="primary" sx={{ fontWeight: 800 }}>
              Admin
            </Typography>
            <Typography variant="h4" component="h1" sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <AdminIcon color="primary" />
              Admin Dashboard
            </Typography>
            <Typography color="text.secondary">
              Signed in as {user?.email}. Viewing all trip and user data available to admins.
            </Typography>
          </Box>
          <Button variant="outlined" onClick={() => window.location.reload()}>
            Refresh
          </Button>
        </Stack>

        {error && <Alert severity="error" sx={{ mb: 3 }}>{error}</Alert>}

        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(5, 1fr)' }, gap: 2, mb: 3 }}>
          <Card>
            <CardContent>
              <Typography variant="body2" color="text.secondary">Trips</Typography>
              <Typography variant="h4">{trips.length}</Typography>
            </CardContent>
          </Card>
          <Card>
            <CardContent>
              <Typography variant="body2" color="text.secondary">Users</Typography>
              <Typography variant="h4">{users.length}</Typography>
            </CardContent>
          </Card>
          <Card>
            <CardContent>
              <Typography variant="body2" color="text.secondary">Expenses</Typography>
              <Typography variant="h4">{totals.expenses}</Typography>
            </CardContent>
          </Card>
          <Card>
            <CardContent>
              <Typography variant="body2" color="text.secondary">Payments</Typography>
              <Typography variant="h4">{totals.payments}</Typography>
            </CardContent>
          </Card>
          <Card>
            <CardContent>
              <Typography variant="body2" color="text.secondary">Media</Typography>
              <Typography variant="h4">{totals.photos}</Typography>
            </CardContent>
          </Card>
        </Box>

        {loadingData ? (
          <Box sx={{ display: 'grid', placeItems: 'center', py: 8 }}>
            <CircularProgress />
          </Box>
        ) : (
          <Stack spacing={3}>
            <Card>
              <CardContent sx={{ p: { xs: 2.5, md: 3 } }}>
                <Typography variant="h5" component="h2" sx={{ mb: 2 }}>
                  Users Collection
                </Typography>
                <JsonBlock data={users} />
              </CardContent>
            </Card>

            <Box>
              <Typography variant="h5" component="h2" sx={{ mb: 2 }}>
                Trips Collection
              </Typography>
              <Stack spacing={2}>
                {trips.map((tripData) => (
                  <Accordion key={tripData.id} disableGutters>
                    <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                      <Stack direction={{ xs: 'column', md: 'row' }} spacing={1} alignItems={{ xs: 'flex-start', md: 'center' }} sx={{ width: '100%' }}>
                        <Typography variant="h6" sx={{ minWidth: 0, flex: 1, wordBreak: 'break-word' }}>
                          {String(tripData.trip.name || tripData.id)}
                        </Typography>
                        <Stack direction="row" flexWrap="wrap" gap={0.75}>
                          <Chip icon={<GroupsIcon />} label={`${(tripData.trip.users as string[] | undefined)?.length || 0} members`} size="small" />
                          <Chip icon={<ExpenseIcon />} label={`${tripData.expenses.length} expenses`} size="small" />
                          <Chip icon={<PaymentIcon />} label={`${tripData.payments.length} payments`} size="small" />
                          <Chip icon={<MediaIcon />} label={`${tripData.photos.length} media`} size="small" />
                          <Chip icon={<ChatIcon />} label={`${tripData.messages.length} messages`} size="small" />
                        </Stack>
                      </Stack>
                    </AccordionSummary>
                    <AccordionDetails>
                      <Stack spacing={2}>
                        <Box>
                          <Button
                            variant="contained"
                            startIcon={<VisibilityIcon />}
                            onClick={() => navigate(`/trip/${tripData.id}`)}
                          >
                            View Trip Details
                          </Button>
                        </Box>
                        <Box>
                          <Typography variant="h6" gutterBottom>Trip Document</Typography>
                          <JsonBlock data={tripData.trip} />
                        </Box>
                        <Divider />
                        <Box>
                          <Typography variant="h6" gutterBottom>Expenses</Typography>
                          <JsonBlock data={tripData.expenses} />
                        </Box>
                        <Box>
                          <Typography variant="h6" gutterBottom>Payments</Typography>
                          <JsonBlock data={tripData.payments} />
                        </Box>
                        <Box>
                          <Typography variant="h6" gutterBottom>Media</Typography>
                          <JsonBlock data={tripData.photos} />
                        </Box>
                        <Box>
                          <Typography variant="h6" gutterBottom>Messages</Typography>
                          <JsonBlock data={tripData.messages} />
                        </Box>
                      </Stack>
                    </AccordionDetails>
                  </Accordion>
                ))}
              </Stack>
            </Box>
          </Stack>
        )}
      </Container>
    </Box>
  );
};

export default Admin;
