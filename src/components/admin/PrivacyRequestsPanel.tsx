import { useEffect, useRef, useState } from 'react';
import { Alert, Button, Card, CardContent, MenuItem, Stack, TextField, Typography } from '@mui/material';
import { httpsCallable } from 'firebase/functions';
import { functions } from '../../firebase/config';

type Request = { id: string; type: string; email: string; details: string; status: string; dueAt?: { _seconds?: number; seconds?: number } };
const manage = httpsCallable<Record<string, unknown>, { requests: Request[] }>(functions, 'managePrivacyRequests');
export default function PrivacyRequestsPanel() {
  const [requests, setRequests] = useState<Request[]>([]);
  const [selected, setSelected] = useState('');
  const [response, setResponse] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const lock = useRef(false);
  const load = async () => { try { setRequests((await manage({})).data.requests); } catch (cause) { setError(cause instanceof Error ? cause.message : 'Privacy requests could not be loaded.'); } };
  useEffect(() => { void load(); }, []);
  const request = requests.find((item) => item.id === selected);
  const update = async (status: string) => {
    if (!request || lock.current) return;
    lock.current = true; setBusy(true); setError('');
    try {
      setRequests((await manage({ id: request.id, status, response })).data.requests);
      setResponse(''); if (status === 'resolved') setSelected('');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not save response.'); }
    finally { lock.current = false; setBusy(false); }
  };
  return <Card><CardContent><Stack spacing={2}>
    <Typography variant="h5">Privacy requests and grievances</Typography>
    <Typography variant="body2">Respond within the 30-day target. Verify identity, authority and any erasure exceptions before resolving a request. Responses are visible only to the requester and authorised administrators.</Typography>
    <Button onClick={() => void load()}>Refresh requests ({requests.length})</Button>
    <TextField select label="Open request" value={selected} onChange={(event) => setSelected(event.target.value)}><MenuItem value="">Choose a request</MenuItem>{requests.map((item) => <MenuItem key={item.id} value={item.id}>{item.type} · {item.email} · {item.status}</MenuItem>)}</TextField>
    {request && <><Typography>{request.details}</Typography><Typography variant="caption">Reference: {request.id}. Target: {request.dueAt ? new Date(Number(request.dueAt._seconds || request.dueAt.seconds) * 1000).toLocaleDateString('en-IN') : 'See request record'}</Typography><TextField label="Response to requester" multiline minRows={3} value={response} onChange={(event) => setResponse(event.target.value)} slotProps={{ htmlInput: { maxLength: 4000 } }} /><Button disabled={busy || response.trim().length < 10} onClick={() => void update('in-review')}>Save review response</Button><Button variant="contained" disabled={busy || response.trim().length < 10} onClick={() => void update('resolved')}>Resolve with response</Button></>}
    {error && <Alert severity="error">{error}</Alert>}
  </Stack></CardContent></Card>;
}
