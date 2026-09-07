// src/pages/Home.tsx
import React, { useEffect, useState } from 'react';
import { Container, Typography, Card, CardContent, Box, Chip, Button, Stack, Avatar, Alert, Collapse, IconButton, Tooltip, CircularProgress } from '@mui/material';
import { Photo as PhotoIcon, Receipt as ReceiptIcon, AttachMoney as MoneyIcon, Add as AddIcon, FlightTakeoff as TripIcon, PhoneIphone as PhoneIcon, Groups as GroupsIcon, Chat as ChatIcon, Folder as FolderIcon, PushPin as PinIcon, PushPinOutlined as PinOutlinedIcon, ExpandMore as ExpandMoreIcon, CheckCircle as CheckCircleIcon, CheckCircleOutline as CheckCircleOutlineIcon } from '@mui/icons-material';
import { alpha } from '@mui/material/styles';
import { collection, query, where, onSnapshot, doc, getDoc, getDocs, setDoc, serverTimestamp, updateDoc, deleteField } from 'firebase/firestore';
import { db, auth } from '../firebase/config';
import { useNavigate } from 'react-router-dom';
import { onAuthStateChanged, type User } from 'firebase/auth';
import Header from '../components/Header';
import TripPaymentsSummary from '../components/TripPaymentsSummary';
import PageBottomAd from '../components/PageBottomAd';
import { AD_SLOTS } from '../config/ads';
import { calculateBalances } from '../utils/tripUtils';

interface Trip {
  id: string;
  name: string;
  users: string[];
  createdBy: string;
  photoCount: number;
  expenseCount: number;
  totalAmount: number;
  isActive: boolean;
  createdAtMillis?: number;
  createdAt?: DateLike | null;
  createdDate?: DateLike | null;
  createddate?: DateLike | null;
  created?: DateLike | null;
  timestamp?: DateLike | null;
}

type DateLike = Date | string | number | { toMillis?: () => number; seconds?: number } | null;

interface Expense {
  id: string;
  description: string;
  amount: number;
  paidBy: string;
  splitWith?: string[];
  timestamp?: { toMillis?: () => number; seconds?: number } | null;
}

interface Payment {
  id: string;
  fromUser: string;
  toUser: string;
  amount: number;
  timestamp?: { toMillis?: () => number; seconds?: number } | null;
}

interface UserSettledTrip {
  settledAtMillis?: number;
  settledAt?: { toMillis?: () => number; seconds?: number } | null;
}

