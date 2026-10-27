import React, { lazy, Suspense, useEffect, useMemo, useState } from 'react';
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
  Collapse,
  Container,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Stack,
  TextField,
  Typography,
  Avatar,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TableSortLabel,
  FormControl,
  InputLabel,
  MenuItem,
  Select,
  Switch,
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
  EventAvailable as EventAvailableIcon,
  BarChart as AnalyticsIcon,
} from '@mui/icons-material';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { addDoc, collection, deleteDoc, doc, getDocs, limit, orderBy, query, Timestamp, updateDoc, writeBatch } from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { useNavigate } from 'react-router-dom';
import Header from '../components/Header';
import { auth, db, firebaseApp } from '../firebase/config';
import { UploadManager } from '../services/UploadManager';
import { isAdminEmail } from '../utils/admin';
import { getAdminAnalytics } from '../utils/analytics';
import { CURRENT_RELEASE } from '../config/releaseNotes';
import { calculateBalances, calculateSettlementSuggestions } from '../utils/tripUtils';
import { FEATURE_FLAG_LABELS, useFeatureFlags, type FeatureFlagKey } from '../contexts/FeatureFlagContext';

const OperationalEventsPanel = lazy(() => import('../components/admin/OperationalEventsPanel'));
const PrivacyRequestsPanel = lazy(() => import('../components/admin/PrivacyRequestsPanel'));

const FeatureFlagsPanel: React.FC = () => {
  const { flags, setFlag, resetFlags, error } = useFeatureFlags();
  return <Card sx={{ mb: 3 }}><CardContent><Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ xs: 'flex-start', sm: 'center' }} gap={1} sx={{ mb: 1 }}><Box><Typography variant="h5">Feature flags</Typography><Typography variant="body2" color="text.secondary">Changes are shared globally across clients. Firestore Rules were left unchanged.</Typography></Box><Button size="small" onClick={() => void resetFlags()}>Reset all</Button></Stack>{error && <Alert severity="error" sx={{ mb: 1 }}>{error}</Alert>}<Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(3, 1fr)' } }}>{(Object.keys(FEATURE_FLAG_LABELS) as FeatureFlagKey[]).map((key) => <Stack key={key} direction="row" alignItems="center" justifyContent="space-between" sx={{ px: 1, py: 0.5 }}><Typography>{FEATURE_FLAG_LABELS[key]}</Typography><Switch checked={flags[key]} onChange={(_, checked) => void setFlag(key, checked)} inputProps={{ 'aria-label': FEATURE_FLAG_LABELS[key] }} /></Stack>)}</Box></CardContent></Card>;
};

type FirestoreRecord = Record<string, unknown>;
type DateLike = Date | string | number | { toDate?: () => Date; toMillis?: () => number; seconds?: number } | null | undefined;
type AdminAnalytics = Awaited<ReturnType<typeof getAdminAnalytics>>;

const UserActivityPanel: React.FC<{ analytics: AdminAnalytics; users: FirestoreRecord[] }> = ({ analytics, users }) => {
  const rows = users.map((userRow) => { const uid = String(userRow.id || ''); const stats = analytics.byUser?.[uid] || { interactions: 0, logins: 0, lastInteractionAt: null }; return { userRow, stats }; }).filter(({ stats }) => stats.interactions > 0 || stats.logins > 0).sort((a, b) => (b.stats.lastInteractionAt || 0) - (a.stats.lastInteractionAt || 0));
  return <Accordion disableGutters><AccordionSummary expandIcon={<ExpandMoreIcon />}><Typography variant="h5">User activity & onboarding</Typography></AccordionSummary><AccordionDetails><Typography color="text.secondary" sx={{ mb: 2 }}>Recently active or newly onboarded users, with per-user login and interaction counts.</Typography><TableContainer sx={{ maxHeight: 480 }}><Table size="small"><TableHead><TableRow><TableCell>User</TableCell><TableCell>Joined</TableCell><TableCell>Last interaction</TableCell><TableCell>Logins</TableCell><TableCell>Interactions</TableCell><TableCell>Onboarding</TableCell></TableRow></TableHead><TableBody>{rows.map(({ userRow, stats }) => { const name = String(userRow.name || userRow.displayName || userRow.email || userRow.id); const onboarded = Boolean(userRow.phoneLinked && (userRow.name || userRow.displayName)); return <TableRow key={String(userRow.id)}><TableCell><Typography fontWeight={700}>{name}</Typography><Typography variant="caption" color="text.secondary">{String(userRow.email || userRow.id)}</Typography></TableCell><TableCell>{formatAdminDate(userRow.createdAt || userRow.createdAtMillis)}</TableCell><TableCell>{formatAdminDate(stats.lastInteractionAt || userRow.lastLoginAt)}</TableCell><TableCell>{stats.logins}</TableCell><TableCell>{stats.interactions}</TableCell><TableCell><Chip size="small" color={onboarded ? 'success' : 'warning'} label={onboarded ? 'Onboarded' : 'In progress'} /></TableCell></TableRow>; })}</TableBody></Table></TableContainer>{rows.length === 0 && <Alert severity="info" sx={{ mt: 2 }}>No user activity has been recorded for this period.</Alert>}</AccordionDetails></Accordion>;
};

