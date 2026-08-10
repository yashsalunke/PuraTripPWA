import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  IconButton,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import {
  AdminPanelSettings as AdminIcon,
  ArrowBack as ArrowBackIcon,
  FormatBold as BoldIcon,
  FormatItalic as ItalicIcon,
  FormatListBulleted as BulletListIcon,
  FormatListNumbered as NumberedListIcon,
  FormatUnderlined as UnderlineIcon,
  ExpandMore as ExpandMoreIcon,
  Groups as GroupsIcon,
  PermMedia as MediaIcon,
  ReceiptLong as ExpenseIcon,
  Chat as ChatIcon,
  Code as CodeIcon,
  Payment as PaymentIcon,
  Send as SendIcon,
  Visibility as VisibilityIcon,
  VideoLibrary as VideoIcon,
} from '@mui/icons-material';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { collection, getDocs } from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { useNavigate } from 'react-router-dom';
import Header from '../components/Header';
import { auth, db, firebaseApp } from '../firebase/config';
import { UploadManager } from '../services/UploadManager';
import { isAdminEmail } from '../utils/admin';

type FirestoreRecord = Record<string, unknown>;

const isValidEmailAddress = (email: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

const sanitizeBroadcastHtml = (html: string): string =>
  String(html || '')
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/\s(?:href|src)\s*=\s*("|')\s*javascript:[\s\S]*?\1/gi, '');

const withDefaultInlineStyle = (tagName: string, attrs: string, style: string): string => {
  if (/\sstyle\s*=/i.test(attrs || '')) {
    return `<${tagName}${attrs}>`;
  }

  return `<${tagName}${attrs || ''} style="${style}">`;
};

const formatBroadcastHtmlForEmail = (html: string): string =>
  sanitizeBroadcastHtml(html)
    .replace(/<h1([^>]*)>/gi, (_match, attrs) => withDefaultInlineStyle('h1', attrs, 'margin: 0 0 18px; color: #0f172a; font-family: Arial, sans-serif; font-size: 26px; line-height: 1.25; font-weight: 700;'))
    .replace(/<h2([^>]*)>/gi, (_match, attrs) => withDefaultInlineStyle('h2', attrs, 'margin: 26px 0 14px; color: #0f172a; font-family: Arial, sans-serif; font-size: 22px; line-height: 1.3; font-weight: 700;'))
    .replace(/<h3([^>]*)>/gi, (_match, attrs) => withDefaultInlineStyle('h3', attrs, 'margin: 24px 0 10px; color: #111827; font-family: Arial, sans-serif; font-size: 17px; line-height: 1.4; font-weight: 700;'))
    .replace(/<p([^>]*)>/gi, (_match, attrs) => withDefaultInlineStyle('p', attrs, 'margin: 0 0 16px; color: #1f2937; font-family: Arial, sans-serif; font-size: 15px; line-height: 1.65;'))
    .replace(/<ul([^>]*)>/gi, (_match, attrs) => withDefaultInlineStyle('ul', attrs, 'margin: 0 0 20px; padding-left: 24px; color: #1f2937; font-family: Arial, sans-serif; font-size: 15px; line-height: 1.65;'))
    .replace(/<ol([^>]*)>/gi, (_match, attrs) => withDefaultInlineStyle('ol', attrs, 'margin: 0 0 20px; padding-left: 24px; color: #1f2937; font-family: Arial, sans-serif; font-size: 15px; line-height: 1.65;'))
    .replace(/<li([^>]*)>/gi, (_match, attrs) => withDefaultInlineStyle('li', attrs, 'margin: 0 0 10px; color: #1f2937; font-family: Arial, sans-serif; font-size: 15px; line-height: 1.65;'))
    .replace(/<blockquote([^>]*)>/gi, (_match, attrs) => withDefaultInlineStyle('blockquote', attrs, 'margin: 18px 0; padding: 14px 18px; border-left: 4px solid #38bdf8; background: #f0f9ff; color: #164e63; font-family: Arial, sans-serif; font-size: 15px; line-height: 1.65;'))
    .replace(/<a([^>]*)>/gi, (_match, attrs) => withDefaultInlineStyle('a', attrs, 'color: #0f7db8; text-decoration: underline; font-weight: 600;'));

const getPlainTextFromHtml = (html: string): string =>
  String(html || '')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .trim();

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
  const broadcastEditorRef = useRef<HTMLDivElement | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [checkingAccess, setCheckingAccess] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loadingData, setLoadingData] = useState(false);
  const [trips, setTrips] = useState<AdminTripData[]>([]);
  const [users, setUsers] = useState<FirestoreRecord[]>([]);
  const [error, setError] = useState('');
  const [broadcastOpen, setBroadcastOpen] = useState(false);
  const [broadcastSubject, setBroadcastSubject] = useState('');
  const [broadcastHtml, setBroadcastHtml] = useState('');
  const [broadcastSourceHtml, setBroadcastSourceHtml] = useState('');
  const [broadcastTestMode, setBroadcastTestMode] = useState(false);
  const [broadcastTestRecipients, setBroadcastTestRecipients] = useState('');
  const [broadcastSending, setBroadcastSending] = useState(false);
  const [broadcastMessage, setBroadcastMessage] = useState('');
  const [broadcastError, setBroadcastError] = useState('');
  const [videoThumbnailRebuildRunning, setVideoThumbnailRebuildRunning] = useState(false);
  const [videoThumbnailRebuildMessage, setVideoThumbnailRebuildMessage] = useState('');
  const [videoThumbnailRebuildError, setVideoThumbnailRebuildError] = useState('');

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

  const handleFormat = (command: string) => {
    document.execCommand(command);
  };

  const setBroadcastEditorHtml = (html: string) => {
    setBroadcastHtml(html);
    if (broadcastEditorRef.current) {
      broadcastEditorRef.current.innerHTML = html;
    }
  };

  const handleApplySourceHtml = () => {
    setBroadcastError('');
    setBroadcastMessage('');

    const formattedHtml = formatBroadcastHtmlForEmail(broadcastSourceHtml);
    if (!getPlainTextFromHtml(formattedHtml)) {
      setBroadcastError('Paste valid HTML content before applying it.');
      return;
    }

    setBroadcastEditorHtml(formattedHtml);
    setBroadcastMessage('HTML formatted with email-safe spacing.');
  };

  const handleSendBroadcast = async () => {
    setBroadcastError('');
    setBroadcastMessage('');

    const htmlBodyToSend = broadcastHtml.trim() || broadcastSourceHtml.trim();
    const bodyText = getPlainTextFromHtml(htmlBodyToSend);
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
        htmlBody: htmlBodyToSend,
        testRecipients: broadcastTestMode ? testRecipients : [],
      });
      const data = result.data as { sent?: number; failed?: number; total?: number; mode?: string };
      const modeLabel = data.mode === 'test' ? 'Test email' : 'Email broadcast';
      setBroadcastMessage(`${modeLabel} complete. Sent ${data.sent || 0} of ${data.total || 0}. Failed: ${data.failed || 0}.`);
      setBroadcastSubject('');
      setBroadcastEditorHtml('');
      setBroadcastSourceHtml('');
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
            <Button variant="outlined" onClick={() => window.location.reload()}>
              Refresh
            </Button>
          </Stack>
        </Stack>

        {error && <Alert severity="error" sx={{ mb: 3 }}>{error}</Alert>}
        {videoThumbnailRebuildError && <Alert severity="error" sx={{ mb: 3 }}>{videoThumbnailRebuildError}</Alert>}
        {videoThumbnailRebuildMessage && <Alert severity="info" sx={{ mb: 3 }}>{videoThumbnailRebuildMessage}</Alert>}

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
              helperText="Email subject lines are plain text. This subject is also shown as a formatted title inside the email."
            />
            <Box>
              <TextField
                label="Paste HTML code"
                value={broadcastSourceHtml}
                onChange={(event) => setBroadcastSourceHtml(event.target.value)}
                fullWidth
                multiline
                minRows={4}
                placeholder="<p>Paste your formatted email HTML here</p>"
              />
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} alignItems={{ xs: 'stretch', sm: 'center' }} sx={{ mt: 1 }}>
                <Button variant="outlined" startIcon={<CodeIcon />} onClick={handleApplySourceHtml}>
                  Format HTML Into Message
                </Button>
                <Typography variant="caption" color="text.secondary">
                  This converts pasted HTML into the formatted message below.
                </Typography>
              </Stack>
            </Box>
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
            <Box>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                Message
              </Typography>
              <Stack direction="row" spacing={0.5} sx={{ mb: 1 }}>
                <Tooltip title="Bold">
                  <IconButton size="small" onClick={() => handleFormat('bold')}>
                    <BoldIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
                <Tooltip title="Italic">
                  <IconButton size="small" onClick={() => handleFormat('italic')}>
                    <ItalicIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
                <Tooltip title="Underline">
                  <IconButton size="small" onClick={() => handleFormat('underline')}>
                    <UnderlineIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
                <Tooltip title="Bulleted list">
                  <IconButton size="small" onClick={() => handleFormat('insertUnorderedList')}>
                    <BulletListIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
                <Tooltip title="Numbered list">
                  <IconButton size="small" onClick={() => handleFormat('insertOrderedList')}>
                    <NumberedListIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              </Stack>
              <Box
                ref={broadcastEditorRef}
                contentEditable
                suppressContentEditableWarning
                onInput={(event) => setBroadcastHtml(event.currentTarget.innerHTML)}
                onPaste={() => {
                  window.setTimeout(() => {
                    const editor = document.getElementById('admin-broadcast-editor');
                    setBroadcastHtml(editor?.innerHTML || '');
                  }, 0);
                }}
                id="admin-broadcast-editor"
                sx={{
                  bgcolor: 'background.default',
                  border: 1,
                  borderColor: 'divider',
                  borderRadius: 1,
                  minHeight: 220,
                  outline: 'none',
                  overflow: 'auto',
                  p: 2,
                  '&:focus': {
                    borderColor: 'primary.main',
                    boxShadow: (theme) => `0 0 0 2px ${theme.palette.action.selected}`,
                  },
                }}
              />
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
                You can paste formatted text from another editor. Scripts and unsafe tags are removed before sending.
              </Typography>
            </Box>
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