const AUTO_SETTLED_INACTIVE_MS = 30 * 24 * 60 * 60 * 1000;
const DASHBOARD_TRIPS_CACHE_PREFIX = 'puratrip:dashboardTrips:';
const Home: React.FC = () => {
  const [trips, setTrips] = useState<Trip[]>([]);
  const [user, setUser] = useState<User | null>(null);
  const [phoneLinked, setPhoneLinked] = useState(true);
  const [pinnedTripIds, setPinnedTripIds] = useState<string[]>([]);
  const [settledTripIds, setSettledTripIds] = useState<Set<string>>(new Set());
  const [userSettledTrips, setUserSettledTrips] = useState<Record<string, UserSettledTrip>>({});
  const [settlingTripIds, setSettlingTripIds] = useState<Set<string>>(new Set());
  const [settledOpen, setSettledOpen] = useState(false);
  const [tripsLoaded, setTripsLoaded] = useState(false);
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [settlementLoaded, setSettlementLoaded] = useState(false);
  const navigate = useNavigate();
  const settlementSignature = trips
    .map((trip) => `${trip.id}:${(trip.users || []).join(',')}:${trip.expenseCount || 0}:${trip.totalAmount || 0}`)
    .sort()
    .join('|');

  const getDashboardCacheKey = (email: string) => `${DASHBOARD_TRIPS_CACHE_PREFIX}${email}`;

  const readCachedTrips = (email: string) => {
    try {
      const cached = window.localStorage.getItem(getDashboardCacheKey(email));
      if (!cached) return [];
      const parsed = JSON.parse(cached) as Trip[];
      return Array.isArray(parsed) ? parsed : [];
    } catch (error) {
      console.warn('Failed to read dashboard cache', error);
      return [];
    }
  };

  const writeCachedTrips = (email: string, nextTrips: Trip[]) => {
    try {
      window.localStorage.setItem(getDashboardCacheKey(email), JSON.stringify(nextTrips));
    } catch (error) {
      console.warn('Failed to write dashboard cache', error);
    }
  };

  useEffect(() => {
    let initialized = false;
    const unsubscribeAuth = onAuthStateChanged(auth, (currentUser) => {
      initialized = true;
      setUser(currentUser);
    });

    const loadingTimeout = window.setTimeout(() => {
      if (!initialized) setUser(null);
    }, 1200);

    return () => {
      window.clearTimeout(loadingTimeout);
      unsubscribeAuth();
    };
  }, []);

  useEffect(() => {
    if (!user?.email) {
      setTrips([]);
      setTripsLoaded(false);
      setSettlementLoaded(false);
      return;
    }

    setTripsLoaded(false);
    setSettlementLoaded(false);

    const cachedTrips = readCachedTrips(user.email);
    if (cachedTrips.length > 0) {
      setTrips(cachedTrips);
    }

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
      writeCachedTrips(user.email || '', tripsData);
      setTripsLoaded(true);
    });

    return () => unsubscribe();
  }, [user]);

  useEffect(() => {
    if (!user) {
      setProfileLoaded(false);
      return;
    }

    setProfileLoaded(false);

    const loadProfileStatus = async () => {
      try {
        const userDoc = await getDoc(doc(db, 'users', user.uid));
        const userData = userDoc.exists() ? userDoc.data() : {};
        setPhoneLinked(Boolean(userData.phoneLinked));
        setPinnedTripIds(Array.isArray(userData.pinnedTripIds) ? userData.pinnedTripIds : []);
        setUserSettledTrips(userData.settledTrips && typeof userData.settledTrips === 'object' ? userData.settledTrips : {});
      } finally {
        setProfileLoaded(true);
      }
    };

    loadProfileStatus();
  }, [user]);

  useEffect(() => {
    if (!user || !tripsLoaded || !profileLoaded) {
      setSettlementLoaded(false);
      return;
    }

    if (!trips.length) {
      setSettledTripIds(new Set());
      setSettlementLoaded(true);
      return;
    }

    let cancelled = false;
    setSettlementLoaded(false);

    const loadSettlementStatus = async () => {
      const entries = await Promise.all(trips.map(async (trip) => {
        try {
          const settledTrip = userSettledTrips[trip.id];
          const settledAt = getTimestampMillis(settledTrip?.settledAt) || settledTrip?.settledAtMillis || 0;

          const [expensesSnapshot, paymentsSnapshot] = await Promise.all([
            getDocs(collection(db, 'trips', trip.id, 'expenses')),
            getDocs(collection(db, 'trips', trip.id, 'payments')),
          ]);
          const expenses = expensesSnapshot.docs.map((item) => ({ id: item.id, ...item.data() } as Expense));
          const payments = paymentsSnapshot.docs.map((item) => ({ id: item.id, ...item.data() } as Payment));
          const userEmail = user.email || '';
          const userTransactions = [...expenses, ...payments].filter((transaction) => (
            isUserInTransaction(transaction, userEmail, trip.users || [])
          ));
          const latestUserActivityAt = userTransactions.reduce((latest, transaction) => (
            Math.max(latest, getTimestampMillis(transaction.timestamp))
          ), 0);
          const hasNewUserTransaction = Boolean(settledAt && latestUserActivityAt > settledAt);
          const balances = calculateBalances(expenses, payments, { users: trip.users || [] });
          const isUserBalanced = Math.abs(balances[userEmail] || 0) <= 0.01;
          const isInactiveForUser = latestUserActivityAt > 0 && Date.now() - latestUserActivityAt >= AUTO_SETTLED_INACTIVE_MS;
          const isManualSettled = Boolean(settledAt && !hasNewUserTransaction);
          const isAutoSettled = isUserBalanced && isInactiveForUser;

          return [trip.id, isManualSettled || isAutoSettled] as const;
        } catch (error) {
          console.error('Failed to load trip settlement status', trip.id, error);
          return [trip.id, false] as const;
        }
      }));

      if (!cancelled) {
        setSettledTripIds(new Set(entries.filter(([, isSettled]) => isSettled).map(([tripId]) => tripId)));
        setSettlementLoaded(true);
      }
    };

    loadSettlementStatus();

    return () => {
      cancelled = true;
    };
  }, [settlementSignature, user, userSettledTrips, tripsLoaded, profileLoaded]);

  const getDateTime = (value?: DateLike) => {
    if (!value) return 0;
    if (typeof value === 'number') return value;
    if (typeof value === 'string') {
      const parsed = Date.parse(value);
      return Number.isNaN(parsed) ? 0 : parsed;
    }
    if (value instanceof Date) return value.getTime();
    if (value.toMillis) return value.toMillis();
    if (value.seconds) return value.seconds * 1000;
    return 0;
  };

  const getCreatedTime = (trip: Trip) => (
    getDateTime(trip.createdAtMillis)
    || getDateTime(trip.createdAt)
    || getDateTime(trip.createdDate)
    || getDateTime(trip.createddate)
    || getDateTime(trip.created)
    || getDateTime(trip.timestamp)
  );

  const sortTrips = (items: Trip[]) => [...items].sort((a, b) => {
    const aPinned = pinnedTripIds.includes(a.id) ? 1 : 0;
    const bPinned = pinnedTripIds.includes(b.id) ? 1 : 0;
    if (aPinned !== bPinned) return bPinned - aPinned;
    const createdDiff = getCreatedTime(b) - getCreatedTime(a);
    if (createdDiff !== 0) return createdDiff;
    return a.name.localeCompare(b.name);
  });

  const getTimestampMillis = getDateTime;

  const isExpense = (transaction: Expense | Payment): transaction is Expense => 'paidBy' in transaction;

  const isUserInTransaction = (transaction: Expense | Payment, userEmail: string, tripUsers: string[]) => {
    if (!userEmail) return false;
    if (isExpense(transaction)) {
      const splitUsers = transaction.splitWith && transaction.splitWith.length > 0 ? transaction.splitWith : tripUsers;
      return transaction.paidBy === userEmail || splitUsers.includes(userEmail);
    }
    return transaction.fromUser === userEmail || transaction.toUser === userEmail;
  };

  const currentTrips = sortTrips(trips.filter((trip) => !settledTripIds.has(trip.id) || pinnedTripIds.includes(trip.id)));
  const settledTrips = sortTrips(trips.filter((trip) => settledTripIds.has(trip.id) && !pinnedTripIds.includes(trip.id)));
  const dashboardReady = tripsLoaded && profileLoaded && settlementLoaded;

  const togglePinnedTrip = async (tripId: string) => {
    if (!user) return;
    const nextPinned = pinnedTripIds.includes(tripId)
      ? pinnedTripIds.filter((id) => id !== tripId)
      : [tripId, ...pinnedTripIds];
    setPinnedTripIds(nextPinned);

    try {
      await setDoc(doc(db, 'users', user.uid), { pinnedTripIds: nextPinned }, { merge: true });
    } catch (error) {
      console.error('Failed to update pinned trips', error);
      setPinnedTripIds(pinnedTripIds);
    }
  };

  const toggleTripSettled = async (trip: Trip) => {
    if (!user || settlingTripIds.has(trip.id)) return;

    const nextSettled = !settledTripIds.has(trip.id);
    const previousSettledTrips = userSettledTrips;
    const settledAtMillis = Date.now();
    setSettlingTripIds((current) => new Set(current).add(trip.id));
    setSettledTripIds((current) => {
      const next = new Set(current);
      if (nextSettled) {
        next.add(trip.id);
      } else {
        next.delete(trip.id);
      }
      return next;
    });
    setUserSettledTrips((current) => {
      const next = { ...current };
      if (nextSettled) {
        next[trip.id] = { settledAtMillis };
      } else {
        delete next[trip.id];
      }
      return next;
    });

    try {
      const userRef = doc(db, 'users', user.uid);
      if (nextSettled) {
        await setDoc(userRef, {
          settledTrips: {
            [trip.id]: {
              settledAt: serverTimestamp(),
              settledAtMillis,
            },
          },
        }, { merge: true });
      } else {
        await setDoc(userRef, { email: user.email || '' }, { merge: true });
        await updateDoc(userRef, {
          [`settledTrips.${trip.id}`]: deleteField(),
        });
      }
    } catch (error) {
      console.error('Failed to update trip settlement', error);
      setSettledTripIds((current) => {
        const next = new Set(current);
        if (nextSettled) {
          next.delete(trip.id);
        } else {
          next.add(trip.id);
        }
        return next;
      });
      setUserSettledTrips(previousSettledTrips);
    } finally {
      setSettlingTripIds((current) => {
        const next = new Set(current);
        next.delete(trip.id);
        return next;
      });
    }
  };

  const renderTripCard = (trip: Trip, userEmail: string) => {
    const isPinned = pinnedTripIds.includes(trip.id);
    const isSettled = settledTripIds.has(trip.id);
    const isSettling = settlingTripIds.has(trip.id);

    return (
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
              <Stack direction="row" spacing={1} alignItems="flex-start">
                <Typography variant="h6" sx={{ wordBreak: 'break-word', flex: 1 }}>
                  {trip.name}
                </Typography>
                <Stack direction="row" spacing={0.5}>
                  <Tooltip title={isSettled ? 'Reopen trip' : 'Mark settled'}>
                    <span>
                      <IconButton
                        size="small"
                        color={isSettled ? 'success' : 'default'}
                        disabled={isSettling}
                        onClick={(event) => {
                          event.stopPropagation();
                          toggleTripSettled(trip);
                        }}
                      >
                        {isSettled ? <CheckCircleIcon fontSize="small" /> : <CheckCircleOutlineIcon fontSize="small" />}
                      </IconButton>
                    </span>
                  </Tooltip>
                  <Tooltip title={isPinned ? 'Unpin trip' : 'Pin trip'}>
                    <IconButton
                      size="small"
                      color={isPinned ? 'primary' : 'default'}
                      onClick={(event) => {
                        event.stopPropagation();
                        togglePinnedTrip(trip.id);
                      }}
                    >
                      {isPinned ? <PinIcon fontSize="small" /> : <PinOutlinedIcon fontSize="small" />}
                    </IconButton>
                  </Tooltip>
                </Stack>
              </Stack>
              <Typography variant="body2" color="text.secondary">
                {trip.users.length} trip members
              </Typography>
            </Box>
          </Stack>

          <Stack direction="row" flexWrap="wrap" gap={1} sx={{ mb: 2 }}>
            <Chip icon={<PhotoIcon />} label={`${trip.photoCount || 0} media`} size="small" variant="outlined" />
            <Chip icon={<ReceiptIcon />} label={`${trip.expenseCount || 0} expenses`} size="small" variant="outlined" />
            <Chip icon={<MoneyIcon />} label={`Rs ${trip.totalAmount || 0}`} size="small" color="primary" />
            {isSettled && <Chip label="Settled" size="small" color="success" variant="outlined" />}
          </Stack>

          <Box sx={{ pt: 2, borderTop: 1, borderColor: 'divider' }}>
            <TripPaymentsSummary tripId={trip.id} userEmail={userEmail} />
          </Box>
        </CardContent>
      </Card>
    );
  };

  if (!user) {
    return (
      <Box component="main" sx={{ minHeight: '100%', bgcolor: 'background.default' }}>
        <Container maxWidth="lg" sx={{ py: { xs: 4, md: 7 }, px: { xs: 1.5, sm: 3 } }}>
          <Stack spacing={{ xs: 3, md: 5 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2 }}>
              <Stack direction="row" spacing={1.5} alignItems="center">
                <Avatar src="/ic_launcher.webp" alt="PuraTrip logo" sx={{ width: 48, height: 48 }} />
                <Box>
                  <Typography variant="h5">PuraTrip</Typography>
                  <Typography color="text.secondary">Group travel planning</Typography>
                </Box>
              </Stack>
              <Button variant="contained" onClick={() => navigate('/login')}>
                Login
              </Button>
            </Box>

            <Box sx={{ py: { xs: 3, md: 5 } }}>
              <Typography variant="overline" color="primary" sx={{ fontWeight: 800 }}>
                Travel together
              </Typography>
              <Typography variant="h3" component="h1" sx={{ mt: 1, maxWidth: 760, fontSize: { xs: '2.1rem', md: '3rem' } }}>
                Plan trips, split costs, and keep group memories in one workspace.
              </Typography>
              <Typography color="text.secondary" sx={{ mt: 2, maxWidth: 680, fontSize: { xs: '1rem', md: '1.1rem' } }}>
                PuraTrip helps travel groups coordinate plans, expenses, documents, photos, locations, chats, polls, and trip recaps after sign in.
              </Typography>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ mt: 3 }}>
                <Button variant="contained" size="large" onClick={() => navigate('/login')}>
                  Get Started
                </Button>
                <Button variant="outlined" size="large" onClick={() => navigate('/support')}>
                  Support
                </Button>
              </Stack>
            </Box>

            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(3, minmax(0, 1fr))' }, gap: 2 }}>
              {[
                { icon: <TripIcon />, title: 'Shared Planning', text: 'Create trip spaces for itinerary notes, people, locations, and decisions.' },
                { icon: <MoneyIcon />, title: 'Clear Money', text: 'Track shared expenses, payments, balances, and settlement suggestions.' },
                { icon: <FolderIcon />, title: 'Docs & Media', text: 'Keep trip documents, photos, videos, and recaps organized by trip.' },
                { icon: <ChatIcon />, title: 'Group Chat', text: 'Discuss plans, mention people, and run polls inside each trip.' },
                { icon: <GroupsIcon />, title: 'Team Access', text: 'Invite participants and keep everyone working from the same trip view.' },
                { icon: <PhotoIcon />, title: 'Trip Memories', text: 'Collect travel media and generate a simple trip recap.' },
              ].map((feature) => (
                <Card key={feature.title}>
                  <CardContent sx={{ p: 2.5 }}>
                    <Avatar sx={{ bgcolor: 'primary.main', mb: 2 }}>{feature.icon}</Avatar>
                    <Typography variant="h6" component="h2">{feature.title}</Typography>
                    <Typography color="text.secondary" sx={{ mt: 0.75 }}>
                      {feature.text}
                    </Typography>
                  </CardContent>
                </Card>
              ))}
            </Box>

            <PageBottomAd adSlot={AD_SLOTS.homeBottom} />
          </Stack>
        </Container>
      </Box>
    );
  }

  return (
    <Box component="main" sx={{ minHeight: '100%', bgcolor: 'background.default' }}>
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

        {!dashboardReady ? (
          <Card>
            <CardContent sx={{ p: { xs: 3, md: 5 }, textAlign: 'center' }}>
              <CircularProgress size={34} />
              <Typography color="text.secondary" sx={{ mt: 2 }}>
                Loading trips...
              </Typography>
            </CardContent>
          </Card>
        ) : trips.length > 0 ? (
          <Stack spacing={2.5}>
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(2, minmax(0, 1fr))', xl: 'repeat(3, minmax(0, 1fr))' }, gap: { xs: 2, md: 3 } }}>
              {currentTrips.map((trip) => renderTripCard(trip, user.email || ''))}
            </Box>

            {settledTrips.length > 0 && (
              <Card>
                <CardContent sx={{ p: { xs: 1.5, md: 2 } }}>
                  <Box
                    role="button"
                    tabIndex={0}
                    onClick={() => setSettledOpen((open) => !open)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        setSettledOpen((open) => !open);
                      }
                    }}
                    sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, cursor: 'pointer' }}
                  >
                    <Box>
                      <Typography variant="h6">Older Settled Trips</Typography>
                      <Typography variant="body2" color="text.secondary">
                        {settledTrips.length} settled trip{settledTrips.length === 1 ? '' : 's'} hidden from current trips
                      </Typography>
                    </Box>
                    <IconButton
                      size="small"
                      sx={{
                        transform: settledOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                        transition: 'transform 160ms ease',
                      }}
                    >
                      <ExpandMoreIcon />
                    </IconButton>
                  </Box>
                  <Collapse in={settledOpen} timeout="auto" unmountOnExit>
                    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(2, minmax(0, 1fr))', xl: 'repeat(3, minmax(0, 1fr))' }, gap: { xs: 2, md: 3 }, mt: 2 }}>
                      {settledTrips.map((trip) => renderTripCard(trip, user.email || ''))}
                    </Box>
                  </Collapse>
                </CardContent>
              </Card>
            )}
          </Stack>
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
