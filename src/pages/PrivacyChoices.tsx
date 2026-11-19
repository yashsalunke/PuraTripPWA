import { useEffect, useRef, useState } from 'react';
import { Alert, Button, Card, CardContent, Checkbox, Container, Divider, FormControlLabel, Link, MenuItem, Stack, TextField, Typography } from '@mui/material';
import { httpsCallable } from 'firebase/functions';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { deleteToken } from 'firebase/messaging';
import { useNavigate } from 'react-router-dom';
import { db, functions, messaging, configureAnalyticsConsent } from '../firebase/config';
import { exportPrivacyData } from '../utils/privacyExport';
import { usePrivacy } from '../contexts/PrivacyContext';
import { DEFAULT_PRIVACY_PREFERENCES, PRIVACY_EMAIL, PRIVACY_OPERATOR } from '../config/privacy';
import { signOutAndClearClientData } from '../utils/clientPrivacy';
import Header from '../components/Header';

export function PrivacyControls() {
  const { user, profile, allowed, preferences } = usePrivacy();
  const navigate = useNavigate();
  const [selection, setSelection] = useState(preferences);
  const [type, setType] = useState('access');
  const [details, setDetails] = useState('');
  const [rows, setRows] = useState<Array<{ id: string; type?: string; status?: string; response?: string }>>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const lock = useRef(false);
  const requestId = useRef(crypto.randomUUID());
  useEffect(() => setSelection({ ...DEFAULT_PRIVACY_PREFERENCES, ...profile?.consentPreferences }), [profile?.consentPreferences]);
  useEffect(() => {
    setRows([]);
    if (!user) return;
    return onSnapshot(query(collection(db, 'privacyRequests'), where('uid', '==', user.uid)), (snapshot) => {
      setRows(snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() })));
    }, () => setError('Request history could not be loaded. Contact privacy support if needed.'));
  }, [user?.uid]);
  const act = async (work: () => Promise<void>) => {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError(''); setMessage('');
    try { await work(); } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not complete this action. Please try again.'); }
    finally { lock.current = false; setBusy(false); }
  };
  const save = (withdrawEssential = false) => act(async () => {
    await httpsCallable(functions, 'updateMyPrivacyPreferences')({ preferences: selection, withdrawEssential });
    if (withdrawEssential || !selection.analytics) configureAnalyticsConsent(false);
    if ((withdrawEssential || !selection.notifications) && messaging) await deleteToken(messaging).catch(() => undefined);
    setMessage(withdrawEssential ? 'Account and trip consent withdrawn. You can still use your privacy rights here.' : 'Privacy choices saved.');
    if (preferences.advertising && (!selection.advertising || withdrawEssential)) window.location.reload();
  });
  return <Stack spacing={2}>
    <Typography variant="h5" component="h2">Your privacy choices</Typography>
    <Typography variant="body2">Notifications and product announcements are on by default after consent; turn them off here whenever you choose. Analytics and advertising remain off until enabled. {PRIVACY_OPERATOR} handles privacy and grievance requests at <Link href={`mailto:${PRIVACY_EMAIL}`}>{PRIVACY_EMAIL}</Link>.</Typography>
    {!user ? <><Typography>Essential account storage supports sign-in and security. Analytics, advertising and notifications stay off for signed-out visitors.</Typography><Button onClick={() => navigate('/login')}>Sign in to manage your data</Button></> : <>
      {allowed && <>
        <FormControlLabel control={<Checkbox checked={selection.analytics} onChange={(event) => setSelection((value) => ({ ...value, analytics: event.target.checked }))} />} label="Product analytics (optional; events may be linked to my account)" />
        <FormControlLabel control={<Checkbox checked={selection.notifications} onChange={(event) => setSelection((value) => ({ ...value, notifications: event.target.checked }))} />} label="Trip push and email notifications (on by default)" />
        <FormControlLabel control={<Checkbox checked={selection.marketing} onChange={(event) => setSelection((value) => ({ ...value, marketing: event.target.checked }))} />} label="Product announcements and promotional updates (on by default)" />
        {import.meta.env.VITE_ADSENSE_CONSENT_READY === 'true' && <FormControlLabel control={<Checkbox checked={selection.advertising} onChange={(event) => setSelection((value) => ({ ...value, advertising: event.target.checked }))} />} label="Google advertising (optional)" />}
        <Button variant="contained" disabled={busy} onClick={() => void save()}>Save privacy choices</Button>
        <Button color="error" disabled={busy} onClick={() => { if (window.confirm('Withdraw account and trip consent? Trip access will stop. You can still export data, submit requests or delete your account.')) void save(true); }}>Withdraw account and trip consent</Button>
      </>}
      <Divider />
      <Typography variant="h6">Access and deletion</Typography>
      <Typography variant="body2">Export includes your profile, consent records, linked notifications and analytics, and the trip records you can currently access. Original files can be downloaded in their trips. Ask for an access review for provider logs, older memberships or personal information in free text.</Typography>
      <Button disabled={busy || Boolean(profile?.erasureRequested)} variant="outlined" onClick={() => void act(async () => { await exportPrivacyData(); setMessage('Your export was downloaded. Temporary export files expire within 24 hours.'); })}>Export my data</Button>
      <Button disabled={busy || Boolean(profile?.erasureRequested)} color="error" onClick={() => {
        if (!window.confirm('Request permanent account deletion? Your access will stop and your profile, uploads and linked personal records will be removed from active use. Shared finance amounts remain anonymised. Restricted legal/security copies may be retained for one year.')) return;
        void act(async () => { await httpsCallable(functions, 'deleteMyAccount')({}); await signOutAndClearClientData(); setMessage('Deletion requested. Processing continues after sign-out. Contact privacy support if you need an update.'); });
      }}>Request account deletion</Button>
      <Typography variant="caption">For account deletion, sign out and sign in again first. Unsettled balances do not prevent a request. Deletion does not cancel debts between participants.</Typography>
      <Divider />
      <Typography variant="h6">Requests and grievances</Typography>
      <Typography variant="body2">Request access, corrections, erasure, withdrawal or grievance review. You can nominate someone to exercise your rights if you die or become incapable. We verify identity and nominee authority before acting. Do not send passwords, OTPs or identity documents here.</Typography>
      <TextField select label="Request type" value={type} onChange={(event) => setType(event.target.value)}>{[['access', 'Access information'], ['correction', 'Correct information'], ['erasure', 'Erase particular data'], ['grievance', 'Privacy grievance'], ['nomination', 'Nominate a representative'], ['consent-withdrawal', 'Help withdrawing consent']].map(([value, label]) => <MenuItem key={value} value={value}>{label}</MenuItem>)}</TextField>
      <TextField label="Request details" multiline minRows={3} value={details} onChange={(event) => setDetails(event.target.value)} slotProps={{ htmlInput: { maxLength: 4000 } }} />
      <Button variant="contained" disabled={busy || details.trim().length < 10} onClick={() => void act(async () => {
        const result = await httpsCallable(functions, 'createPrivacyRequest')({ type, details, requestId: requestId.current });
        setMessage(`Request recorded: ${(result.data as { id: string }).id}. Target response: 30 days.`); setDetails(''); requestId.current = crypto.randomUUID();
      })}>Submit privacy request</Button>
      {rows.map((row) => <Alert severity={row.status === 'resolved' ? 'success' : 'info'} key={row.id}>{row.type}: {row.status}. Reference: {row.id}{row.response ? ` — ${row.response}` : ''}</Alert>)}
    </>}
    <Typography variant="body2">We aim to answer within 30 days and resolve grievances within 90 days. If unresolved after our grievance process, you may approach the Data Protection Board of India through its official mechanism when applicable. You may request this notice and assistance in English or a language in the Eighth Schedule at the contact above.</Typography>
    {message && <Alert severity="success">{message}</Alert>}{error && <Alert severity="error">{error}</Alert>}
  </Stack>;
}

export default function PrivacyChoices() {
  return <><Header /><Container maxWidth="md" sx={{ py: 4 }}><Card><CardContent><PrivacyControls /></CardContent></Card></Container></>;
}
