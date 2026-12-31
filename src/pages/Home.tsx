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
import AndroidDownload from '../components/AndroidDownload';
import { PLAY_STORE_URL } from '../config/android';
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
          transition: 'background-color 160ms ease, border-color 160ms ease',
          '&:hover': {
            borderColor: 'primary.light',
            bgcolor: 'action.hover',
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
              <Chip size="small" label={tripStatus} color={tripStatus === 'Needs attention' ? 'warning' : tripStatus === 'Settled' ? 'success' : tripStatus === 'Archived' ? 'default' : 'primary'} sx={{ mt: 0.75, fontWeight: 600 }} />
            </Box>
          </Stack>

          <Box sx={{ mt: { xs: 1.25, sm: 1.5 }, ml: { xs: 0, sm: 10.5 } }}>
            <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 500 }}>
              {balanceLabel}
            </Typography>
            <Typography
              variant="h6"
              sx={{
                mt: 0.15,
                color: roundedBalance > 0 ? 'success.main' : roundedBalance < 0 ? 'error.main' : 'text.primary',
                fontWeight: 600,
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
    const previewStops = [
      { time: '09:30', title: 'Arrive in Panjim', detail: 'Airport pickup confirmed' },
      { time: '13:00', title: 'Check in by the coast', detail: '4 travellers · 3 nights' },
      { time: '18:30', title: 'Sunset and dinner', detail: 'Table saved for the group' },
    ];
    const featureGroups = [
      {
        title: 'Plan and coordinate',
        items: [
          { icon: <TripIcon />, title: 'Shared planning', text: 'Keep itinerary notes, people, locations, and decisions in one trip space.' },
          { icon: <GroupsIcon />, title: 'Team access', text: 'Invite participants and keep everyone working from the same trip view.' },
          { icon: <ChatIcon />, title: 'Group chat', text: 'Discuss plans, mention people, and run polls without changing apps.' },
        ],
      },
      {
        title: 'Split and remember',
        items: [
          { icon: <MoneyIcon />, title: 'Clear money', text: 'Track expenses, payments, balances, and settlement suggestions.' },
          { icon: <FolderIcon />, title: 'Docs and media', text: 'Keep travel documents, photos, and videos organised by trip.' },
          { icon: <PhotoIcon />, title: 'Trip memories', text: 'Bring the group’s media together and generate a simple recap.' },
        ],
      },
    ];

    return (
      <Box component="main" sx={{ minHeight: '100%', bgcolor: 'background.default' }}>
        <Container maxWidth="lg" sx={{ pt: { xs: 2.5, md: 4 }, pb: { xs: 8, md: 12 }, px: { xs: 2, sm: 3 } }}>
          <Stack spacing={{ xs: 6, md: 9 }}>
            <Box component="nav" aria-label="Public navigation" sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2 }}>
              <Stack direction="row" spacing={1.5} alignItems="center">
                <Avatar src="/ic_launcher.webp" alt="PuraTrip logo" variant="rounded" sx={{ width: { xs: 40, md: 48 }, height: { xs: 40, md: 48 }, border: 1, borderColor: 'divider' }} />
                <Typography variant="h6">PuraTrip</Typography>
              </Stack>
              <Button variant="contained" onClick={() => navigate('/login')} sx={{ minHeight: 44 }}>
                Log in
              </Button>
            </Box>

            <Box component="section" sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 1fr) minmax(420px, 0.92fr)' }, alignItems: 'center', gap: { xs: 6, lg: 8 } }}>
              <Box>
                <Typography variant="overline" color="primary">Travel together</Typography>
                <Typography variant="h2" component="h1" sx={{ mt: 1.5, maxWidth: 680, fontSize: { xs: '2.35rem', sm: '3rem', md: '3.65rem' }, lineHeight: 1.08, letterSpacing: '-0.035em', fontWeight: 600 }}>
                  One place for the trip everyone is planning
                </Typography>
                <Typography color="text.secondary" sx={{ mt: 2.5, maxWidth: 620, fontSize: { xs: '1rem', md: '1.15rem' }, lineHeight: 1.7 }}>
                  Build the itinerary, keep the group aligned, split shared costs, and bring every travel memory home together.
                </Typography>
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ mt: 3.5 }}>
                  <Button variant="contained" size="large" onClick={() => navigate('/login')}>Start planning</Button>
                  <Button variant="outlined" size="large" href={PLAY_STORE_URL} target="_blank" rel="noopener noreferrer" startIcon={<PhoneIcon />}>Get the Android app</Button>
                  <Button size="large" onClick={() => navigate('/support')}>Explore PuraTrip</Button>
                </Stack>
                <Stack direction="row" spacing={1.25} useFlexGap flexWrap="wrap" sx={{ mt: 3 }}>
                  {['Shared itinerary', 'Clear balances', 'One group space'].map((label) => <Chip key={label} label={label} size="small" variant="outlined" />)}
                </Stack>
              </Box>

              <Card sx={{ borderRadius: { xs: 2, md: 3 }, overflow: 'hidden', boxShadow: (theme) => theme.palette.mode === 'dark' ? 'none' : '0 20px 48px rgba(24, 34, 48, 0.10)' }}>
                <Box sx={{ px: { xs: 2, sm: 2.5 }, py: 2, bgcolor: (theme) => alpha(theme.palette.primary.main, theme.palette.mode === 'dark' ? 0.12 : 0.05), borderBottom: 1, borderColor: 'divider' }}>
                  <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={2}>
                    <Box><Typography variant="h6">Goa with friends</Typography><Typography variant="body2" color="text.secondary">12–15 January · 4 travellers</Typography></Box>
                    <Stack direction="row" sx={{ '& .MuiAvatar-root + .MuiAvatar-root': { ml: -0.75 } }}>
                      <Avatar sx={{ width: 32, height: 32, bgcolor: 'primary.main', fontSize: 13, border: 2, borderColor: 'background.paper' }}>A</Avatar>
                      <Avatar sx={{ width: 32, height: 32, bgcolor: 'secondary.main', fontSize: 13, border: 2, borderColor: 'background.paper' }}>M</Avatar>
                      <Avatar sx={{ width: 32, height: 32, bgcolor: 'text.secondary', fontSize: 12, border: 2, borderColor: 'background.paper' }}>+2</Avatar>
                    </Stack>
                  </Stack>
                </Box>
                <CardContent sx={{ p: { xs: 2, sm: 2.5 }, '&:last-child': { pb: { xs: 2, sm: 2.5 } } }}>
                  <Box sx={{ p: 2, borderRadius: 2, bgcolor: (theme) => alpha(theme.palette.primary.main, theme.palette.mode === 'dark' ? 0.1 : 0.045), border: 1, borderColor: 'divider' }}>
                    <Stack direction="row" justifyContent="space-between" spacing={2}>
                      <Box><Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>Group spend</Typography><Typography variant="h6">₹18,640</Typography></Box>
                      <Box sx={{ textAlign: 'right' }}><Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>Your balance</Typography><Typography variant="h6" color="success.main">You get ₹860</Typography></Box>
                    </Stack>
                  </Box>
                  <Typography sx={{ mt: 2.5, mb: 2, fontWeight: 600 }}>Day one</Typography>
                  <Box sx={{ position: 'relative' }}>
                    <Box aria-hidden sx={{ position: 'absolute', left: 11.5, top: 12, bottom: 12, borderLeft: 1, borderColor: 'divider' }} />
                    {previewStops.map((stop, index) => (
                      <Stack key={stop.title} direction="row" spacing={2} sx={{ position: 'relative', pb: index === previewStops.length - 1 ? 0 : 2.5 }}>
                        <Box sx={{ mt: 0.25, width: 24, height: 24, borderRadius: '50%', bgcolor: 'background.paper', border: 2, borderColor: 'primary.main', flexShrink: 0, zIndex: 1 }} />
                        <Box sx={{ minWidth: 0, flex: 1 }}><Typography sx={{ fontWeight: 600 }}>{stop.title}</Typography><Typography variant="body2" color="text.secondary">{stop.time} · {stop.detail}</Typography></Box>
                      </Stack>
                    ))}
                  </Box>
                </CardContent>
              </Card>
            </Box>

            <Box component="section" aria-labelledby="how-it-works-title">
              <Box sx={{ textAlign: { xs: 'left', md: 'center' }, maxWidth: 680, mx: { md: 'auto' } }}>
                <Typography variant="overline" color="primary">A simpler group journey</Typography>
                <Typography id="how-it-works-title" variant="h4" sx={{ mt: 0.75 }}>From group idea to shared memories</Typography>
                <Typography color="text.secondary" sx={{ mt: 1 }}>Create the space, bring everyone in, then plan and settle the trip together.</Typography>
              </Box>
              <Box sx={{
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', md: 'repeat(3, minmax(0, 1fr))' },
                gap: { xs: 2, md: 4 },
                mt: { xs: 3.5, md: 5 },
              }}>
                {[
                  { step: '01', title: 'Create a trip', body: 'Set the name, dates, destination, and the details your group needs.' },
                  { step: '02', title: 'Invite your group', body: 'Share one invite link so everyone joins the same planning workspace.' },
                  { step: '03', title: 'Plan and split', body: 'Build the itinerary, record shared costs, and see clear settlement suggestions.' },
                ].map((item, index) => (
                  <Box key={item.step} sx={{ position: 'relative', display: 'grid', gridTemplateColumns: { xs: '48px minmax(0, 1fr)', md: '1fr' }, gap: { xs: 2, md: 2 }, textAlign: { md: 'center' } }}>
                    {index < 2 && <Box aria-hidden sx={{ position: 'absolute', zIndex: 0, top: { xs: 48, md: 24 }, left: { xs: 24, md: 'calc(50% + 24px)' }, right: { xs: 'auto', md: 'calc(-50% + 24px)' }, bottom: { xs: '-16px', md: 'auto' }, borderLeft: { xs: 1, md: 0 }, borderTop: { xs: 0, md: 1 }, borderColor: 'divider' }} />}
                    <Box sx={{ width: 48, height: 48, mx: { md: 'auto' }, borderRadius: '50%', display: 'grid', placeItems: 'center', bgcolor: item.step === '01' ? 'primary.main' : 'background.paper', color: item.step === '01' ? 'primary.contrastText' : 'text.secondary', border: 1, borderColor: item.step === '01' ? 'primary.main' : 'divider', fontWeight: 600, fontVariantNumeric: 'tabular-nums', position: 'relative', zIndex: 1 }}>
                      {item.step}
                    </Box>
                    <Box sx={{ pt: { xs: 0.25, md: 0 } }}>
                      <Typography variant="h6">{item.title}</Typography>
                      <Typography color="text.secondary" sx={{ mt: 0.5 }}>{item.body}</Typography>
                    </Box>
                  </Box>
                ))}
              </Box>
            </Box>

            <AndroidDownload />

            <Box component="section" aria-labelledby="features-title">
              <Box sx={{ textAlign: { xs: 'left', md: 'center' }, maxWidth: 680, mx: { md: 'auto' } }}><Typography id="features-title" variant="h4">The practical parts stay connected</Typography><Typography color="text.secondary" sx={{ mt: 1 }}>Plan, coordinate, pay, and remember without piecing the trip together across separate tools.</Typography></Box>
              <Card sx={{ mt: { xs: 3.5, md: 5 }, borderRadius: { xs: 2, md: 3 } }}>
                <CardContent sx={{ p: { xs: 2.5, md: 4 }, '&:last-child': { pb: { xs: 2.5, md: 4 } } }}>
                  <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(2, minmax(0, 1fr))' }, gap: { xs: 4, md: 6 } }}>
                    {featureGroups.map((group) => <Box key={group.title}><Typography variant="h6" sx={{ pb: 1.5, borderBottom: 1, borderColor: 'divider' }}>{group.title}</Typography><Stack spacing={2.5} sx={{ mt: 2.5 }}>{group.items.map((feature) => <Stack key={feature.title} direction="row" spacing={1.75}><Avatar sx={{ bgcolor: (theme) => alpha(theme.palette.primary.main, theme.palette.mode === 'dark' ? 0.16 : 0.08), color: 'primary.main', border: 1, borderColor: 'divider', width: 40, height: 40 }}>{feature.icon}</Avatar><Box><Typography sx={{ fontWeight: 600 }}>{feature.title}</Typography><Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>{feature.text}</Typography></Box></Stack>)}</Stack></Box>)}
                  </Box>
                </CardContent>
              </Card>
            </Box>

            <Box component="section" sx={{ width: '100%', maxWidth: 720, mx: 'auto', alignSelf: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>
              <Typography variant="h4">Ready to bring the group together?</Typography>
              <Typography color="text.secondary" sx={{ mt: 1.5, maxWidth: 680 }}>Start one shared space for the plans, expenses, updates, and memories your next trip will create.</Typography>
              <Button variant="contained" size="large" onClick={() => navigate('/login')} sx={{ mt: 3 }}>Start planning a trip</Button>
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
                Link now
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

        <Card sx={{ mb: { xs: 3, md: 4 }, borderRadius: { xs: 2, md: 3 }, overflow: 'hidden' }}>
          <CardContent sx={{ p: { xs: 2.5, sm: 3, md: 4 }, '&:last-child': { pb: { xs: 2.5, sm: 3, md: 4 } }, bgcolor: (theme) => alpha(theme.palette.primary.main, theme.palette.mode === 'dark' ? 0.08 : 0.035) }}>
            <Box sx={{ display: 'flex', flexDirection: { xs: 'column', md: 'row' }, alignItems: { xs: 'flex-start', md: 'center' }, justifyContent: 'space-between', gap: { xs: 2.5, md: 4 } }}>
              <Box sx={{ flex: 1 }}>
                <Typography variant="overline" color="primary">Your travel workspace</Typography>
                <Typography variant="h3" component="h1" sx={{ mt: 0.75, fontSize: { xs: '1.9rem', sm: '2.35rem' }, lineHeight: 1.15 }}>
                  {user.displayName ? `Welcome back, ${user.displayName.split(' ')[0]}` : 'Welcome back'}
                </Typography>
                <Typography color="text.secondary" sx={{ mt: 1, maxWidth: 680 }}>
                  Pick up the next plan, review a shared balance, or create a new trip for your group.
                </Typography>
                {trips.length > 0 && <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" sx={{ mt: 2 }}><Chip size="small" label={`${currentTrips.length} active`} color="primary" variant="outlined" /><Chip size="small" label={`${archivedTrips.length + settledTrips.length} in history`} variant="outlined" /></Stack>}
              </Box>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ width: { xs: '100%', md: 'auto' } }}>
                <Button variant="outlined" startIcon={<ChatIcon />} onClick={() => setHomeAiOpen(true)} sx={{ minHeight: 44 }}>Plan with AI</Button>
                {isEnabled('createTrip') && <Button variant="contained" startIcon={<AddIcon />} onClick={() => navigate('/create-trip')} sx={{ minHeight: 44 }}>Create trip</Button>}
              </Stack>
            </Box>
          </CardContent>
        </Card>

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
                <Typography variant="h5" sx={{ fontSize: { xs: '1.35rem', sm: '1.65rem' }, fontWeight: 600 }}>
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
            <Box component="section" aria-labelledby="active-trips-title">
              <Stack direction="row" justifyContent="space-between" alignItems="baseline" sx={{ mb: 1.5 }}>
                <Typography id="active-trips-title" variant="h5">Active trips</Typography>
                <Typography variant="body2" color="text.secondary">{activeTrips.length} trip{activeTrips.length === 1 ? '' : 's'}</Typography>
              </Stack>
              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(2, minmax(0, 1fr))', xl: 'repeat(3, minmax(0, 1fr))' }, gap: { xs: 1.25, md: 2 }, width: '100%' }}>
                {activeTrips.map((trip) => renderTripCard(trip))}
              </Box>
            </Box>

            {archivedTrips.length > 0 && <Card><CardContent sx={{ p: { xs: 1.5, md: 2 } }}><Box role="button" tabIndex={0} onClick={() => setArchivedOpen((open) => !open)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setArchivedOpen((open) => !open); } }} sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, cursor: 'pointer' }}><Box><Typography variant="h6">Archived trips</Typography><Typography variant="body2" color="text.secondary">{archivedTrips.length} archived trip{archivedTrips.length === 1 ? '' : 's'} · read-only history</Typography></Box><IconButton size="small" sx={{ transform: archivedOpen ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 160ms ease' }}><ExpandMoreIcon /></IconButton></Box><Collapse in={archivedOpen} timeout="auto" unmountOnExit><Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(2, minmax(0, 1fr))', xl: 'repeat(3, minmax(0, 1fr))' }, gap: { xs: 1.25, md: 2 }, mt: 2 }}>{archivedTrips.map((trip) => renderTripCard(trip))}</Box></Collapse></CardContent></Card>}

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
                      <Typography variant="h6">Older settled trips</Typography>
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
                <Typography variant="h5" sx={{ fontWeight: 600 }}>Your trip workspace starts here</Typography>
                <Typography color="text.secondary" sx={{ mt: 1 }}>
                  PuraTrip keeps your group plans, money, memories, and updates together from the first idea to the journey home.
                </Typography>
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} justifyContent="center" sx={{ mt: 2.5 }}>
                  {isEnabled('createTrip') && <Button variant="contained" startIcon={<AddIcon />} onClick={() => navigate('/create-trip')}>Create your first trip</Button>}
                  {isEnabled('invites') && <Button variant="outlined" onClick={() => setFeedback('Ask the organiser to send you a PuraTrip invite link, then open it here.')}>Join with an invite link</Button>}
                </Stack>
              </Box>
              <Box sx={{ mt: { xs: 3.5, md: 4.5 }, display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(2, minmax(0, 1fr))' }, columnGap: 3, borderTop: 1, borderColor: 'divider' }}>
                {[
                  { icon: <TripIcon />, title: 'Plan the trip', text: 'Organise itinerary items, activities, places, and important dates.' },
                  { icon: <MoneyIcon />, title: 'Split expenses', text: 'Record shared costs, see who owes whom, and keep settlements clear.' },
                  { icon: <GroupsIcon />, title: 'Coordinate together', text: 'Invite your group, manage members, and keep everyone aligned.' },
                  { icon: <ChatIcon />, title: 'Stay in touch', text: 'Share updates and trip conversations in one shared workspace.' },
                  { icon: <PhotoIcon />, title: 'Save memories', text: 'Upload and organise photos, videos, and trip documents.' },
                  { icon: <CheckCircleIcon />, title: 'Track what matters', text: 'Manage checklists, payments, reminders, and trip progress.' },
                ].map((feature) => (
                  <Stack key={feature.title} direction="row" spacing={1.5} sx={{ py: 2, borderBottom: 1, borderColor: 'divider' }}>
                      <Avatar sx={{ bgcolor: (theme) => alpha(theme.palette.primary.main, 0.12), color: 'primary.main', width: 40, height: 40 }}>
                        {feature.icon}
                      </Avatar>
                      <Box><Typography sx={{ fontWeight: 600 }}>{feature.title}</Typography>
                      <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>{feature.text}</Typography></Box>
                  </Stack>
                ))}
              </Box>
            </CardContent>
          </Card>
        )}
        <Box sx={{ mt: 3, mb: { xs: 8, md: 5 } }}><AndroidDownload compact /></Box>
      </Container>
      {isEnabled('finances') && <Fab color="primary" variant="extended" aria-label="Add an expense" onClick={() => { setExpenseTripId(currentTrips[0]?.id || trips[0]?.id || ''); setExpensePickerOpen(true); }} sx={{ position: 'fixed', right: { xs: 16, sm: 28 }, bottom: 'calc(var(--app-fixed-bottom-raised) + 16px)', zIndex: (theme) => theme.zIndex.speedDial, boxShadow: 2, minHeight: 56, px: 2.5, borderRadius: 999, fontSize: '0.95rem', fontWeight: 600 }}><MoneyIcon sx={{ mr: 1 }} />Add expense</Fab>}
      <ResponsiveFormDialog
        open={expensePickerOpen}
        onClose={() => setExpensePickerOpen(false)}
        title="Add an expense"
        maxWidth="xs"
        actions={<><Button onClick={() => setExpensePickerOpen(false)}>Cancel</Button><Button variant="contained" startIcon={<MoneyIcon />} disabled={!expenseTripId} onClick={() => { setExpensePickerOpen(false); navigate(`/trip/${expenseTripId}?addExpense=1`); }}>Enter expense details</Button></>}
      >
        <Stack spacing={2}>
          <Box>
            <Typography sx={{ fontWeight: 600 }}>Record a shared trip cost</Typography>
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
