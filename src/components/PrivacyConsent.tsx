import { useRef, useState } from 'react';
import { Alert, Box, Button, Card, CardContent, Checkbox, Container, FormControlLabel, Link, Stack, TextField, Typography } from '@mui/material';
import { httpsCallable } from 'firebase/functions';
import { functions } from '../firebase/config';
import { usePrivacy } from '../contexts/PrivacyContext';
import { DEFAULT_PRIVACY_PREFERENCES, isAdultBirthDate, PRIVACY_EMAIL, PRIVACY_NOTICE_VERSION, PRIVACY_OPERATOR } from '../config/privacy';
import { signOutAndClearClientData } from '../utils/clientPrivacy';

export default function PrivacyConsent() {
  const { profile } = usePrivacy();
  const [birthDate, setBirthDate] = useState('');
  const [accepted, setAccepted] = useState(false);
  const [preferences, setPreferences] = useState(DEFAULT_PRIVACY_PREFERENCES);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const lock = useRef(false);
  const submit = async () => {
    if (lock.current) return;
    if (!isAdultBirthDate(birthDate)) { setError('PuraTrip is only available to people aged 18 or older.'); return; }
    if (!accepted) return;
    lock.current = true; setBusy(true); setError('');
    try {
      await httpsCallable(functions, 'acceptPrivacyNotice')({ version: PRIVACY_NOTICE_VERSION, accepted, birthDate, preferences });
      setBirthDate('');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not save your choices. Try again.'); }
    finally { lock.current = false; setBusy(false); }
  };
  return <Container maxWidth="sm" sx={{ py: 5 }}><Card><CardContent><Stack spacing={2}>
    <Typography variant="h4" component="h1">Before you continue</Typography>
    <Typography>{PRIVACY_OPERATOR} provides PuraTrip for people aged 18 and over.</Typography>
    {profile?.erasureRequested ? <Alert severity="info">Your account deletion is being processed. Trip access is closed.</Alert> : <>
      <TextField type="date" label="Date of birth" slotProps={{ inputLabel: { shrink: true } }} value={birthDate} onChange={(event) => setBirthDate(event.target.value)} helperText="Used only to check you are 18 or older. Your birth date is not saved." />
      <Typography variant="body2">We use your name, email and profile photo to run your account. Trip plans, expenses, messages and uploads are shared with your trip members. Optional phone and settlement details support the features you choose. Security records help protect the service.</Typography>
      <FormControlLabel control={<Checkbox checked={accepted} onChange={(event) => setAccepted(event.target.checked)} />} label={<Typography variant="body2">I consent to the account and trip processing described in the <Link href="/privacy-policy" target="_blank" rel="noopener">Privacy Policy</Link> and accept the <Link href="/terms-of-service" target="_blank" rel="noopener">Terms</Link>.</Typography>} />
      <FormControlLabel control={<Checkbox checked={preferences.analytics} onChange={(event) => setPreferences((value) => ({ ...value, analytics: event.target.checked }))} />} label="Allow optional product analytics" />
      <FormControlLabel control={<Checkbox checked={preferences.notifications} onChange={(event) => setPreferences((value) => ({ ...value, notifications: event.target.checked }))} />} label="Allow trip push and email notifications" />
      <Typography variant="caption">Both choices are optional and can be changed in Privacy choices. Analytics events can be linked to your account. Notice version {PRIVACY_NOTICE_VERSION}.</Typography>
      {error && <Alert severity="error">{error}</Alert>}
      <Button variant="contained" disabled={busy || !accepted || !birthDate} onClick={() => void submit()}>{busy ? 'Saving...' : 'Confirm age and continue'}</Button>
    </>}
    <Button onClick={() => void signOutAndClearClientData()}>Sign out</Button>
    <Box><Link href="/privacy-choices">Access, export or delete your data</Link></Box>
    <Typography variant="caption">Privacy requests: <Link href={`mailto:${PRIVACY_EMAIL}`}>{PRIVACY_EMAIL}</Link></Typography>
  </Stack></CardContent></Card></Container>;
}
