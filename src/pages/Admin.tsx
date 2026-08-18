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
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Stack,
  TextField,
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
  Send as SendIcon,
  Visibility as VisibilityIcon,
  VideoLibrary as VideoIcon,
  EventAvailable as EventAvailableIcon,
} from '@mui/icons-material';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { collection, doc, getDocs, limit, orderBy, query, Timestamp, updateDoc } from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { useNavigate } from 'react-router-dom';
import Header from '../components/Header';
import { auth, db, firebaseApp } from '../firebase/config';
import { UploadManager } from '../services/UploadManager';
import { isAdminEmail } from '../utils/admin';

type FirestoreRecord = Record<string, unknown>;
type DateLike = Date | string | number | { toDate?: () => Date; toMillis?: () => number; seconds?: number } | null | undefined;

const TRIP_ACTIVITY_DATE_FIELDS = [
  { collectionName: 'expenses', field: 'timestamp' },
  { collectionName: 'payments', field: 'timestamp' },
  { collectionName: 'photos', field: 'uploadedAt' },
  { collectionName: 'documents', field: 'uploadedAt' },
  { collectionName: 'messages', field: 'timestamp' },
  { collectionName: 'locations', field: 'updatedAt' },
] as const;
const TRIP_CREATED_DATE_FIELDS = ['createdAtMillis', 'createdAt'] as const;
const LEGACY_TRIP_DATE_FIELDS = ['createdDate', 'createddate', 'created', 'timestamp'] as const;

