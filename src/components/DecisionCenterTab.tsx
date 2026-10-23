import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert, Box, Button, Card, CardContent, Chip, Dialog, DialogActions, DialogContent,
  DialogTitle, FormControl, IconButton, InputLabel, LinearProgress, MenuItem, Select,
  Stack, TextField, Tooltip, Typography,
} from '@mui/material';
import {
  Add as AddIcon,
  ArrowDownward as DownIcon,
  ArrowUpward as UpIcon,
  CheckCircle as ConfirmIcon,
  Delete as DeleteIcon,
  Edit as EditIcon,
  HowToVote as DecisionIcon,
  RemoveCircleOutline as RemoveIcon,
  Sync as SyncIcon,
} from '@mui/icons-material';
import {
  FieldPath, addDoc, collection, deleteDoc, doc, onSnapshot, serverTimestamp, updateDoc,
} from 'firebase/firestore';
import { auth, db } from '../firebase/config';
import { calculateRankedScores, sanitizeRanking } from '../utils/decisionCenter';
import { runWriteOnce } from '../utils/writeGate';
import ResponsiveFormDialog from './ResponsiveFormDialog';

type DecisionKind = 'destination' | 'hotel' | 'activity' | 'other';
type SyncState = 'synced' | 'pending' | 'cached';

interface DecisionOption { id: string; label: string; details?: string }
interface DecisionConflict { previous?: Partial<DecisionRecord>; detectedAt?: unknown }
interface DecisionRecord {
  id: string;
  title: string;
  kind: DecisionKind;
  options: DecisionOption[];
  deadlineAtMillis: number;
  votes?: Record<string, string[]>;
  status: 'open' | 'confirmed';
  confirmedOptionId?: string | null;
  createdBy: string;
  version?: number;
  conflict?: DecisionConflict | null;
}

interface Props {
  tripId: string;
  users: Record<string, { name?: string }>;
}

const defaultDeadline = () => {
  const value = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
  value.setMinutes(0, 0, 0);
  const offset = value.getTimezoneOffset() * 60_000;
  return new Date(value.getTime() - offset).toISOString().slice(0, 16);
};

const newOption = (): DecisionOption => ({ id: crypto.randomUUID(), label: '', details: '' });