const AnalyticsPeriodPanel: React.FC<{ analytics: AdminAnalytics }> = ({ analytics }) => {
  const [period, setPeriod] = useState<'day' | 'week' | 'month'>('day');
  const [open, setOpen] = useState(true);
  const buckets = useMemo(() => {
    const grouped: Record<string, number> = {};
    Object.entries(analytics.byDay || {}).forEach(([date, count]) => {
      const parsed = new Date(`${date}T00:00:00`);
      if (Number.isNaN(parsed.getTime())) return;
      let key = date;
      if (period === 'month') key = date.slice(0, 7);
      if (period === 'week') { const start = new Date(parsed); const day = start.getDay() || 7; start.setDate(start.getDate() - day + 1); key = start.toISOString().slice(0, 10); }
      grouped[key] = (grouped[key] || 0) + count;
    });
    return Object.entries(grouped).sort(([a], [b]) => b.localeCompare(a)).slice(0, 12);
  }, [analytics.byDay, period]);
  const onboarding = Object.entries(analytics.byEvent || {}).filter(([name]) => /login|signup|sign.?up|onboard|create.?trip|invite|join/i.test(name)).sort(([, a], [, b]) => b - a);
  const maxCount = Math.max(1, ...buckets.map(([, count]) => count));
  return <Card><CardContent><Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ xs: 'flex-start', sm: 'center' }} gap={1} onClick={() => setOpen((value) => !value)} sx={{ cursor: 'pointer' }} role="button" tabIndex={0}><Box><Typography variant="h5" component="h2">User interactions & onboarding</Typography><Typography color="text.secondary">Newest periods first · privacy-safe activity totals.</Typography></Box><FormControl size="small" sx={{ minWidth: 140 }} onClick={(event) => event.stopPropagation()}><InputLabel id="analytics-period-label">Period</InputLabel><Select labelId="analytics-period-label" label="Period" value={period} onChange={(event) => setPeriod(event.target.value as 'day' | 'week' | 'month')}><MenuItem value="day">By day</MenuItem><MenuItem value="week">By week</MenuItem><MenuItem value="month">By month</MenuItem></Select></FormControl></Stack><Collapse in={open} timeout="auto" unmountOnExit><Box sx={{ mt: 2, p: { xs: 1.5, md: 2 }, borderRadius: 2, bgcolor: 'action.hover' }}><Typography variant="subtitle2" color="text.secondary" sx={{ mb: 1 }}>Interaction trend</Typography><Stack direction="row" spacing={{ xs: 0.5, sm: 1 }} alignItems="flex-end" sx={{ height: 190, overflowX: 'auto' }}>{buckets.map(([label, count]) => <Box key={label} sx={{ minWidth: { xs: 44, sm: 64 }, height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', alignItems: 'center', gap: 0.5 }}><Typography variant="caption" fontWeight={700}>{count}</Typography><Box sx={{ width: '60%', minHeight: 6, height: `${Math.max(4, (count / maxCount) * 130)}px`, borderRadius: '6px 6px 2px 2px', bgcolor: 'primary.main' }} /><Typography variant="caption" color="text.secondary" sx={{ whiteSpace: 'nowrap', transform: 'rotate(-35deg)', transformOrigin: 'top center', mt: 1 }}>{period === 'month' ? label : label.slice(5)}</Typography></Box>)}</Stack></Box><Divider sx={{ my: 2 }} /><Typography variant="h6">Onboarding-related events</Typography>{onboarding.length ? <Stack spacing={0.75} sx={{ mt: 1 }}>{onboarding.map(([name, count]) => <Stack key={name} direction="row" justifyContent="space-between" sx={{ borderBottom: 1, borderColor: 'divider', py: 0.5 }}><Typography>{name}</Typography><Typography fontWeight={700}>{count}</Typography></Stack>)}</Stack> : <Typography color="text.secondary" sx={{ mt: 1 }}>No onboarding events recorded yet.</Typography>}</Collapse></CardContent></Card>;
};
type UserSortKey = 'name' | 'email' | 'phone' | 'joined' | 'active' | 'loginCount' | 'onboarding' | 'notifications';
type MediaThumbnailQueueItem = {
  tripId: string;
  tripName: string;
  media: FirestoreRecord & { id: string; url: string; type: string; name?: string; storagePath?: string; thumbnailUrl?: string; thumbnailVersion?: number };
  status: 'pending' | 'retrying' | 'rebuilt' | 'failed';
};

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

const escapeEmailHtml = (value: string): string => value
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#039;');

const releaseNotesEmailBody = [
  `<p style="margin:0 0 20px;font-size:15px;line-height:24px;color:#475569;">${escapeEmailHtml(CURRENT_RELEASE.subtitle)}</p>`,
  `<h2 style="margin:20px 0 8px;font-size:19px;line-height:25px;color:#0f172a;">Highlights</h2>`,
  `<ul style="list-style-type:disc;margin:0 0 16px;padding-left:22px;">${CURRENT_RELEASE.highlights.map((item) => `<li style="list-style-type:disc;margin:0 0 8px;">${escapeEmailHtml(item)}</li>`).join('')}</ul>`,
  ...CURRENT_RELEASE.sections.map((section) => `<h2 style="margin:22px 0 8px;font-size:19px;line-height:25px;color:#0f172a;">${escapeEmailHtml(section.title)}</h2><ul style="list-style-type:disc;margin:0 0 16px;padding-left:22px;">${section.items.map((item) => `<li style="list-style-type:disc;margin:0 0 8px;">${escapeEmailHtml(item)}</li>`).join('')}</ul>`),
].join('');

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

const formatAdminDate = (value: unknown) => {
  const time = getDateTime(value as DateLike);
  return time ? new Date(time).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '—';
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
      return activityTime;
    } catch (error) {
      console.error(`[Trip created date backfill] Could not read ${collectionName}.${field}`, { tripId, error });
      return 0;
    }
  }));

  const datedActivities = activityTimes.filter((activityTime) => activityTime > 0);
  return datedActivities.length ? Math.min(...datedActivities) : 0;
};

const getBackfilledTripCreatedTime = async (tripId: string, trip: FirestoreRecord): Promise<number> => {
  const legacyTripDateTime = getLegacyTripDateTime(trip);
  const earliestActivityAt = await getEarliestTripActivityTime(tripId);
  const candidates = [legacyTripDateTime, earliestActivityAt].filter((dateTime) => dateTime > 0);
  return candidates.length ? Math.min(...candidates) : 0;
};