const isValidEmailAddress = (email: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

const getDateTime = (value: DateLike): number => {
  if (!value) return 0;
  if (typeof value === 'number') return value;
  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  if (value instanceof Date) return value.getTime();
  if (value.toMillis) return value.toMillis();
  if (value.toDate) return value.toDate().getTime();
  if (value.seconds) return value.seconds * 1000;
  return 0;
};

const hasStoredCreatedDate = (trip: FirestoreRecord) => (
  TRIP_CREATED_DATE_FIELDS.some((field) => getDateTime(trip[field] as DateLike))
);

const getLegacyTripDateTime = (trip: FirestoreRecord): number => {
  const legacyTimes = LEGACY_TRIP_DATE_FIELDS
    .map((field) => getDateTime(trip[field] as DateLike))
    .filter((dateTime) => dateTime > 0);

  return legacyTimes.length ? Math.min(...legacyTimes) : 0;
};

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

const getEarliestTripActivityTime = async (tripId: string): Promise<number> => {
  const activityTimes = await Promise.all(TRIP_ACTIVITY_DATE_FIELDS.map(async ({ collectionName, field }) => {
    try {
      const activitySnapshot = await getDocs(query(
        collection(db, 'trips', tripId, collectionName),
        orderBy(field, 'asc'),
        limit(1)
      ));
      const activityTime = getDateTime(activitySnapshot.docs[0]?.data()?.[field] as DateLike);
      if (activityTime > 0) {
        console.info(`[Trip created date backfill] Found ${collectionName}.${field}`, {
          tripId,
          createdAt: new Date(activityTime).toISOString(),
        });
      }
      return activityTime;
    } catch (error) {
      console.warn(`[Trip created date backfill] Could not read ${collectionName}.${field}`, { tripId, error });
      return 0;
    }
  }));

  const datedActivities = activityTimes.filter((activityTime) => activityTime > 0);
  return datedActivities.length ? Math.min(...datedActivities) : 0;
};

const getBackfilledTripCreatedTime = async (tripId: string, trip: FirestoreRecord): Promise<number> => {
  const legacyTripDateTime = getLegacyTripDateTime(trip);
  if (legacyTripDateTime) {
    console.info(`[Trip created date backfill] Found legacy trip date: ${String(trip.name || tripId)}`, {
      tripId,
      createdAt: new Date(legacyTripDateTime).toISOString(),
    });
  }

  const earliestActivityAt = await getEarliestTripActivityTime(tripId);
  const candidates = [legacyTripDateTime, earliestActivityAt].filter((dateTime) => dateTime > 0);
  return candidates.length ? Math.min(...candidates) : 0;
};

const Admin: React.FC = () => {
  const navigate = useNavigate();
  const [user, setUser] = useState<User | null>(null);
  const [checkingAccess, setCheckingAccess] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loadingData, setLoadingData] = useState(false);
  const [trips, setTrips] = useState<AdminTripData[]>([]);
  const [users, setUsers] = useState<FirestoreRecord[]>([]);
  const [error, setError] = useState('');
  const [broadcastOpen, setBroadcastOpen] = useState(false);
  const [broadcastSubject, setBroadcastSubject] = useState('');
  const [broadcastBody, setBroadcastBody] = useState('');
  const [broadcastTestMode, setBroadcastTestMode] = useState(false);
  const [broadcastTestRecipients, setBroadcastTestRecipients] = useState('');
  const [broadcastSending, setBroadcastSending] = useState(false);
  const [broadcastMessage, setBroadcastMessage] = useState('');
  const [broadcastError, setBroadcastError] = useState('');
  const [videoThumbnailRebuildRunning, setVideoThumbnailRebuildRunning] = useState(false);
  const [videoThumbnailRebuildMessage, setVideoThumbnailRebuildMessage] = useState('');
  const [videoThumbnailRebuildError, setVideoThumbnailRebuildError] = useState('');
  const [tripDateBackfillRunning, setTripDateBackfillRunning] = useState(false);
  const [tripDateBackfillMessage, setTripDateBackfillMessage] = useState('');
  const [tripDateBackfillError, setTripDateBackfillError] = useState('');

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

  const handleSendBroadcast = async () => {
    setBroadcastError('');
    setBroadcastMessage('');

    const bodyText = broadcastBody.trim();
    if (!broadcastSubject.trim()) {
      setBroadcastError('Subject is required.');
      return;
    }

    if (!bodyText) {
      setBroadcastError('Message body is required.');
      return;
    }

    const testRecipients = broadcastTestRecipients
      .split(/[\s,;]+/)
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean);

    if (broadcastTestMode && testRecipients.length === 0) {
      setBroadcastError('Enter at least one test recipient email address.');
      return;
    }

    if (broadcastTestMode) {
      const invalidRecipients = testRecipients.filter((email) => !isValidEmailAddress(email));
      if (invalidRecipients.length > 0) {
        setBroadcastError(`Check these email addresses: ${invalidRecipients.join(', ')}`);
        return;
      }
    }

    try {
      setBroadcastSending(true);
      const functions = getFunctions(firebaseApp);
      const sendBroadcast = httpsCallable(functions, 'sendAdminBroadcastEmail');
      const result = await sendBroadcast({
        subject: broadcastSubject.trim(),
        htmlBody: bodyText,
        testRecipients: broadcastTestMode ? testRecipients : [],
      });
      const data = result.data as { sent?: number; failed?: number; total?: number; mode?: string };
      const modeLabel = data.mode === 'test' ? 'Test email' : 'Email broadcast';
      setBroadcastMessage(`${modeLabel} complete. Sent ${data.sent || 0} of ${data.total || 0}. Failed: ${data.failed || 0}.`);
      setBroadcastSubject('');
      setBroadcastBody('');
      setBroadcastTestRecipients('');
    } catch (err) {
      setBroadcastError((err as Error).message || 'Could not send broadcast email.');
    } finally {
      setBroadcastSending(false);
    }
  };

  const handleRebuildVideoThumbnails = async () => {
    const confirmRebuild = window.confirm('Build thumbnails only for videos with missing or outdated thumbnail metadata?');
    if (!confirmRebuild) return;

    setVideoThumbnailRebuildRunning(true);
    setVideoThumbnailRebuildMessage('Scanning trips for videos...');
    setVideoThumbnailRebuildError('');

    let totalVideos = 0;
    let rebuilt = 0;
    let failed = 0;

    try {
      const tripsSnapshot = await getDocs(collection(db, 'trips'));
      const { VIDEO_THUMBNAIL_VERSION } = await import('../services/UploadManager');
      const videoItems: Array<{ tripId: string; media: FirestoreRecord & { id: string; url: string; type: string; name?: string; storagePath?: string; thumbnailUrl?: string; thumbnailVersion?: number } }> = [];

      for (const tripDoc of tripsSnapshot.docs) {
        const photosSnapshot = await getDocs(collection(db, 'trips', tripDoc.id, 'photos'));
        photosSnapshot.docs.forEach((photoDoc) => {
          const media = { id: photoDoc.id, ...photoDoc.data() } as FirestoreRecord & { id: string; url: string; type: string; name?: string; storagePath?: string; thumbnailUrl?: string; thumbnailVersion?: number };
          const needsThumbnail = !media.thumbnailUrl || media.thumbnailVersion !== VIDEO_THUMBNAIL_VERSION;
          if (media.type === 'video' && typeof media.url === 'string' && media.url && needsThumbnail) {
            videoItems.push({ tripId: tripDoc.id, media });
          }
        });
      }

      totalVideos = videoItems.length;
      if (totalVideos === 0) {
        setVideoThumbnailRebuildMessage('No videos need thumbnail rebuild.');
        return;
      }

      for (const item of videoItems) {
        setVideoThumbnailRebuildMessage(`Rebuilding video thumbnails ${rebuilt + failed + 1}/${totalVideos}...`);
        try {
          await UploadManager.createThumbnailForExistingMedia(item.tripId, {
            id: item.media.id,
            url: item.media.url,
            type: item.media.type,
            name: item.media.name,
            storagePath: item.media.storagePath,
            thumbnailUrl: item.media.thumbnailUrl,
            thumbnailVersion: item.media.thumbnailVersion,
          });
          rebuilt++;
        } catch (error) {
          failed++;
          console.warn('Failed to rebuild video thumbnail', item.tripId, item.media.id, error);
        }
      }

      setVideoThumbnailRebuildMessage(`Video thumbnail rebuild complete. Rebuilt ${rebuilt}/${totalVideos}. Failed: ${failed}.`);
    } catch (err) {
      setVideoThumbnailRebuildError((err as Error).message || 'Could not rebuild video thumbnails.');
    } finally {
      setVideoThumbnailRebuildRunning(false);
    }
  };

  const handleBackfillTripCreatedDates = async () => {
    const confirmBackfill = window.confirm('Backfill created dates for all trips missing createdAt and createdAtMillis?');
    if (!confirmBackfill) return;

    setTripDateBackfillRunning(true);
    setTripDateBackfillMessage('Scanning all trips for missing created dates...');
    setTripDateBackfillError('');

    let checked = 0;
    let updated = 0;
    let skippedAlreadyDated = 0;
    let skippedNoDate = 0;
    let failed = 0;
    const updatedTripDates = new Map<string, number>();

    try {
      const tripsSnapshot = await getDocs(collection(db, 'trips'));
      const totalTrips = tripsSnapshot.docs.length;
      console.info(`[Trip created date backfill] Admin started for ${totalTrips} trip(s).`);

      for (const tripDoc of tripsSnapshot.docs) {
        checked++;
        const trip: FirestoreRecord = { id: tripDoc.id, ...tripDoc.data() };
        const tripName = String(trip.name || tripDoc.id);
        setTripDateBackfillMessage(`Checking trip ${checked}/${totalTrips}: ${tripName}`);

        if (hasStoredCreatedDate(trip)) {
          skippedAlreadyDated++;
          console.info(`[Trip created date backfill] Skipped, already has created date: ${tripName}`, { tripId: tripDoc.id });
          continue;
        }

        try {
          console.info(`[Trip created date backfill] Started: ${tripName}`, { tripId: tripDoc.id });
          const createdAt = await getBackfilledTripCreatedTime(tripDoc.id, trip);

          if (!createdAt) {
            skippedNoDate++;
            console.info(`[Trip created date backfill] Skipped, no usable date found: ${tripName}`, { tripId: tripDoc.id });
            continue;
          }

          await updateDoc(doc(db, 'trips', tripDoc.id), {
            createdAtMillis: createdAt,
            createdAt: Timestamp.fromMillis(createdAt),
            createdAtBackfilled: true,
            createdAtBackfillSource: 'legacy-or-earliest-trip-activity',
          });

          updated++;
          updatedTripDates.set(tripDoc.id, createdAt);
          console.info(`[Trip created date backfill] Completed: ${tripName}`, {
            tripId: tripDoc.id,
            createdAt: new Date(createdAt).toISOString(),
          });
        } catch (error) {
          failed++;
          console.error('[Trip created date backfill] Failed:', tripName, { tripId: tripDoc.id, error });
        }
      }

      if (updatedTripDates.size > 0) {
        setTrips((currentTrips) => currentTrips.map((tripData) => {
          const createdAt = updatedTripDates.get(tripData.id);
          if (!createdAt) return tripData;

          return {
            ...tripData,
            trip: {
              ...tripData.trip,
              createdAtMillis: createdAt,
              createdAt: Timestamp.fromMillis(createdAt),
              createdAtBackfilled: true,
              createdAtBackfillSource: 'legacy-or-earliest-trip-activity',
            },
          };
        }));
      }

      setTripDateBackfillMessage(`Trip date backfill complete. Checked ${checked}. Updated ${updated}. Already dated ${skippedAlreadyDated}. No usable date ${skippedNoDate}. Failed ${failed}.`);
    } catch (err) {
      setTripDateBackfillError((err as Error).message || 'Could not backfill trip created dates.');
    } finally {
      setTripDateBackfillRunning(false);
    }
  };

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
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ width: { xs: '100%', md: 'auto' } }}>
            <Button variant="contained" startIcon={<SendIcon />} onClick={() => setBroadcastOpen(true)}>
              Email All Users
            </Button>
            <Button
              variant="outlined"
              startIcon={<VideoIcon />}
              onClick={handleRebuildVideoThumbnails}
              disabled={videoThumbnailRebuildRunning}
            >
              {videoThumbnailRebuildRunning ? 'Rebuilding...' : 'Rebuild Video Thumbnails'}
            </Button>
            <Button
              variant="outlined"
              startIcon={<EventAvailableIcon />}
              onClick={handleBackfillTripCreatedDates}
              disabled={tripDateBackfillRunning}
            >
              {tripDateBackfillRunning ? 'Backfilling...' : 'Backfill Trip Dates'}
            </Button>
            <Button variant="outlined" onClick={() => window.location.reload()}>
              Refresh
            </Button>
          </Stack>
        </Stack>

        {error && <Alert severity="error" sx={{ mb: 3 }}>{error}</Alert>}
        {videoThumbnailRebuildError && <Alert severity="error" sx={{ mb: 3 }}>{videoThumbnailRebuildError}</Alert>}
        {videoThumbnailRebuildMessage && <Alert severity="info" sx={{ mb: 3 }}>{videoThumbnailRebuildMessage}</Alert>}
        {tripDateBackfillError && <Alert severity="error" sx={{ mb: 3 }}>{tripDateBackfillError}</Alert>}
        {tripDateBackfillMessage && <Alert severity="info" sx={{ mb: 3 }}>{tripDateBackfillMessage}</Alert>}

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

      <Dialog open={broadcastOpen} onClose={() => !broadcastSending && setBroadcastOpen(false)} fullWidth maxWidth="md">
        <DialogTitle>Email All Users</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2}>
            {broadcastError && <Alert severity="error">{broadcastError}</Alert>}
            {broadcastMessage && <Alert severity="success">{broadcastMessage}</Alert>}
            <TextField
              label="Subject"
              value={broadcastSubject}
              onChange={(event) => setBroadcastSubject(event.target.value)}
              fullWidth
              required
              helperText="Email subject lines are plain text."
            />
            <Box>
              <Button
                variant={broadcastTestMode ? 'contained' : 'outlined'}
                aria-pressed={broadcastTestMode}
                onClick={() => {
                  setBroadcastTestMode((current) => !current);
                  setBroadcastError('');
                  setBroadcastMessage('');
                }}
              >
                {broadcastTestMode ? 'Test Mode On' : 'Test Send'}
              </Button>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
                Test mode sends only to the email addresses you enter below. Turn it off to send to all users.
              </Typography>
            </Box>
            {broadcastTestMode && (
              <TextField
                label="Test recipient email addresses"
                value={broadcastTestRecipients}
                onChange={(event) => setBroadcastTestRecipients(event.target.value)}
                fullWidth
                multiline
                minRows={2}
                helperText="Separate multiple email addresses with commas, spaces, semicolons, or new lines."
              />
            )}
            <TextField
              label="Message"
              value={broadcastBody}
              onChange={(event) => setBroadcastBody(event.target.value)}
              fullWidth
              multiline
              minRows={10}
              required
              helperText="Sent as entered in one message box. Line breaks are preserved."
            />
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={() => setBroadcastOpen(false)} disabled={broadcastSending}>
            Close
          </Button>
          <Button variant="contained" startIcon={<SendIcon />} onClick={handleSendBroadcast} disabled={broadcastSending}>
            {broadcastSending ? 'Sending...' : broadcastTestMode ? 'Send Test' : 'Submit and Send'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default Admin;