const DecisionCenterTab: React.FC<Props> = ({ tripId, users }) => {
  const currentEmail = auth.currentUser?.email || '';
  const [decisions, setDecisions] = useState<DecisionRecord[]>([]);
  const [syncState, setSyncState] = useState<SyncState>('synced');
  const [error, setError] = useState('');
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<DecisionRecord | null>(null);
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<DecisionKind>('destination');
  const [deadline, setDeadline] = useState(defaultDeadline);
  const [options, setOptions] = useState<DecisionOption[]>([newOption(), newOption()]);
  const [rankings, setRankings] = useState<Record<string, string[]>>({});
  const [confirming, setConfirming] = useState<DecisionRecord | null>(null);
  const [confirmedOptionId, setConfirmedOptionId] = useState('');
  const [clock, setClock] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setClock(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => onSnapshot(
    collection(db, 'trips', tripId, 'decisions'),
    { includeMetadataChanges: true },
    (snapshot) => {
      setDecisions(snapshot.docs.map((item) => ({ id: item.id, ...item.data() } as DecisionRecord)));
      setSyncState(snapshot.metadata.hasPendingWrites ? 'pending' : snapshot.metadata.fromCache ? 'cached' : 'synced');
      setError('');
    },
    () => setError('Could not load trip decisions.'),
  ), [tripId]);

  const sortedDecisions = useMemo(() => [...decisions].sort((a, b) => {
    if (a.status !== b.status) return a.status === 'open' ? -1 : 1;
    return a.deadlineAtMillis - b.deadlineAtMillis;
  }), [decisions]);

  const userLabel = (email: string) => users[email]?.name || email;
  const isClosed = (decision: DecisionRecord) => decision.status === 'confirmed' || decision.deadlineAtMillis <= clock;

  const scoresFor = (decision: DecisionRecord) => {
    return calculateRankedScores(decision.options.map((option) => option.id), decision.votes || {});
  };

  const openCreate = () => {
    setEditing(null);
    setTitle('');
    setKind('destination');
    setDeadline(defaultDeadline());
    setOptions([newOption(), newOption()]);
    setEditorOpen(true);
  };

  const openEdit = (decision: DecisionRecord) => {
    setEditing(decision);
    setTitle(decision.title);
    setKind(decision.kind);
    const localDeadline = new Date(decision.deadlineAtMillis - new Date(decision.deadlineAtMillis).getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
    setDeadline(localDeadline);
    setOptions(decision.options.map((option) => ({ ...option })));
    setEditorOpen(true);
  };

  const saveDecision = async () => {
    const cleanOptions = options.map((option) => ({ ...option, label: option.label.trim(), details: option.details?.trim() || '' })).filter((option) => option.label);
    const deadlineAtMillis = new Date(deadline).getTime();
    if (!title.trim() || cleanOptions.length < 2 || !Number.isFinite(deadlineAtMillis)) {
      setError('Add a question, at least two choices, and a deadline.');
      return;
    }
    try {
      const written = await runWriteOnce(`decision-save:${tripId}:${editing?.id || title.trim()}`, async () => {
      if (editing) {
        await updateDoc(doc(db, 'trips', tripId, 'decisions', editing.id), {
          title: title.trim(), kind, options: cleanOptions, deadlineAtMillis,
          baseVersion: editing.version || 1,
          version: (editing.version || 1) + 1,
          lastEditedBy: currentEmail,
          editToken: crypto.randomUUID(),
          updatedAt: serverTimestamp(),
          conflict: null,
        });
      } else {
        await addDoc(collection(db, 'trips', tripId, 'decisions'), {
          title: title.trim(), kind, options: cleanOptions, deadlineAtMillis,
          votes: {}, status: 'open', confirmedOptionId: null,
          createdBy: currentEmail, version: 1, baseVersion: 0,
          editToken: crypto.randomUUID(),
          createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
        });
      }
      });
      if (written === undefined) return;
      setEditorOpen(false);
    } catch {
      setError('Could not save this decision.');
    }
  };

  const saveRanking = async (decision: DecisionRecord) => {
    if (!currentEmail || isClosed(decision)) return;
    const ranking = rankings[decision.id] || decision.votes?.[currentEmail] || [];
    if (ranking.length === 0) {
      setError('Rank at least one choice before saving.');
      return;
    }
    try {
      const written = await runWriteOnce(`decision-ranking:${tripId}:${decision.id}:${currentEmail}`, () => updateDoc(
        doc(db, 'trips', tripId, 'decisions', decision.id),
        new FieldPath('votes', currentEmail), ranking,
        'lastEditedBy', currentEmail,
        'updatedAt', serverTimestamp(),
      ));
      if (written === undefined) return;
      setRankings((current) => {
        const next = { ...current };
        delete next[decision.id];
        return next;
      });
    } catch {
      setError('Could not save your ranking.');
    }
  };

  const currentRanking = (decision: DecisionRecord) => {
    return sanitizeRanking(decision.options.map((option) => option.id), rankings[decision.id] || decision.votes?.[currentEmail] || []);
  };
  const updateRanking = (decision: DecisionRecord, ranking: string[]) => setRankings((current) => ({ ...current, [decision.id]: ranking }));
  const addRank = (decision: DecisionRecord, optionId: string) => {
    const ranking = currentRanking(decision);
    if (!ranking.includes(optionId)) updateRanking(decision, [...ranking, optionId]);
  };
  const moveRank = (decision: DecisionRecord, optionId: string, direction: -1 | 1) => {
    const ranking = [...currentRanking(decision)];
    const index = ranking.indexOf(optionId);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= ranking.length) return;
    [ranking[index], ranking[target]] = [ranking[target], ranking[index]];
    updateRanking(decision, ranking);
  };

  const confirmDecision = async () => {
    if (!confirming || !confirmedOptionId) return;
    try {
      const written = await runWriteOnce(`decision-confirm:${tripId}:${confirming.id}`, () => updateDoc(doc(db, 'trips', tripId, 'decisions', confirming.id), {
        status: 'confirmed', confirmedOptionId,
        baseVersion: confirming.version || 1,
        version: (confirming.version || 1) + 1,
        lastEditedBy: currentEmail,
        confirmedBy: currentEmail,
        editToken: crypto.randomUUID(),
        confirmedAt: serverTimestamp(), updatedAt: serverTimestamp(),
        conflict: null,
      }));
      if (written === undefined) return;
      setConfirming(null);
    } catch {
      setError('Could not confirm the final choice.');
    }
  };

  const resolveConflict = async (decision: DecisionRecord, restorePrevious: boolean) => {
    const previous = decision.conflict?.previous;
    const restored = restorePrevious && previous ? {
      title: previous.title,
      kind: previous.kind,
      options: previous.options,
      deadlineAtMillis: previous.deadlineAtMillis,
      status: previous.status,
      confirmedOptionId: previous.confirmedOptionId || null,
    } : {};
    try {
      const written = await runWriteOnce(`decision-conflict:${tripId}:${decision.id}`, () => updateDoc(doc(db, 'trips', tripId, 'decisions', decision.id), {
        ...restored,
        conflict: null,
        baseVersion: decision.version || 1,
        version: (decision.version || 1) + 1,
        lastEditedBy: currentEmail,
        editToken: crypto.randomUUID(),
        updatedAt: serverTimestamp(),
      }));
      if (written === undefined) return;
    } catch {
      setError('Could not resolve this conflict.');
    }
  };

  const syncChip = syncState === 'pending'
    ? <Chip icon={<SyncIcon />} color="warning" label="Pending sync" size="small" />
    : syncState === 'cached'
      ? <Chip color="default" label="Cached offline" size="small" />
      : <Chip color="success" label="Synced" size="small" />;

  return <Box>
    <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ xs: 'stretch', sm: 'center' }} gap={1.5} sx={{ mb: 2 }}>
      <Box><Typography variant="overline" color="primary" sx={{ fontWeight: 800 }}>Choose together</Typography><Typography variant="h5" sx={{ display: 'flex', gap: 1, alignItems: 'center' }}><DecisionIcon color="primary" />Decision Center</Typography></Box>
      <Stack direction="row" gap={1} alignItems="center">{syncChip}<Button variant="contained" startIcon={<AddIcon />} onClick={openCreate}>New decision</Button></Stack>
    </Stack>
    {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
    {sortedDecisions.length === 0 && <Card><CardContent><Typography variant="h6">No decisions yet</Typography><Typography color="text.secondary">Compare destinations, hotels, and activities with ranked group voting.</Typography><Button variant="contained" startIcon={<AddIcon />} onClick={openCreate} sx={{ mt: 2 }}>Create the first decision</Button></CardContent></Card>}
    <Stack spacing={2}>
      {sortedDecisions.map((decision) => {
        const ranking = currentRanking(decision);
        const scores = scoresFor(decision);
        const maxScore = Math.max(1, ...Object.values(scores));
        const confirmed = decision.options.find((option) => option.id === decision.confirmedOptionId);
        const expired = decision.deadlineAtMillis <= clock;
        return <Card key={decision.id} variant="outlined"><CardContent>
          <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" gap={1}>
            <Box><Stack direction="row" flexWrap="wrap" gap={1} alignItems="center"><Typography variant="h6">{decision.title}</Typography><Chip size="small" label={decision.kind} /><Chip size="small" color={decision.status === 'confirmed' ? 'success' : expired ? 'warning' : 'primary'} label={decision.status === 'confirmed' ? 'Confirmed' : expired ? 'Voting ended' : 'Open'} /></Stack><Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>Deadline: {new Date(decision.deadlineAtMillis).toLocaleString()} · {Object.keys(decision.votes || {}).length} voter{Object.keys(decision.votes || {}).length === 1 ? '' : 's'} · Created by {userLabel(decision.createdBy)}</Typography></Box>
            {decision.createdBy === currentEmail && <Stack direction="row">{decision.status === 'open' && <IconButton aria-label="Edit decision" onClick={() => openEdit(decision)}><EditIcon /></IconButton>}<IconButton color="error" aria-label="Delete decision" onClick={() => { if (window.confirm(`Delete “${decision.title}”?`)) void runWriteOnce(`decision-delete:${tripId}:${decision.id}`, () => deleteDoc(doc(db, 'trips', tripId, 'decisions', decision.id))); }}><DeleteIcon /></IconButton></Stack>}
          </Stack>
          {decision.conflict && <Alert severity="warning" sx={{ mt: 1.5 }} action={<Stack direction="row"><Button size="small" onClick={() => void resolveConflict(decision, true)}>Restore earlier</Button><Button size="small" onClick={() => void resolveConflict(decision, false)}>Keep current</Button></Stack>}>Another edit was saved while this item was offline. Review and choose a version.</Alert>}
          {confirmed && <Alert icon={<ConfirmIcon />} severity="success" sx={{ mt: 1.5 }}><strong>Final choice:</strong> {confirmed.label}</Alert>}
          <Stack spacing={1.25} sx={{ mt: 2 }}>
            {decision.options.map((option) => {
              const rank = ranking.indexOf(option.id);
              return <Box key={option.id} sx={{ p: 1.25, border: 1, borderColor: rank >= 0 ? 'primary.main' : 'divider', borderRadius: 1.5 }}>
                <Stack direction="row" justifyContent="space-between" gap={1} alignItems="center"><Box sx={{ minWidth: 0 }}><Typography sx={{ fontWeight: 700 }}>{option.label}</Typography>{option.details && <Typography variant="body2" color="text.secondary">{option.details}</Typography>}</Box><Stack direction="row" alignItems="center" gap={0.5}>{rank >= 0 ? <Chip size="small" color="primary" label={`#${rank + 1}`} /> : !isClosed(decision) && <Button size="small" onClick={() => addRank(decision, option.id)}>Rank</Button>}</Stack></Stack>
                <LinearProgress variant="determinate" value={(scores[option.id] / maxScore) * 100} sx={{ mt: 1, height: 6, borderRadius: 3 }} /><Typography variant="caption" color="text.secondary">{scores[option.id]} ranked point{scores[option.id] === 1 ? '' : 's'}</Typography>
              </Box>;
            })}
          </Stack>
          {!isClosed(decision) && <Box sx={{ mt: 2 }}><Typography variant="subtitle2">Your ranked choices</Typography>{ranking.length === 0 ? <Typography variant="body2" color="text.secondary">Tap Rank beside choices in your preferred order.</Typography> : <Stack spacing={0.5} sx={{ mt: 1 }}>{ranking.map((optionId, index) => <Stack key={optionId} direction="row" alignItems="center" gap={0.5}><Chip color="primary" variant="outlined" label={`#${index + 1} ${decision.options.find((option) => option.id === optionId)?.label || 'Choice'}`} /><Tooltip title="Move up"><span><IconButton size="small" disabled={index === 0} onClick={() => moveRank(decision, optionId, -1)}><UpIcon /></IconButton></span></Tooltip><Tooltip title="Move down"><span><IconButton size="small" disabled={index === ranking.length - 1} onClick={() => moveRank(decision, optionId, 1)}><DownIcon /></IconButton></span></Tooltip><IconButton size="small" aria-label="Remove from ranking" onClick={() => updateRanking(decision, ranking.filter((id) => id !== optionId))}><RemoveIcon /></IconButton></Stack>)}</Stack>}<Button variant="contained" size="small" sx={{ mt: 1.5 }} disabled={ranking.length === 0} onClick={() => void saveRanking(decision)}>Save ranking</Button></Box>}
          {decision.status !== 'confirmed' && decision.createdBy === currentEmail && <Button sx={{ mt: 2 }} startIcon={<ConfirmIcon />} variant="outlined" onClick={() => { setConfirming(decision); const top = [...decision.options].sort((a, b) => scores[b.id] - scores[a.id])[0]; setConfirmedOptionId(top?.id || ''); }}>Confirm final choice</Button>}
        </CardContent></Card>;
      })}
    </Stack>

    <ResponsiveFormDialog open={editorOpen} onClose={() => setEditorOpen(false)} title={editing ? 'Edit decision' : 'New group decision'} actions={<><Button onClick={() => setEditorOpen(false)}>Cancel</Button><Button variant="contained" onClick={() => void saveDecision()}>Save</Button></>}><Stack spacing={2}><TextField required label="Question" value={title} onChange={(event) => setTitle(event.target.value)} inputProps={{ maxLength: 160 }} /><FormControl fullWidth><InputLabel>Type</InputLabel><Select value={kind} label="Type" onChange={(event) => setKind(event.target.value as DecisionKind)}><MenuItem value="destination">Destination</MenuItem><MenuItem value="hotel">Hotel</MenuItem><MenuItem value="activity">Activity</MenuItem><MenuItem value="other">Other</MenuItem></Select></FormControl><TextField required type="datetime-local" label="Voting deadline" value={deadline} onChange={(event) => setDeadline(event.target.value)} InputLabelProps={{ shrink: true }} />{options.map((option, index) => <Stack key={option.id} direction="row" gap={1} alignItems="flex-start"><Stack spacing={1} sx={{ flex: 1 }}><TextField required label={`Choice ${index + 1}`} value={option.label} onChange={(event) => setOptions((current) => current.map((item) => item.id === option.id ? { ...item, label: event.target.value } : item))} /><TextField label="Optional details" value={option.details || ''} onChange={(event) => setOptions((current) => current.map((item) => item.id === option.id ? { ...item, details: event.target.value } : item))} /></Stack><IconButton disabled={options.length <= 2} aria-label="Remove choice" onClick={() => setOptions((current) => current.filter((item) => item.id !== option.id))}><DeleteIcon /></IconButton></Stack>)}<Button startIcon={<AddIcon />} disabled={options.length >= 10} onClick={() => setOptions((current) => [...current, newOption()])}>Add choice</Button></Stack></ResponsiveFormDialog>
    <Dialog open={Boolean(confirming)} onClose={() => setConfirming(null)} fullWidth maxWidth="xs"><DialogTitle>Confirm final decision</DialogTitle><DialogContent><FormControl fullWidth sx={{ mt: 1 }}><InputLabel>Selected choice</InputLabel><Select value={confirmedOptionId} label="Selected choice" onChange={(event) => setConfirmedOptionId(event.target.value)}>{confirming?.options.map((option) => <MenuItem key={option.id} value={option.id}>{option.label}</MenuItem>)}</Select></FormControl></DialogContent><DialogActions><Button onClick={() => setConfirming(null)}>Cancel</Button><Button variant="contained" startIcon={<ConfirmIcon />} onClick={() => void confirmDecision()}>Confirm</Button></DialogActions></Dialog>
  </Box>;
};

export default DecisionCenterTab;
