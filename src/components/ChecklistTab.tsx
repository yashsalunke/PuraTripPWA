import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert, Box, Button, Card, CardContent, Checkbox, FormControl, IconButton,
  InputLabel, List, ListItem, ListItemText, MenuItem, Select, Stack, TextField,
  Typography,
} from '@mui/material';
import { Add as AddIcon, Delete as DeleteIcon, Checklist as ChecklistIcon } from '@mui/icons-material';
import { addDoc, collection, deleteDoc, doc, onSnapshot, orderBy, query, serverTimestamp, updateDoc } from 'firebase/firestore';
import { db } from '../firebase/config';
import { runWriteOnce } from '../utils/writeGate';

interface ChecklistItem {
  id: string;
  title: string;
  kind?: 'packing' | 'booking' | 'shopping' | 'responsibility';
  assignedTo?: string;
  completed?: boolean;
  createdAt?: { toDate?: () => Date };
}

interface ChecklistTabProps {
  tripId: string;
  users: Record<string, { name?: string }>;
}

const ChecklistTab: React.FC<ChecklistTabProps> = ({ tripId, users }) => {
  const [items, setItems] = useState<ChecklistItem[]>([]);
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<ChecklistItem['kind']>('packing');
  const [assignedTo, setAssignedTo] = useState('');
  const [error, setError] = useState('');
  const sortedUsers = useMemo(() => Object.keys(users).sort((a, b) => (users[a]?.name || a).localeCompare(users[b]?.name || b)), [users]);

  useEffect(() => {
    const checklistQuery = query(collection(db, 'trips', tripId, 'checklist'), orderBy('createdAt', 'desc'));
    return onSnapshot(checklistQuery, (snapshot) => {
      setItems(snapshot.docs.map((item) => ({ id: item.id, ...item.data() } as ChecklistItem)));
    }, () => setError('Could not load the shared checklist.'));
  }, [tripId]);

  const addItem = async () => {
    const trimmed = title.trim();
    if (!trimmed) return;
    try {
      setError('');
      await runWriteOnce(`checklist-add:${tripId}:${trimmed}:${assignedTo}:${kind}`, () => addDoc(collection(db, 'trips', tripId, 'checklist'), {
        title: trimmed,
        kind,
        assignedTo: assignedTo || null,
        completed: false,
        createdAt: serverTimestamp(),
      }));
      setTitle('');
    } catch {
      setError('Could not add this checklist item.');
    }
  };

  const updateItem = (item: ChecklistItem, completed: boolean) => updateDoc(doc(db, 'trips', tripId, 'checklist', item.id), { completed });
  const removeItem = (item: ChecklistItem) => deleteDoc(doc(db, 'trips', tripId, 'checklist', item.id));
  const labelFor = (email?: string) => email ? users[email]?.name || email : 'Anyone';

  return (
    <Box>
      <Typography variant="overline" color="primary" sx={{ fontWeight: 800 }}>Prepare</Typography>
      <Typography variant="h5" sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}><ChecklistIcon color="primary" /> Shared Checklist</Typography>
      <Card sx={{ mb: 2 }}><CardContent>
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5}>
          <TextField fullWidth label="Add packing, booking, shopping or responsibility" value={title} onChange={(event) => setTitle(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') void addItem(); }} />
          <FormControl sx={{ minWidth: 150 }}><InputLabel>Type</InputLabel><Select value={kind} label="Type" onChange={(event) => setKind(event.target.value as ChecklistItem['kind'])}><MenuItem value="packing">Packing</MenuItem><MenuItem value="booking">Booking</MenuItem><MenuItem value="shopping">Shopping</MenuItem><MenuItem value="responsibility">Responsibility</MenuItem></Select></FormControl>
          <FormControl sx={{ minWidth: 180 }}><InputLabel>Assign to</InputLabel><Select value={assignedTo} label="Assign to" onChange={(event) => setAssignedTo(event.target.value)}><MenuItem value="">Anyone</MenuItem>{sortedUsers.map((email) => <MenuItem key={email} value={email}>{users[email]?.name || email}</MenuItem>)}</Select></FormControl>
          <Button variant="contained" startIcon={<AddIcon />} onClick={() => void addItem()} sx={{ minWidth: 120 }}>Add</Button>
        </Stack>
      </CardContent></Card>
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      <Card><List>
        {items.length === 0 && <ListItem sx={{ py: { xs: 2, sm: 3 } }}><ListItemText primary="Nothing added yet" secondary="Keep packing, bookings, shopping, and group responsibilities in one place. Add your first task above." /></ListItem>}
        {items.map((item) => <ListItem key={item.id} secondaryAction={<IconButton edge="end" aria-label="Delete checklist item" onClick={() => void removeItem(item)}><DeleteIcon /></IconButton>}>
          <Checkbox checked={Boolean(item.completed)} onChange={(event) => void updateItem(item, event.target.checked)} />
          <ListItemText primary={item.title} secondary={`${item.kind || 'Task'} · ${labelFor(item.assignedTo)}`} sx={{ textDecoration: item.completed ? 'line-through' : 'none' }} />
        </ListItem>)}
      </List></Card>
    </Box>
  );
};

export default ChecklistTab;
