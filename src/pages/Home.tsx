// Home summarizes trips; detailed finance/activity reads stay in TripDetails so
// the dashboard does not duplicate feature listeners.
// src/pages/Home.tsx
import React, { useEffect, useState } from 'react';
import { Container, Typography, Card, CardContent, Box, Button, Stack, Avatar, Alert, Collapse, IconButton, Menu, MenuItem, ListItemIcon, ListItemText, Snackbar, Fab, Skeleton, FormControl, InputLabel, Select, Chip, Dialog, DialogTitle, DialogContent } from '@mui/material';
import { Photo as PhotoIcon, AttachMoney as MoneyIcon, Add as AddIcon, FlightTakeoff as TripIcon, PhoneIphone as PhoneIcon, Groups as GroupsIcon, Chat as ChatIcon, Folder as FolderIcon, PushPin as PinIcon, PushPinOutlined as PinOutlinedIcon, ExpandMore as ExpandMoreIcon, CheckCircle as CheckCircleIcon, CheckCircleOutline as CheckCircleOutlineIcon, MoreVert as MoreVertIcon, Archive as ArchiveIcon, Unarchive as UnarchiveIcon } from '@mui/icons-material';
import { alpha } from '@mui/material/styles';
import { collection, query, where, onSnapshot, doc, getDoc, getDocs, setDoc, serverTimestamp, updateDoc, deleteField } from 'firebase/firestore';
import { db, auth } from '../firebase/config';
import { useNavigate } from 'react-router-dom';
import { onAuthStateChanged, type User } from 'firebase/auth';
import Header from '../components/Header';
import { usePrivacy } from '../contexts/PrivacyContext';
import ResponsiveFormDialog from '../components/ResponsiveFormDialog';
import { getAdminPreviewEmail } from '../utils/adminPreview';
import { calculateBalances } from '../utils/tripUtils';
import { useFeatureFlags } from '../contexts/FeatureFlagContext';
import ItineraryAiChat from '../components/ItineraryAiChat';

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

interface UserSettledTrip {
  settledAtMillis?: number;
  settledAt?: { toMillis?: () => number; seconds?: number } | null;
}

interface TripCardSummary {
  balance: number;
}