const Admin: React.FC = () => {
  const navigate = useNavigate();
  const [user, setUser] = useState<User | null>(null);
  const [checkingAccess, setCheckingAccess] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [trips, setTrips] = useState<AdminTripData[]>([]);
  const [users, setUsers] = useState<FirestoreRecord[]>([]);
  const [error, setError] = useState('');
  const [broadcastOpen, setBroadcastOpen] = useState(false);
  const [broadcastTestMode, setBroadcastTestMode] = useState(false);
  const [broadcastSending, setBroadcastSending] = useState(false);
  const [broadcastMessage, setBroadcastMessage] = useState('');
  const [broadcastError, setBroadcastError] = useState('');
  const [releaseNotificationSending, setReleaseNotificationSending] = useState(false);
  const [releaseNotificationMessage, setReleaseNotificationMessage] = useState('');
  const [announcementOpen, setAnnouncementOpen] = useState(false);
  const [announcementTitle, setAnnouncementTitle] = useState('');
  const [announcementBody, setAnnouncementBody] = useState('');
  const [announcementSending, setAnnouncementSending] = useState(false);
  const [announcementMessage, setAnnouncementMessage] = useState('');
  const [mediaThumbnailRebuildRunning, setMediaThumbnailRebuildRunning] = useState(false);
  const [mediaThumbnailQueue, setMediaThumbnailQueue] = useState<MediaThumbnailQueueItem[]>([]);
  const [mediaThumbnailRebuildMessage, setMediaThumbnailRebuildMessage] = useState('');
  const [mediaThumbnailRebuildError, setMediaThumbnailRebuildError] = useState('');
  const [tripDateBackfillRunning, setTripDateBackfillRunning] = useState(false);
  const [tripDateBackfillMessage, setTripDateBackfillMessage] = useState('');
  const [tripDateBackfillError, setTripDateBackfillError] = useState('');
  const [balanceRebuildRunning, setBalanceRebuildRunning] = useState(false);
  const [balanceRebuildMessage, setBalanceRebuildMessage] = useState('');
  const [balanceRebuildError, setBalanceRebuildError] = useState('');
  const [analytics, setAnalytics] = useState<AdminAnalytics | null>(null);
  const [analyticsError, setAnalyticsError] = useState('');
  const [analyticsOpen, setAnalyticsOpen] = useState(true);
  const [selectedUser, setSelectedUser] = useState<FirestoreRecord | null>(null);
  const [userSort, setUserSort] = useState<{ key: UserSortKey; direction: 'asc' | 'desc' }>({ key: 'name', direction: 'asc' });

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
        setError('');

        const [tripsSnapshot, usersResponse] = await Promise.all([
          getDocs(collection(db, 'trips')),
          httpsCallable(getFunctions(), 'getAdminUserProfiles')({}),
        ]);
        const userRows = (usersResponse.data as { users: FirestoreRecord[] }).users;
        setUsers(userRows);

        void getAdminAnalytics(30).then((result) => {
          setAnalytics(result);
          setAnalyticsError('');
        }).catch((analyticsError) => {
          console.error('Could not load app analytics', analyticsError);
          setAnalytics(null);
          setAnalyticsError('Analytics are unavailable. Deploy the updated Firebase Functions, then refresh this page.');
        });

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

        setTrips(tripRows);
      } catch (err) {
        setError((err as Error).message || 'Could not load admin data.');
      }
    };

    loadAdminData();
  }, [isAdmin]);

  const sortedUsers = useMemo(() => {
    const getSortValue = (userRow: FirestoreRecord, key: UserSortKey): string | number => {
      if (key === 'name') return String(userRow.name || userRow.displayName || '').toLowerCase();
      if (key === 'email') return String(userRow.email || userRow.id || '').toLowerCase();
      if (key === 'phone') return String(userRow.phoneNumber || userRow.mobileNumber || '').toLowerCase();
      if (key === 'joined') return getDateTime((userRow.createdAt || userRow.createdAtMillis) as DateLike);
      if (key === 'active') return getDateTime((userRow.lastLoginAt || userRow.lastActiveAt) as DateLike);
      if (key === 'loginCount') return Number(userRow.loginCount || 0);
      if (key === 'onboarding') return userRow.phoneLinked && (userRow.name || userRow.displayName) ? 1 : 0;
      const preferences = userRow.notificationPreferences || userRow.notifications;
      return preferences && typeof preferences === 'object' ? Object.values(preferences as Record<string, unknown>).filter(Boolean).length : -1;
    };
    return [...users].sort((left, right) => {
      const leftValue = getSortValue(left, userSort.key);
      const rightValue = getSortValue(right, userSort.key);
      const comparison = typeof leftValue === 'number' && typeof rightValue === 'number'
        ? leftValue - rightValue
        : String(leftValue).localeCompare(String(rightValue), undefined, { sensitivity: 'base' });
      return userSort.direction === 'asc' ? comparison : -comparison;
    });
  }, [users, userSort]);

  const handleUserSort = (key: UserSortKey) => {
    setUserSort((current) => current.key === key
      ? { key, direction: current.direction === 'asc' ? 'desc' : 'asc' }
      : { key, direction: 'asc' });
  };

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

    try {
      setBroadcastSending(true);
      const functions = getFunctions(firebaseApp);
      const sendBroadcast = httpsCallable(functions, 'sendAdminBroadcastEmail', { timeout: 540000 });
      const result = await sendBroadcast({
        subject: CURRENT_RELEASE.title,
        htmlBody: releaseNotesEmailBody,
        testMode: broadcastTestMode,
      });
      const data = result.data as { sent?: number; failed?: number; total?: number; mode?: string };
      const modeLabel = data.mode === 'test' ? 'Test email' : 'Email broadcast';
      setBroadcastMessage(`${modeLabel} complete. Sent ${data.sent || 0} of ${data.total || 0}. Failed: ${data.failed || 0}.`);
    } catch (err) {
      setBroadcastError((err as Error).message || 'Could not send broadcast email.');
    } finally {
      setBroadcastSending(false);
    }
  };

  const handleSendReleaseNotification = async () => {
    setReleaseNotificationSending(true); setReleaseNotificationMessage('');
    try {
      const sendReleaseNotification = httpsCallable(getFunctions(firebaseApp), 'sendReleasePushNotification');
      const result = await sendReleaseNotification({ version: CURRENT_RELEASE.id, title: 'PuraTrip has a new update', body: `${CURRENT_RELEASE.subtitle}. Open PuraTrip to see what changed.` });
      const data = result.data as { sent?: number; alreadySent?: boolean };
      setReleaseNotificationMessage(data.alreadySent ? 'This release notification was already sent.' : `Release notification sent to ${data.sent || 0} user(s).`);
    } catch (err) { setReleaseNotificationMessage((err as Error).message || 'Could not send release notification.'); }
    finally { setReleaseNotificationSending(false); }
  };

  const handleCreateAnnouncement = async (adminTest = false) => {
    const title = announcementTitle.trim();
    const body = announcementBody.trim();
    if (!title || !body) { setAnnouncementMessage('Title and message are required.'); return; }
    setAnnouncementSending(true); setAnnouncementMessage('');
    try {
      const announcementRef = await addDoc(collection(db, 'announcements'), {
        title, body, publishedAt: Timestamp.now(), createdAt: Timestamp.now(), createdBy: user?.email || '', audience: adminTest ? 'admins' : 'all',
      });
      if (!adminTest) {
        const logs = await getDocs(collection(db, 'announcementLogs'));
        for (const log of logs.docs) await deleteDoc(log.ref);
      }
      const recipientRows = adminTest ? (await getDocs(collection(db, 'admin'))).docs.map((row) => row.data()) : users;
      const emails = Array.from(new Set(recipientRows.map((row) => String(row.email || '').trim().toLowerCase()).filter(Boolean)));
      for (let start = 0; start < emails.length; start += 400) {
        const batch = writeBatch(db);
        emails.slice(start, start + 400).forEach((email) => batch.set(doc(collection(db, 'notifications')), {
          userEmail: email, tripId: '', type: 'announcement', title, message: body, read: false,
          announcementId: announcementRef.id, createdAt: Timestamp.now(),
        }));
        await batch.commit();
      }
      setAnnouncementMessage(`${adminTest ? 'Admin test sent to' : 'Published and notified'} ${emails.length} user(s).`);
      setAnnouncementTitle(''); setAnnouncementBody('');
    } catch (err) { setAnnouncementMessage((err as Error).message || 'Could not publish announcement.'); }
    finally { setAnnouncementSending(false); }
  };

  const scanMediaThumbnailQueue = async () => {
    const tripsSnapshot = await getDocs(collection(db, 'trips'));
    const { PHOTO_THUMBNAIL_VERSION, VIDEO_THUMBNAIL_VERSION } = await import('../services/UploadManager');
    const mediaItems: MediaThumbnailQueueItem[] = [];
    for (const tripDoc of tripsSnapshot.docs) {
      const photosSnapshot = await getDocs(collection(db, 'trips', tripDoc.id, 'photos'));
      photosSnapshot.docs.forEach((photoDoc) => {
        const media = { id: photoDoc.id, ...photoDoc.data() } as FirestoreRecord & { id: string; url: string; type: string; name?: string; storagePath?: string; thumbnailUrl?: string; thumbnailVersion?: number };
        const expectedVersion = media.type === 'video' ? VIDEO_THUMBNAIL_VERSION : PHOTO_THUMBNAIL_VERSION;
        if ((media.type === 'video' || media.type === 'photo') && typeof media.url === 'string' && media.url && (!media.thumbnailUrl || media.thumbnailVersion !== expectedVersion)) {
          mediaItems.push({ tripId: tripDoc.id, tripName: String(tripDoc.data().name || tripDoc.id), media, status: 'pending' });
        }
      });
    }
    setMediaThumbnailQueue(mediaItems);
    return mediaItems;
  };

  useEffect(() => {
    if (!isAdmin) return;
    void scanMediaThumbnailQueue().catch((scanError) => {
      setMediaThumbnailRebuildError((scanError as Error).message || 'Could not scan media thumbnails.');
    });
  }, [isAdmin]);

  const handleRebuildMediaThumbnails = async () => {
    const confirmRebuild = window.confirm('Build thumbnails for media with missing or outdated thumbnail metadata?');
    if (!confirmRebuild) return;

    setMediaThumbnailRebuildRunning(true);
    setMediaThumbnailRebuildMessage('Scanning trips for media...');
    setMediaThumbnailRebuildError('');

    let totalMedia = 0;
    let rebuilt = 0;
    let failed = 0;

    try {
      const mediaItems = await scanMediaThumbnailQueue();

      totalMedia = mediaItems.length;
      setMediaThumbnailQueue(mediaItems);
      if (totalMedia === 0) {
        setMediaThumbnailRebuildMessage('No media needs thumbnail rebuild.');
        return;
      }

      for (const item of mediaItems) {
        setMediaThumbnailRebuildMessage(`Rebuilding media thumbnails ${rebuilt + failed + 1}/${totalMedia}...`);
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
          setMediaThumbnailQueue((current) => current.map((queued) => queued.media.id === item.media.id ? { ...queued, status: 'rebuilt' } : queued));
        } catch (error) {
          try {
            await UploadManager.generateServerThumbnailForExistingMedia(item.tripId, {
              id: item.media.id,
              url: item.media.url,
              type: item.media.type,
              name: item.media.name,
              storagePath: item.media.storagePath,
              thumbnailUrl: item.media.thumbnailUrl,
              thumbnailVersion: item.media.thumbnailVersion,
            });
            rebuilt++;
            setMediaThumbnailQueue((current) => current.map((queued) => queued.media.id === item.media.id ? { ...queued, status: 'rebuilt' } : queued));
          } catch (serverError) {
            failed++;
            setMediaThumbnailQueue((current) => current.map((queued) => queued.media.id === item.media.id ? { ...queued, status: 'failed' } : queued));
            console.error('Failed to rebuild media thumbnail in browser and server', item.tripId, item.media.id, { error, serverError });
          }
        }
      }

      setMediaThumbnailRebuildMessage(`Media thumbnail rebuild complete. Rebuilt ${rebuilt}/${totalMedia}. Failed: ${failed}.`);
    } catch (err) {
      setMediaThumbnailRebuildError((err as Error).message || 'Could not rebuild media thumbnails.');
    } finally {
      setMediaThumbnailRebuildRunning(false);
    }
  };

  const handleRetryMediaThumbnail = async (item: MediaThumbnailQueueItem) => {
    setMediaThumbnailQueue((current) => current.map((queued) => queued.media.id === item.media.id ? { ...queued, status: 'retrying' } : queued));
    try {
      try {
        await UploadManager.createThumbnailForExistingMedia(item.tripId, item.media);
      } catch {
        await UploadManager.generateServerThumbnailForExistingMedia(item.tripId, item.media);
      }
      setMediaThumbnailQueue((current) => current.map((queued) => queued.media.id === item.media.id ? { ...queued, status: 'rebuilt' } : queued));
    } catch (error) {
      setMediaThumbnailQueue((current) => current.map((queued) => queued.media.id === item.media.id ? { ...queued, status: 'failed' } : queued));
      setMediaThumbnailRebuildError((error as Error).message || 'Could not retry media thumbnail.');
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

      for (const tripDoc of tripsSnapshot.docs) {
        checked++;
        const trip: FirestoreRecord = { id: tripDoc.id, ...tripDoc.data() };
        const tripName = String(trip.name || tripDoc.id);
        setTripDateBackfillMessage(`Checking trip ${checked}/${totalTrips}: ${tripName}`);

        if (hasStoredCreatedDate(trip)) {
          skippedAlreadyDated++;
          continue;
        }

        try {
          const createdAt = await getBackfilledTripCreatedTime(tripDoc.id, trip);

          if (!createdAt) {
            skippedNoDate++;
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

  const handleRebuildTripBalances = async () => {
    if (!window.confirm('Recalculate balances and totals for every trip? This may take time for a large dataset.')) return;
    setBalanceRebuildRunning(true);
    setBalanceRebuildMessage('Recalculating balances for all trips...');
    setBalanceRebuildError('');
    try {
      const rebuild = httpsCallable(getFunctions(firebaseApp), 'recomputeTotals', { timeout: 540000 });
      const result = await rebuild({});
      const updated = Number((result.data as { updated?: number }).updated || 0);
      setBalanceRebuildMessage(`Balance rebuild complete. Updated ${updated} trip${updated === 1 ? '' : 's'}. Refresh the Home dashboard to see corrected values.`);
    } catch (err) {
      setBalanceRebuildError((err as Error).message || 'Could not rebuild trip balances.');
      setBalanceRebuildMessage('');
    } finally {
      setBalanceRebuildRunning(false);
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
            <Button variant="contained" color="secondary" startIcon={<SendIcon />} onClick={() => setAnnouncementOpen(true)}>
              New announcement
            </Button>
            <Button variant="contained" startIcon={<SendIcon />} onClick={() => setBroadcastOpen(true)}>
              Broadcast latest release notes
            </Button>
            <Button variant="outlined" startIcon={<SendIcon />} onClick={() => void handleSendReleaseNotification()} disabled={releaseNotificationSending}>
              {releaseNotificationSending ? 'Sending update notification...' : 'Notify users of update'}
            </Button>
            {releaseNotificationMessage && <Alert severity={releaseNotificationMessage.includes('Could not') ? 'error' : 'info'} sx={{ mt: 1 }}>{releaseNotificationMessage}</Alert>}
            <Button
              variant="outlined"
              startIcon={<MediaIcon />}
              onClick={handleRebuildMediaThumbnails}
              disabled={mediaThumbnailRebuildRunning}
            >
              {mediaThumbnailRebuildRunning ? 'Rebuilding...' : 'Rebuild Media Thumbnails'}
            </Button>
            <Button
              variant="outlined"
              startIcon={<EventAvailableIcon />}
              onClick={handleBackfillTripCreatedDates}
              disabled={tripDateBackfillRunning}
            >
              {tripDateBackfillRunning ? 'Backfilling...' : 'Backfill Trip Dates'}
            </Button>
            <Button variant="outlined" color="warning" onClick={() => void handleRebuildTripBalances()} disabled={balanceRebuildRunning}>
              {balanceRebuildRunning ? 'Rebuilding Balances...' : 'Rebuild Trip Balances'}
            </Button>
          </Stack>
        </Stack>
        <FeatureFlagsPanel />

        {error && <Alert severity="error" sx={{ mb: 3 }}>{error}</Alert>}
        {mediaThumbnailRebuildError && <Alert severity="error" sx={{ mb: 3 }}>{mediaThumbnailRebuildError}</Alert>}
        {mediaThumbnailRebuildMessage && <Alert severity="info" sx={{ mb: 3 }}>{mediaThumbnailRebuildMessage}</Alert>}
        {mediaThumbnailQueue.length > 0 && (
          <Card sx={{ mb: 3 }}>
            <CardContent>
              <Typography variant="h6" sx={{ mb: 1 }}>Media needing thumbnails ({mediaThumbnailQueue.length})</Typography>
              <Box sx={{ maxHeight: 360, overflowY: 'auto' }}>
                {mediaThumbnailQueue.map((item) => (
                  <Stack key={`${item.tripId}-${item.media.id}`} direction={{ xs: 'column', sm: 'row' }} spacing={1} justifyContent="space-between" sx={{ py: 1, borderBottom: '1px solid', borderColor: 'divider' }}>
                    <Box sx={{ minWidth: 0 }}>
                      <Typography variant="body2" noWrap title={item.media.name || item.media.id}>{item.media.name || item.media.id}</Typography>
                      <Typography variant="caption" color="text.secondary">{item.tripName} · {item.media.type}</Typography>
                    </Box>
                    <Stack direction="row" spacing={1} alignItems="center">
                      <Chip size="small" color={item.status === 'rebuilt' ? 'success' : item.status === 'failed' ? 'error' : 'default'} label={item.status === 'rebuilt' ? 'Built' : item.status === 'failed' ? 'Failed' : item.status === 'retrying' ? 'Retrying...' : 'Pending'} />
                      {(item.status === 'pending' || item.status === 'failed') && <Button size="small" onClick={() => void handleRetryMediaThumbnail(item)} disabled={mediaThumbnailRebuildRunning}>
                        {item.status === 'failed' ? 'Retry' : 'Build'}
                      </Button>}
                    </Stack>
                  </Stack>
                ))}
              </Box>
            </CardContent>
          </Card>
        )}
        {tripDateBackfillError && <Alert severity="error" sx={{ mb: 3 }}>{tripDateBackfillError}</Alert>}
        {tripDateBackfillMessage && <Alert severity="info" sx={{ mb: 3 }}>{tripDateBackfillMessage}</Alert>}
        {balanceRebuildError && <Alert severity="error" sx={{ mb: 3 }}>{balanceRebuildError}</Alert>}
        {balanceRebuildMessage && <Alert severity="info" sx={{ mb: 3 }}>{balanceRebuildMessage}</Alert>}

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

        <Stack spacing={3}>
            <Suspense fallback={<Card><CardContent><CircularProgress size={28} /></CardContent></Card>}>
              <OperationalEventsPanel />
              <PrivacyRequestsPanel />
            </Suspense>
            <Card>
              <CardContent>
                {analytics ? (
                  <>
                  <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} justifyContent="space-between" alignItems={{ xs: 'flex-start', md: 'center' }} onClick={() => setAnalyticsOpen((open) => !open)} sx={{ cursor: 'pointer' }} role="button" tabIndex={0}>
                    <Box>
                      <Typography variant="h5" component="h2">App Analytics</Typography>
                      <Typography color="text.secondary">Last {analytics.days} days · privacy-safe event counts</Typography>
                    </Box>
                    <Chip icon={<AnalyticsIcon />} label={`${analytics.totalEvents} events · ${analytics.uniqueUsers} signed-in users`} color="primary" variant="outlined" />
                  </Stack>
                  <Collapse in={analyticsOpen} timeout="auto" unmountOnExit>
                  <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, 1fr)' }, gap: 2, mt: 2 }}>
                    {Object.entries(analytics.byEvent).sort(([, a], [, b]) => b - a).slice(0, 6).map(([eventName, count]) => (
                      <Box key={eventName} sx={{ p: 1.5, border: 1, borderColor: 'divider', borderRadius: 1 }}>
                        <Typography variant="body2" color="text.secondary">{eventName}</Typography>
                        <Typography variant="h5">{count}</Typography>
                      </Box>
                    ))}
                  </Box>
                  <Divider sx={{ my: 2 }} />
                  <Typography variant="h6" gutterBottom>Most visited routes</Typography>
                  <Stack spacing={0.75}>
                    {Object.entries(analytics.byRoute).sort(([, a], [, b]) => b - a).slice(0, 8).map(([route, count]) => (
                      <Stack key={route} direction="row" justifyContent="space-between" sx={{ borderBottom: 1, borderColor: 'divider', py: 0.5 }}>
                        <Typography sx={{ wordBreak: 'break-all' }}>{route}</Typography>
                        <Typography fontWeight={700}>{count}</Typography>
                      </Stack>
                    ))}
                  </Stack>
                  </Collapse>
                  </>
                ) : (
                  <>
                    <Typography variant="h5" component="h2" sx={{ mb: 1 }}>App Analytics</Typography>
                    <Alert severity="info">{analyticsError || 'No analytics data is available yet.'}</Alert>
                  </>
                )}
              </CardContent>
            </Card>
            {analytics && <AnalyticsPeriodPanel analytics={analytics} />}
            {analytics && <UserActivityPanel analytics={analytics} users={users} />}
            <Accordion disableGutters>
              <AccordionSummary expandIcon={<ExpandMoreIcon />}><Typography variant="h5" component="h2">Users Collection</Typography></AccordionSummary>
              <AccordionDetails>
            <Card>
              <CardContent sx={{ p: { xs: 2.5, md: 3 } }}>
                <FormControl size="small" fullWidth sx={{ display: { xs: 'flex', md: 'none' }, mb: 2 }}>
                  <InputLabel id="user-sort-mobile-label">Sort users</InputLabel>
                  <Select
                    labelId="user-sort-mobile-label"
                    label="Sort users"
                    value={`${userSort.key}:${userSort.direction}`}
                    onChange={(event) => {
                      const [key, direction] = String(event.target.value).split(':') as [UserSortKey, 'asc' | 'desc'];
                      setUserSort({ key, direction });
                    }}
                  >
                    <MenuItem value="name:asc">Name: A to Z</MenuItem>
                    <MenuItem value="name:desc">Name: Z to A</MenuItem>
                    <MenuItem value="email:asc">Email: A to Z</MenuItem>
                    <MenuItem value="email:desc">Email: Z to A</MenuItem>
                    <MenuItem value="joined:desc">Newest joined</MenuItem>
                    <MenuItem value="joined:asc">Oldest joined</MenuItem>
                    <MenuItem value="active:desc">Recently active</MenuItem>
                    <MenuItem value="active:asc">Least recently active</MenuItem>
                    <MenuItem value="notifications:desc">Most notifications enabled</MenuItem>
                    <MenuItem value="notifications:asc">Fewest notifications enabled</MenuItem>
                  </Select>
                </FormControl>
                <TableContainer sx={{ maxHeight: 560 }}>
                  <Table stickyHeader size="small" aria-label="PuraTrip users" sx={{ minWidth: 760 }}>
                    <TableHead>
                      <TableRow>
                        {([
                          ['name', 'User'],
                          ['email', 'Email'],
                          ['phone', 'Phone'],
                          ['joined', 'Joined'],
                          ['active', 'Last active'],
                          ['notifications', 'Notifications'],
                        ] as Array<[UserSortKey, string]>).map(([key, label]) => (
                          <TableCell key={key} sortDirection={userSort.key === key ? userSort.direction : false} sx={{ display: { xs: 'none', md: 'table-cell' } }}>
                            <TableSortLabel
                              active={userSort.key === key}
                              direction={userSort.key === key ? userSort.direction : 'asc'}
                              onClick={() => handleUserSort(key)}
                            >
                              {label}
                            </TableSortLabel>
                          </TableCell>
                        ))}
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {sortedUsers.map((userRow) => {
                        const name = String(userRow.name || userRow.displayName || 'Unnamed user');
                        const email = String(userRow.email || userRow.id || '—');
                        const phone = String(userRow.phoneNumber || userRow.mobileNumber || '—');
                        const preferences = userRow.notificationPreferences || userRow.notifications;
                        const notificationLabel = preferences && typeof preferences === 'object'
                          ? `${Object.values(preferences as Record<string, unknown>).filter(Boolean).length} enabled`
                          : 'Default';
                        return (
                          <TableRow
                            key={String(userRow.id)}
                            hover
                            onClick={() => setSelectedUser(userRow)}
                            sx={{ cursor: 'pointer' }}
                            role="button"
                            tabIndex={0}
                            onKeyDown={(event) => {
                              if (event.key === 'Enter' || event.key === ' ') setSelectedUser(userRow);
                            }}
                          >
                            <TableCell>
                              <Stack direction="row" spacing={1.25} alignItems="center">
                                <Avatar src={typeof userRow.photoURL === 'string' ? userRow.photoURL : undefined} alt="">
                                  {name.charAt(0).toUpperCase()}
                                </Avatar>
                                <Box>
                                  <Typography variant="body2" fontWeight={700}>{name}</Typography>
                                  <Typography variant="caption" color="text.secondary">{String(userRow.id)}</Typography>
                                </Box>
                              </Stack>
                            </TableCell>
                            <TableCell>{email}</TableCell>
                            <TableCell>{phone}</TableCell>
                            <TableCell>{formatAdminDate(userRow.createdAt || userRow.createdAtMillis)}</TableCell>
                            <TableCell>{formatAdminDate(userRow.lastLoginAt || userRow.lastActiveAt)}</TableCell>
                            <TableCell><Chip size="small" label={notificationLabel} variant="outlined" /></TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </TableContainer>
              </CardContent>
            </Card>
              </AccordionDetails>
            </Accordion>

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
      </Container>

      <Dialog open={broadcastOpen} onClose={() => !broadcastSending && setBroadcastOpen(false)} fullWidth maxWidth="md">
        <DialogTitle>Broadcast latest release notes</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2}>
            {broadcastError && <Alert severity="error">{broadcastError}</Alert>}
            {broadcastMessage && <Alert severity="success">{broadcastMessage}</Alert>}
            <TextField
              label="Release notes"
              fullWidth
              value={`${CURRENT_RELEASE.title}\n\n${CURRENT_RELEASE.subtitle}\n\nHighlights\n${CURRENT_RELEASE.highlights.map((item) => `• ${item}`).join('\n')}\n\n${CURRENT_RELEASE.sections.map((section) => `${section.title}\n${section.items.map((item) => `• ${item}`).join('\n')}`).join('\n\n')}`}
              multiline
              minRows={10}
              slotProps={{ input: { readOnly: true } }}
              helperText="This is the current releaseNotes.ts content and will be sent to all users."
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
                Test mode sends only to the configured admins. Turn it off to send to all users.
              </Typography>
            </Box>
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={() => setBroadcastOpen(false)} disabled={broadcastSending}>
            Close
          </Button>
          <Button variant="contained" startIcon={<SendIcon />} onClick={handleSendBroadcast} disabled={broadcastSending}>
            {broadcastSending ? 'Sending...' : broadcastTestMode ? 'Send Test' : 'Broadcast to all users'}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={announcementOpen} onClose={() => !announcementSending && setAnnouncementOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle>Publish announcement</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2}>
            {announcementMessage && <Alert severity={announcementMessage.startsWith('Published') ? 'success' : 'error'}>{announcementMessage}</Alert>}
            <TextField label="Title" value={announcementTitle} onChange={(event) => setAnnouncementTitle(event.target.value)} fullWidth />
            <TextField label="Announcement" value={announcementBody} onChange={(event) => setAnnouncementBody(event.target.value)} fullWidth multiline minRows={7} helperText="Line breaks are preserved in the in-app announcement." />
            <Typography variant="caption" color="text.secondary">Publishing replaces the active announcement, clears previous announcement logs, and sends in-app, email, and push notifications.</Typography>
          </Stack>
        </DialogContent>
        <DialogActions><Button onClick={() => setAnnouncementOpen(false)} disabled={announcementSending}>Close</Button><Button variant="outlined" onClick={() => void handleCreateAnnouncement(true)} disabled={announcementSending}>Send admin test</Button><Button variant="contained" onClick={() => void handleCreateAnnouncement()} disabled={announcementSending}>{announcementSending ? 'Publishing...' : 'Publish'}</Button></DialogActions>
      </Dialog>

      <Dialog open={Boolean(selectedUser)} onClose={() => setSelectedUser(null)} fullWidth maxWidth="lg">
        <DialogTitle>User details</DialogTitle>
        <DialogContent dividers>
          {selectedUser && (() => {
            const selectedEmail = String(selectedUser.email || '').toLowerCase();
            const userTrips = trips.filter((tripData) => (
              Array.isArray(tripData.trip.users)
              && (tripData.trip.users as unknown[]).some((member) => String(member).toLowerCase() === selectedEmail)
            ));
            const money = (value: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(Math.abs(value));
            const tripSettlements = userTrips.map((tripData) => {
              const tripUsers = (Array.isArray(tripData.trip.users) ? tripData.trip.users : []) as string[];
              const balances = calculateBalances(tripData.expenses as never[], tripData.payments as never[], { users: tripUsers });
              const settlements = calculateSettlementSuggestions(tripData.expenses as never[], tripData.payments as never[], { users: tripUsers });
              const balance = Object.entries(balances).find(([email]) => email.toLowerCase() === selectedEmail)?.[1] || 0;
              return { tripData, balance, settlements: settlements.filter((item) => item.from.toLowerCase() === selectedEmail || item.to.toLowerCase() === selectedEmail) };
            });
            const totalBalance = tripSettlements.reduce((sum, item) => sum + item.balance, 0);
            const userLabel = (email: string) => {
              const profile = users.find((row) => String(row.email || '').toLowerCase() === email.toLowerCase());
              return String(profile?.name || profile?.displayName || email);
            };
            return (
              <Stack spacing={3}>
                <Stack direction="row" spacing={2} alignItems="center">
                  <Avatar src={typeof selectedUser.photoURL === 'string' ? selectedUser.photoURL : undefined}>
                    {String(selectedUser.name || selectedUser.displayName || selectedUser.email || '?').charAt(0).toUpperCase()}
                  </Avatar>
                  <Box>
                    <Typography variant="h6">{String(selectedUser.name || selectedUser.displayName || 'Unnamed user')}</Typography>
                    <Typography color="text.secondary">{String(selectedUser.email || selectedUser.id)}</Typography>
                  </Box>
                  <Button variant="contained" onClick={() => { const email = String(selectedUser.email || '').trim().toLowerCase(); if (email) navigate(`/?viewAs=${encodeURIComponent(email)}`); }}>View dashboard</Button>
                </Stack>
                <JsonBlock data={selectedUser} />
                <Divider />
                <Typography variant="h6">Trips ({userTrips.length})</Typography>
                <Card variant="outlined" sx={{ bgcolor: totalBalance < 0 ? 'error.50' : totalBalance > 0 ? 'success.50' : 'action.hover' }}>
                  <CardContent sx={{ '&:last-child': { pb: 2 } }}>
                    <Typography variant="subtitle1" fontWeight={800}>Balance across all trips</Typography>
                    <Typography variant="h5" color={totalBalance < 0 ? 'error.main' : totalBalance > 0 ? 'success.main' : 'text.primary'}>
                      {totalBalance < 0 ? `Owes ${money(totalBalance)}` : totalBalance > 0 ? `Gets ${money(totalBalance)}` : 'Settled'}
                    </Typography>
                  </CardContent>
                </Card>
                {userTrips.length === 0 ? (
                  <Alert severity="info">This user is not currently listed on any trip.</Alert>
                ) : (
                  <Stack spacing={1.5}>
                    {tripSettlements.map(({ tripData, balance, settlements }) => (
                      <Card key={tripData.id} variant="outlined">
                        <CardContent sx={{ '&:last-child': { pb: 2 } }}>
                          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} justifyContent="space-between" alignItems={{ xs: 'flex-start', sm: 'center' }}>
                            <Box>
                              <Typography variant="subtitle1" fontWeight={800}>{String(tripData.trip.name || tripData.id)}</Typography>
                              <Typography variant="caption" color="text.secondary">Trip ID: {tripData.id}</Typography>
                            </Box>
                            <Button size="small" variant="outlined" onClick={() => navigate(`/trip/${tripData.id}`)}>View trip</Button>
                          </Stack>
                          <Stack direction="row" flexWrap="wrap" gap={0.75} sx={{ mt: 1.5 }}>
                            <Chip icon={<GroupsIcon />} label={`${(tripData.trip.users as string[] | undefined)?.length || 0} members`} size="small" />
                            <Chip icon={<ExpenseIcon />} label={`${tripData.expenses.length} expenses`} size="small" />
                            <Chip icon={<PaymentIcon />} label={`${tripData.payments.length} payments`} size="small" />
                            <Chip icon={<MediaIcon />} label={`${tripData.photos.length} media`} size="small" />
                            <Chip icon={<ChatIcon />} label={`${tripData.messages.length} messages`} size="small" />
                          </Stack>
                          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                            Created: {formatAdminDate(tripData.trip.createdAtMillis || tripData.trip.createdAt || tripData.trip.createdDate)}
                          </Typography>
                          <Divider sx={{ my: 1.5 }} />
                          <Typography variant="subtitle2" fontWeight={800} color={balance < 0 ? 'error.main' : balance > 0 ? 'success.main' : 'text.secondary'}>
                            {balance < 0 ? `User owes ${money(balance)}` : balance > 0 ? `User gets ${money(balance)}` : 'User is settled'}
                          </Typography>
                          {settlements.length > 0 ? (
                            <Stack spacing={0.75} sx={{ mt: 1 }}>
                              {settlements.map((settlement) => {
                                const owes = settlement.from.toLowerCase() === selectedEmail;
                                const otherUser = owes ? settlement.to : settlement.from;
                                return <Stack key={`${settlement.from}-${settlement.to}-${settlement.amount}`} direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" gap={0.5}>
                                  <Typography variant="body2">{owes ? `Owes ${userLabel(otherUser)}` : `${userLabel(otherUser)} owes user`}</Typography>
                                  <Typography variant="body2" fontWeight={800} color={owes ? 'error.main' : 'success.main'}>{money(settlement.amount)}</Typography>
                                </Stack>;
                              })}
                            </Stack>
                          ) : <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>No outstanding settlements.</Typography>}
                        </CardContent>
                      </Card>
                    ))}
                  </Stack>
                )}
              </Stack>
            );
          })()}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setSelectedUser(null)}>Close</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default Admin;