const AUTO_SETTLED_INACTIVE_MS = 30 * 24 * 60 * 60 * 1000;
const DASHBOARD_TRIPS_CACHE_PREFIX = 'puratrip:dashboardTrips:';
const Home: React.FC = () => {
  const { profile: privacyProfile } = usePrivacy();
  const [trips, setTrips] = useState<Trip[]>([]);
  const [user, setUser] = useState<User | null>(null);
  const [phoneLinked, setPhoneLinked] = useState(true);
  const [pinnedTripIds, setPinnedTripIds] = useState<string[]>([]);
  const [settledTripIds, setSettledTripIds] = useState<Set<string>>(new Set());
  const [userSettledTrips, setUserSettledTrips] = useState<Record<string, UserSettledTrip>>({});
  const [settlingTripIds, setSettlingTripIds] = useState<Set<string>>(new Set());
  const [tripCardSummaries, setTripCardSummaries] = useState<Record<string, TripCardSummary>>({});
  const [tripMenuAnchor, setTripMenuAnchor] = useState<HTMLElement | null>(null);
  const [tripMenuTrip, setTripMenuTrip] = useState<Trip | null>(null);
  const [feedback, setFeedback] = useState('');
  const [tripsError, setTripsError] = useState('');
  const [tripLoadAttempt, setTripLoadAttempt] = useState(0);
  const [homeAiOpen, setHomeAiOpen] = useState(false);
  const [expenseTripId, setExpenseTripId] = useState('');
  const [expensePickerOpen, setExpensePickerOpen] = useState(false);
  const [settledOpen, setSettledOpen] = useState(false);
  const [archivedOpen, setArchivedOpen] = useState(false);
  const [tripsLoaded, setTripsLoaded] = useState(false);
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [settlementLoaded, setSettlementLoaded] = useState(false);
  const previewEmail = getAdminPreviewEmail();
  const tripPath = (tripId: string, suffix = '') => `/trip/${tripId}${suffix}${previewEmail ? `${suffix ? '&' : '?'}viewAs=${encodeURIComponent(previewEmail)}` : ''}`;
  const navigate = useNavigate();
  const { isEnabled } = useFeatureFlags();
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
      console.error('Failed to read dashboard cache', error);
      return [];
    }
  };

  const writeCachedTrips = (email: string, nextTrips: Trip[]) => {
    try {
      window.localStorage.setItem(getDashboardCacheKey(email), JSON.stringify(nextTrips));
    } catch (error) {
      console.error('Failed to write dashboard cache', error);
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
    const dashboardEmail = previewEmail || user?.email || privacyProfile?.email || '';
    if (!dashboardEmail) {
      setTrips([]);
      setTripsLoaded(false);
      setSettlementLoaded(false);
      return;
    }

    setTripsLoaded(false);
    setSettlementLoaded(false);
    setTripsError('');

    const cachedTrips = readCachedTrips(dashboardEmail);
    if (cachedTrips.length > 0) setTrips(cachedTrips);
    const q = previewEmail ? query(collection(db, 'trips')) : query(collection(db, 'trips'), where('users', 'array-contains', dashboardEmail));
    const unsubscribe = onSnapshot(q, (querySnapshot) => {
      const tripsData: Trip[] = [];
      querySnapshot.forEach((doc) => {
        const data = doc.data();
        if (!previewEmail || (Array.isArray(data.users) && data.users.some((member) => String(member).toLowerCase() === dashboardEmail.toLowerCase()))) tripsData.push({ id: doc.id, ...data } as Trip);
      });
      setTrips(tripsData); writeCachedTrips(dashboardEmail, tripsData); setTripsLoaded(true);
    }, (error) => {
      console.error('[Home] Firestore trips listener failed', {
        code: error?.code,
        name: error?.name,
        message: error?.message,
        stack: error?.stack,
        customData: error?.customData,
        path: 'trips',
        query: previewEmail ? 'collection(trips)' : `where(users, array-contains, ${dashboardEmail})`,
        auth: { uid: user?.uid, email: user?.email, emailVerified: user?.emailVerified },
        previewEmail: previewEmail || null,
      });
      setTripsError('Trips could not be loaded. Check your connection and try again.'); setTripsLoaded(true);
    });
    return () => unsubscribe();
  }, [user, tripLoadAttempt, previewEmail, privacyProfile?.email]);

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
      setTripCardSummaries({});
      setSettlementLoaded(true);
      return;
    }

    let cancelled = false;
    setSettlementLoaded(false);

    const loadSettlementStatus = async () => {
      const entries = await Promise.all(trips.map(async (trip) => {
        try {
          const settledTrip = userSettledTrips[trip.id];
          const settledAt = getDateTime(settledTrip?.settledAt) || settledTrip?.settledAtMillis || 0;

          const userEmail = previewEmail || user.email || privacyProfile?.email || '';
          const latestUserActivityAt = 0;
          const hasNewUserTransaction = Boolean(settledAt && latestUserActivityAt > settledAt);
          const [expensesSnapshot, paymentsSnapshot] = await Promise.all([
            getDocs(collection(db, 'trips', trip.id, 'expenses')),
            getDocs(collection(db, 'trips', trip.id, 'payments')),
          ]);
          const balances = calculateBalances(
            expensesSnapshot.docs.map((item) => ({ id: item.id, ...item.data() }) as never),
            paymentsSnapshot.docs.map((item) => ({ id: item.id, ...item.data() }) as never),
            { users: trip.users || [] },
          );
          const balanceKey = Object.keys(balances).find((key) => key.toLowerCase() === userEmail.toLowerCase());
          const balance = Number((balanceKey ? balances[balanceKey] : 0) || 0);
          const isUserBalanced = Math.abs(balance) <= 0.01;
          const isInactiveForUser = latestUserActivityAt > 0 && Date.now() - latestUserActivityAt >= AUTO_SETTLED_INACTIVE_MS;
          const isManualSettled = Boolean(settledAt && !hasNewUserTransaction);
          const isAutoSettled = isUserBalanced && isInactiveForUser;
          return [trip.id, { isSettled: isManualSettled || isAutoSettled, balance }] as const;
        } catch (error) {
          console.error('Failed to load trip settlement status', trip.id, error);
          return [trip.id, { isSettled: false, balance: 0 }] as const;
        }
      }));

      if (!cancelled) {
        setSettledTripIds(new Set(entries.filter(([, summary]) => summary.isSettled).map(([tripId]) => tripId)));
        setTripCardSummaries(Object.fromEntries(entries.map(([tripId, summary]) => [tripId, {
          balance: summary.balance,
        }])));
        setSettlementLoaded(true);
      }
    };

    loadSettlementStatus();

    return () => {
      cancelled = true;
    };
  }, [settlementSignature, user, userSettledTrips, tripsLoaded, profileLoaded, previewEmail]);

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

  const archivedTrips = sortTrips(trips.filter((trip) => trip.isActive === false));
  const activeTrips = sortTrips(trips.filter((trip) => trip.isActive !== false && (!settledTripIds.has(trip.id) || pinnedTripIds.includes(trip.id))));
  const settledTrips = sortTrips(trips.filter((trip) => trip.isActive !== false && settledTripIds.has(trip.id) && !pinnedTripIds.includes(trip.id)));
  const currentTrips = activeTrips;
  const overallBalance = currentTrips.reduce((sum, trip) => sum + (tripCardSummaries[trip.id]?.balance || 0), 0);
  const roundedOverallBalance = Math.round(overallBalance);
  const dashboardReady = tripsLoaded && profileLoaded && settlementLoaded;

  const togglePinnedTrip = async (tripId: string) => {
    if (previewEmail) return;
    if (!user) return;
    const nextPinned = pinnedTripIds.includes(tripId)
      ? pinnedTripIds.filter((id) => id !== tripId)
      : [tripId, ...pinnedTripIds];
    setPinnedTripIds(nextPinned);

    try {
      await setDoc(doc(db, 'users', user.uid), { pinnedTripIds: nextPinned }, { merge: true });
      setFeedback(nextPinned.includes(tripId) ? 'Trip pinned to the top.' : 'Trip unpinned.');
    } catch (error) {
      console.error('Failed to update pinned trips', error);
      setPinnedTripIds(pinnedTripIds);
      setFeedback('Could not update the pinned trip.');
    }
  };

  const toggleTripSettled = async (trip: Trip) => {
    if (previewEmail) return;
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
        await setDoc(userRef, { email: user.email || privacyProfile?.email || '' }, { merge: true });
        await updateDoc(userRef, {
          [`settledTrips.${trip.id}`]: deleteField(),
        });
      }
      setFeedback(nextSettled ? 'Trip moved to Older Settled Trips.' : 'Trip reopened.');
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
      setFeedback('Could not update the trip status.');
    } finally {
      setSettlingTripIds((current) => {
        const next = new Set(current);
        next.delete(trip.id);
        return next;
      });
    }
  };

  const openTripMenu = (event: React.MouseEvent<HTMLElement>, trip: Trip) => {
    event.stopPropagation();
    setTripMenuAnchor(event.currentTarget);
    setTripMenuTrip(trip);
  };

  const closeTripMenu = () => {
    setTripMenuAnchor(null);
    setTripMenuTrip(null);
  };

  const runTripMenuAction = (event: React.MouseEvent, action: () => void) => {
    event.stopPropagation();
    closeTripMenu();
    action();
  };

  const toggleTripArchive = async (trip: Trip) => {
    if (previewEmail) return;
    if (!user?.email || previewEmail || trip.createdBy?.toLowerCase() !== (previewEmail || user.email).toLowerCase()) return;
    const nextActive = trip.isActive === false;
    if (!nextActive && !window.confirm(`Archive “${trip.name}”? Members will keep read-only access, and you can reactivate it later.`)) return;
    try {
      await updateDoc(doc(db, 'trips', trip.id), { isActive: nextActive });
      setFeedback(nextActive ? 'Trip reactivated.' : 'Trip archived.');
    } catch (error) {
      console.error('Failed to update trip archive status', error);
      setFeedback('Could not update the trip archive status.');
    }
  };

  const formatBalance = (balance: number) => `₹${Math.round(Math.abs(balance)).toLocaleString('en-IN')}`;

  const renderTripCard = (trip: Trip) => {
    const isPinned = pinnedTripIds.includes(trip.id);
    const isSettled = settledTripIds.has(trip.id);
    const isSettling = settlingTripIds.has(trip.id);
    const summary = tripCardSummaries[trip.id];
    const balance = summary?.balance || 0;
    const roundedBalance = Math.round(balance);
    const hasOutstandingBalance = Math.abs(roundedBalance) > 0;
    const balanceLabel = roundedBalance > 0 ? 'You get' : roundedBalance < 0 ? 'You pay' : 'Your balance';
    const balanceValue = hasOutstandingBalance ? formatBalance(roundedBalance) : 'Settled up';
    const tripStatus = trip.isActive === false ? 'Archived' : isSettled ? 'Settled' : hasOutstandingBalance ? 'Needs attention' : 'Active';

    return (
      <Card
        key={trip.id}
        onClick={() => navigate(tripPath(trip.id))}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            navigate(tripPath(trip.id));
          }
        }}
        role="link"
        tabIndex={0}
        sx={{
          cursor: 'pointer',
          height: '100%',
          borderRadius: { xs: 2.5, sm: 3 },
          borderColor: 'divider',
          boxShadow: 'none',
          bgcolor: 'background.paper',
          transition: 'transform 160ms ease, box-shadow 160ms ease, border-color 160ms ease',
          '&:hover': {
            transform: 'translateY(-3px)',
            borderColor: 'primary.light',
            boxShadow: (theme) => `0 24px 60px ${alpha(theme.palette.primary.main, theme.palette.mode === 'dark' ? 0.22 : 0.14)}`,
          },
        }}
      >
        <CardContent sx={{ p: { xs: 1.25, sm: 1.75, md: 2 }, '&:last-child': { pb: { xs: 1.25, sm: 1.75, md: 2 } } }}>
          <Stack direction="row" spacing={{ xs: 1.25, sm: 1.75 }} alignItems="flex-start">
            <Avatar variant="rounded" sx={{ bgcolor: 'primary.main', width: { xs: 64, sm: 82 }, height: { xs: 64, sm: 82 }, flexShrink: 0, borderRadius: { xs: 2, sm: 2.5 } }}>
              <TripIcon />
            </Avatar>
            <Box sx={{ minWidth: 0, flex: 1 }}>
              <Stack direction="row" spacing={1} alignItems="flex-start">
                <Typography variant="h6" sx={{ wordBreak: 'break-word', flex: 1, fontSize: { xs: '1.05rem', sm: '1.25rem' }, lineHeight: 1.25 }}>
                  {trip.name}
                </Typography>
                <IconButton
                  size="small"
                  aria-label={`More actions for ${trip.name}`}
                  aria-haspopup="menu"
                  aria-expanded={tripMenuTrip?.id === trip.id ? 'true' : undefined}
                  onClick={(event) => openTripMenu(event, trip)}
                  onKeyDown={(event) => event.stopPropagation()}
                  sx={{ mt: -0.5, mr: -0.75 }}
                >
                  <MoreVertIcon />
                </IconButton>
              </Stack>
              <Typography variant="body2" color="text.secondary">
                {trip.users.length} member{trip.users.length === 1 ? '' : 's'}{isPinned ? ' · Pinned' : ''}
              </Typography>
              <Chip size="small" label={tripStatus} color={tripStatus === 'Needs attention' ? 'warning' : tripStatus === 'Settled' ? 'success' : tripStatus === 'Archived' ? 'default' : 'primary'} sx={{ mt: 0.75, fontWeight: 800 }} />
            </Box>
          </Stack>

          <Box sx={{ mt: { xs: 1.25, sm: 1.5 }, ml: { xs: 0, sm: 10.5 } }}>
            <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.5 }}>
              {balanceLabel}
            </Typography>
            <Typography
              variant="h6"
              sx={{
                mt: 0.15,
                color: roundedBalance > 0 ? 'success.main' : roundedBalance < 0 ? 'error.main' : 'text.primary',
                fontWeight: 800,
              }}
            >
              {balanceValue}
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
              ₹{Math.round(trip.totalAmount || 0).toLocaleString('en-IN')} spent · {trip.expenseCount || 0} expense{trip.expenseCount === 1 ? '' : 's'} · {trip.photoCount || 0} media item{trip.photoCount === 1 ? '' : 's'}
            </Typography>
            <Button size="small" variant="outlined" onClick={(event) => { event.stopPropagation(); navigate(tripPath(trip.id)); }} sx={{ mt: 1.25 }}>
              Open trip
            </Button>
          </Box>

          <Menu
            anchorEl={tripMenuAnchor}
            open={tripMenuTrip?.id === trip.id}
            onClose={closeTripMenu}
            onClick={(event) => event.stopPropagation()}
          >
            <MenuItem onClick={(event) => runTripMenuAction(event, () => togglePinnedTrip(trip.id))}>
              <ListItemIcon>{isPinned ? <PinIcon fontSize="small" /> : <PinOutlinedIcon fontSize="small" />}</ListItemIcon>
              <ListItemText>{isPinned ? 'Unpin trip' : 'Pin trip'}</ListItemText>
            </MenuItem>
            <MenuItem disabled={isSettling} onClick={(event) => runTripMenuAction(event, () => toggleTripSettled(trip))}>
              <ListItemIcon>{isSettled ? <CheckCircleIcon fontSize="small" /> : <CheckCircleOutlineIcon fontSize="small" />}</ListItemIcon>
              <ListItemText>{isSettled ? 'Reopen trip' : 'Mark settled'}</ListItemText>
            </MenuItem>
            {user?.email && trip.createdBy?.toLowerCase() === user.email.toLowerCase() && <MenuItem onClick={(event) => runTripMenuAction(event, () => { void toggleTripArchive(trip); })}>
              <ListItemIcon>{trip.isActive === false ? <UnarchiveIcon fontSize="small" /> : <ArchiveIcon fontSize="small" />}</ListItemIcon>
              <ListItemText>{trip.isActive === false ? 'Reactivate trip' : 'Archive trip'}</ListItemText>
            </MenuItem>}
          </Menu>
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
                  Take the app tour
                </Button>
              </Stack>
            </Box>

            <Box component="img" src="/social-preview.png" alt="PuraTrip product preview" sx={{ display: 'block', width: '100%', maxWidth: 900, mx: 'auto', borderRadius: 3, boxShadow: 4 }} />

            <Box component="section" aria-labelledby="how-it-works-title">
              <Typography id="how-it-works-title" variant="h5" sx={{ fontWeight: 800 }}>See how a trip comes together</Typography>
              <Typography color="text.secondary" sx={{ mt: 0.5 }}>Create the space, bring in your group, then plan and split everything in one place.</Typography>
              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' }, gap: 2, mt: 2 }}>
                {[
                  { step: '01', title: 'Create a trip', body: 'Set the name, dates, destination, and the details your group needs.', accent: '#2457D6' },
                  { step: '02', title: 'Invite your group', body: 'Share one invite link so everyone joins the same planning workspace.', accent: '#087D73' },
                  { step: '03', title: 'Plan and split', body: 'Build the itinerary, record shared costs, and see clear settlement suggestions.', accent: '#B26A00' },
                ].map((item) => (
                  <Card key={item.step} variant="outlined" sx={{ overflow: 'hidden' }}>
                    <Box sx={{ height: 118, p: 2, bgcolor: item.accent, color: 'white', position: 'relative' }}>
                      <Typography variant="caption" sx={{ opacity: .85, fontWeight: 800 }}>PURATRIP · {item.step}</Typography>
                      <Typography variant="h6" sx={{ mt: 3, fontWeight: 800 }}>{item.title}</Typography>
                      <Box sx={{ position: 'absolute', right: 16, top: 16, width: 42, height: 42, borderRadius: 2, bgcolor: 'rgba(255,255,255,.18)', border: '1px solid rgba(255,255,255,.35)' }} />
                    </Box>
                    <CardContent><Typography color="text.secondary">{item.body}</Typography></CardContent>
                  </Card>
                ))}
              </Box>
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

        {tripsError && (
          <Alert severity="error" action={<Button color="inherit" size="small" onClick={() => setTripLoadAttempt((attempt) => attempt + 1)}>Retry</Button>} sx={{ mb: { xs: 2, md: 3 } }}>
            {tripsError}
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
          <Box sx={{ flex: 1 }}>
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
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ width: { xs: '100%', md: 'auto' } }}>
            <Button variant="outlined" startIcon={<ChatIcon />} onClick={() => setHomeAiOpen(true)} sx={{ minHeight: 44 }}>Plan with AI</Button>
            {isEnabled('createTrip') && <Button variant="contained" startIcon={<AddIcon />} onClick={() => navigate('/create-trip')} sx={{ minHeight: 44 }}>
              Create trip
            </Button>}
          </Stack>
        </Box>

        <Dialog open={homeAiOpen} onClose={() => setHomeAiOpen(false)} fullWidth maxWidth="md" scroll="paper">
          <DialogTitle>AI trip planner</DialogTitle>
          <DialogContent dividers>
            <ItineraryAiChat tripId="__home__" />
          </DialogContent>
        </Dialog>

        {!dashboardReady ? (
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(2, minmax(0, 1fr))', xl: 'repeat(3, minmax(0, 1fr))' }, gap: { xs: 1.25, md: 2 } }} aria-label="Loading trips" role="status">
            {[1, 2, 3].map((item) => <Card key={item}><CardContent sx={{ p: { xs: 1.5, sm: 2 } }}><Stack direction="row" spacing={1.5}><Skeleton variant="rounded" width={64} height={64} /><Box sx={{ flex: 1 }}><Skeleton width="70%" height={28} /><Skeleton width="42%" /><Skeleton width="55%" /></Box></Stack><Skeleton sx={{ mt: 1.5 }} width="45%" height={30} /><Skeleton width="85%" /></CardContent></Card>)}
          </Box>
        ) : trips.length > 0 ? (
          <Stack spacing={2.5}>
            <Card sx={{ maxWidth: 900, width: '100%', bgcolor: 'transparent', boxShadow: 'none', border: 0 }}>
              <CardContent sx={{ px: 0, py: { xs: 1, sm: 1.5 }, '&:last-child': { pb: { xs: 1, sm: 1.5 } } }}>
                <Typography variant="h5" sx={{ fontSize: { xs: '1.35rem', sm: '1.65rem' }, fontWeight: 700 }}>
                  Overall, you {roundedOverallBalance > 0 ? 'will get' : roundedOverallBalance < 0 ? 'will pay' : 'are settled up'}{' '}
                  {Math.abs(roundedOverallBalance) > 0 && <Box component="span" sx={{ color: roundedOverallBalance > 0 ? 'success.main' : 'error.main' }}>₹{Math.abs(roundedOverallBalance).toLocaleString('en-IN')}</Box>}
                </Typography>
                <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" sx={{ mt: 1.25 }}>
                  <Chip label={`${currentTrips.length} active trip${currentTrips.length === 1 ? '' : 's'}`} size="small" />
                  <Chip label={`${currentTrips.reduce((sum, trip) => sum + (trip.expenseCount || 0), 0)} expenses`} size="small" variant="outlined" />
                  <Chip label={roundedOverallBalance === 0 ? 'All settled' : 'Review balances'} size="small" color={roundedOverallBalance === 0 ? 'success' : 'warning'} />
                </Stack>
              </CardContent>
            </Card>
            {(() => {
              const attentionTrip = currentTrips.find((trip) => Math.abs(Math.round(tripCardSummaries[trip.id]?.balance || 0)) > 0);
              return attentionTrip ? (
                <Alert severity="info" action={<Button color="inherit" size="small" onClick={() => navigate(`/trip/${attentionTrip.id}?section=finances`)}>Review</Button>}>
                  <strong>Next step:</strong> review the outstanding balance in {attentionTrip.name}.
                </Alert>
              ) : null;
            })()}
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(2, minmax(0, 1fr))', xl: 'repeat(3, minmax(0, 1fr))' }, gap: { xs: 1.25, md: 2 }, width: '100%' }}>
              {activeTrips.map((trip) => renderTripCard(trip))}
            </Box>

            {archivedTrips.length > 0 && <Card><CardContent sx={{ p: { xs: 1.5, md: 2 } }}><Box role="button" tabIndex={0} onClick={() => setArchivedOpen((open) => !open)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setArchivedOpen((open) => !open); } }} sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, cursor: 'pointer' }}><Box><Typography variant="h6">Archived Trips</Typography><Typography variant="body2" color="text.secondary">{archivedTrips.length} archived trip{archivedTrips.length === 1 ? '' : 's'} · read-only history</Typography></Box><IconButton size="small" sx={{ transform: archivedOpen ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 160ms ease' }}><ExpandMoreIcon /></IconButton></Box><Collapse in={archivedOpen} timeout="auto" unmountOnExit><Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(2, minmax(0, 1fr))', xl: 'repeat(3, minmax(0, 1fr))' }, gap: { xs: 1.25, md: 2 }, mt: 2 }}>{archivedTrips.map((trip) => renderTripCard(trip))}</Box></Collapse></CardContent></Card>}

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
                    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(2, minmax(0, 1fr))', xl: 'repeat(3, minmax(0, 1fr))' }, gap: { xs: 1.25, md: 2 }, width: '100%', mt: 2 }}>
                      {settledTrips.map((trip) => renderTripCard(trip))}
                    </Box>
                  </Collapse>
                </CardContent>
              </Card>
            )}
          </Stack>
        ) : (
          <Card>
            <CardContent sx={{ p: { xs: 2.5, sm: 3.5, md: 5 } }}>
              <Box sx={{ textAlign: 'center', maxWidth: 720, mx: 'auto' }}>
                <Avatar sx={{ mx: 'auto', mb: 2, bgcolor: 'primary.main', width: 64, height: 64 }}>
                <TripIcon fontSize="large" />
                </Avatar>
                <Typography variant="h5" sx={{ fontWeight: 800 }}>Your trip workspace starts here</Typography>
                <Typography color="text.secondary" sx={{ mt: 1 }}>
                  PuraTrip keeps your group plans, money, memories, and updates together from the first idea to the journey home.
                </Typography>
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} justifyContent="center" sx={{ mt: 2.5 }}>
                  {isEnabled('createTrip') && <Button variant="contained" startIcon={<AddIcon />} onClick={() => navigate('/create-trip')}>Create your first trip</Button>}
                  {isEnabled('invites') && <Button variant="outlined" onClick={() => setFeedback('Ask the organiser to send you a PuraTrip invite link, then open it here.')}>Join with an invite link</Button>}
                </Stack>
              </Box>
              <Box sx={{ mt: { xs: 3.5, md: 4.5 }, display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))', md: 'repeat(3, minmax(0, 1fr))' }, gap: 1.5 }}>
                {[
                  { icon: <TripIcon />, title: 'Plan the trip', text: 'Organise itinerary items, activities, places, and important dates.' },
                  { icon: <MoneyIcon />, title: 'Split expenses', text: 'Record shared costs, see who owes whom, and keep settlements clear.' },
                  { icon: <GroupsIcon />, title: 'Coordinate together', text: 'Invite your group, manage members, and keep everyone aligned.' },
                  { icon: <ChatIcon />, title: 'Stay in touch', text: 'Share updates and trip conversations in one shared workspace.' },
                  { icon: <PhotoIcon />, title: 'Save memories', text: 'Upload and organise photos, videos, and trip documents.' },
                  { icon: <CheckCircleIcon />, title: 'Track what matters', text: 'Manage checklists, payments, reminders, and trip progress.' },
                ].map((feature) => (
                  <Card key={feature.title} variant="outlined" sx={{ height: '100%', bgcolor: 'background.default' }}>
                    <CardContent sx={{ p: 2 }}>
                      <Avatar sx={{ bgcolor: (theme) => alpha(theme.palette.primary.main, 0.12), color: 'primary.main', width: 40, height: 40, mb: 1.25 }}>
                        {feature.icon}
                      </Avatar>
                      <Typography sx={{ fontWeight: 800 }}>{feature.title}</Typography>
                      <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>{feature.text}</Typography>
                    </CardContent>
                  </Card>
                ))}
              </Box>
            </CardContent>
          </Card>
        )}
      </Container>
      {isEnabled('finances') && <Fab color="primary" variant="extended" aria-label="Add an expense" onClick={() => { setExpenseTripId(currentTrips[0]?.id || trips[0]?.id || ''); setExpensePickerOpen(true); }} sx={{ position: 'fixed', right: { xs: 16, sm: 28 }, bottom: 'calc(var(--app-fixed-bottom-raised) + 16px)', zIndex: (theme) => theme.zIndex.speedDial, boxShadow: 4, minHeight: 56, px: 2.5, borderRadius: 999, fontSize: '0.95rem', fontWeight: 700 }}><MoneyIcon sx={{ mr: 1 }} />Add expense</Fab>}
      <ResponsiveFormDialog
        open={expensePickerOpen}
        onClose={() => setExpensePickerOpen(false)}
        title="Add an expense"
        maxWidth="xs"
        actions={<><Button onClick={() => setExpensePickerOpen(false)}>Cancel</Button><Button variant="contained" startIcon={<MoneyIcon />} disabled={!expenseTripId} onClick={() => { setExpensePickerOpen(false); navigate(`/trip/${expenseTripId}?addExpense=1`); }}>Enter expense details</Button></>}
      >
        <Stack spacing={2}>
          <Box>
            <Typography sx={{ fontWeight: 800 }}>Record a shared trip cost</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
              Choose the trip first. On the next screen you’ll enter the amount, payer, category, and how the cost should be split.
            </Typography>
          </Box>
          <FormControl fullWidth>
            <InputLabel id="home-expense-trip-label">Trip</InputLabel>
            <Select labelId="home-expense-trip-label" label="Trip" value={expenseTripId} onChange={(event) => setExpenseTripId(String(event.target.value))}>
              {trips.map((trip) => <MenuItem key={trip.id} value={trip.id}>{trip.name}</MenuItem>)}
            </Select>
          </FormControl>
        </Stack>
      </ResponsiveFormDialog>
      <Snackbar
        open={Boolean(feedback)}
        autoHideDuration={3200}
        onClose={() => setFeedback('')}
        message={feedback}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      />
    </Box>
  );
};

export default Home;
