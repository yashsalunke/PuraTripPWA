import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert, Box, Button, Card, CardContent, Chip, FormControl, IconButton, InputLabel, MenuItem, Select, Stack, TextField,
  Tooltip, Typography,
} from '@mui/material';
import {
  Add as AddIcon,
  AutoAwesome as AiIcon,
  ArrowDownward as DownIcon,
  ArrowUpward as UpIcon,
  CalendarMonth as CalendarIcon,
  Delete as DeleteIcon,
  DragIndicator as DragIcon,
  Edit as EditIcon,
  EventNote as ItineraryIcon,
  LocationOn as LocationIcon,
  NotificationsActive as ReminderIcon,
  Person as PersonIcon,
} from '@mui/icons-material';
import {
  addDoc, collection, deleteDoc, doc, onSnapshot, serverTimestamp, updateDoc, writeBatch,
} from 'firebase/firestore';
import { auth, db } from '../firebase/config';
import MobilePrimaryAction from './MobilePrimaryAction';
import ResponsiveFormDialog from './ResponsiveFormDialog';
import { runWriteOnce } from '../utils/writeGate';
import ItineraryAiChat from './ItineraryAiChat';

type ItineraryStatus = 'planned' | 'confirmed' | 'done' | 'cancelled';
type ReminderMinutes = 0 | 15 | 60 | 1440;

interface ItineraryItem {
  id: string;
  title: string;
  date: string;
  startTime: string;
  endTime?: string;
  location?: string;
  owner?: string;
  status: ItineraryStatus;
  notes?: string;
  order: number;
  reminderMinutes: ReminderMinutes;
  reminderAtMillis?: number | null;
  reminderSentAt?: unknown;
}

interface ItineraryTabProps {
  tripId: string;
  tripName: string;
  users: Record<string, { name?: string }>;
  aiEnabled: boolean;
}

interface ActivityForm {
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  location: string;
  owner: string;
  status: ItineraryStatus;
  notes: string;
  reminderMinutes: ReminderMinutes;
}

const today = () => {
  const current = new Date();
  return `${current.getFullYear()}-${String(current.getMonth() + 1).padStart(2, '0')}-${String(current.getDate()).padStart(2, '0')}`;
};

const emptyForm = (): ActivityForm => ({
  title: '',
  date: today(),
  startTime: '09:00',
  endTime: '',
  location: '',
  owner: '',
  status: 'planned',
  notes: '',
  reminderMinutes: 60,
});

const eventTime = (date: string, time: string) => new Date(`${date}T${time}:00`).getTime();

const reminderFields = (form: Pick<ActivityForm, 'date' | 'startTime' | 'reminderMinutes' | 'status'>) => {
  const active = form.reminderMinutes > 0 && form.status !== 'done' && form.status !== 'cancelled';
  const startsAtMillis = eventTime(form.date, form.startTime);
  return {
    eventAtMillis: startsAtMillis,
    reminderAtMillis: active ? startsAtMillis - form.reminderMinutes * 60_000 : null,
    reminderSentAt: null,
  };
};

const formatCalendarTime = (date: Date) => `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}T${String(date.getHours()).padStart(2, '0')}${String(date.getMinutes()).padStart(2, '0')}00`;

const statusColor: Record<ItineraryStatus, 'default' | 'primary' | 'success' | 'warning'> = {
  planned: 'default',
  confirmed: 'primary',
  done: 'success',
  cancelled: 'warning',
};

const ItineraryTab: React.FC<ItineraryTabProps> = ({ tripId, tripName, users, aiEnabled }) => {
  const [items, setItems] = useState<ItineraryItem[]>([]);
  const [form, setForm] = useState<ActivityForm>(emptyForm);
  const [editing, setEditing] = useState<ItineraryItem | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [aiOpen, setAiOpen] = useState(false);

  const sortedUsers = useMemo(
    () => Object.keys(users).sort((a, b) => (users[a]?.name || a).localeCompare(users[b]?.name || b)),
    [users],
  );

  const sortedItems = useMemo(() => [...items].sort((a, b) => (
    a.date.localeCompare(b.date) || a.order - b.order || a.startTime.localeCompare(b.startTime)
  )), [items]);

  const days = useMemo(() => {
    const grouped = new Map<string, ItineraryItem[]>();
    sortedItems.forEach((item) => grouped.set(item.date, [...(grouped.get(item.date) || []), item]));
    return [...grouped.entries()];
  }, [sortedItems]);

  useEffect(() => onSnapshot(collection(db, 'trips', tripId, 'itinerary'), (snapshot) => {
    setItems(snapshot.docs.map((item) => ({ id: item.id, ...item.data() } as ItineraryItem)));
    setError('');
  }, () => setError('Could not load the trip itinerary.')), [tripId]);

  const userLabel = (email?: string) => email ? users[email]?.name || email : 'Anyone';

  const openAdd = () => {
    setEditing(null);
    setForm(emptyForm());
    setDialogOpen(true);
  };

  const openEdit = (item: ItineraryItem) => {
    setEditing(item);
    setForm({
      title: item.title,
      date: item.date,
      startTime: item.startTime,
      endTime: item.endTime || '',
      location: item.location || '',
      owner: item.owner || '',
      status: item.status || 'planned',
      notes: item.notes || '',
      reminderMinutes: item.reminderMinutes || 0,
    });
    setDialogOpen(true);
  };

  const saveActivity = async () => {
    const title = form.title.trim();
    if (!title || !form.date || !form.startTime) {
      setError('Activity, date and start time are required.');
      return;
    }
    if (form.endTime && form.endTime <= form.startTime) {
      setError('End time must be after the start time.');
      return;
    }

    setSaving(true);
    setError('');
    const data = {
      ...form,
      title,
      location: form.location.trim(),
      notes: form.notes.trim(),
      owner: form.owner || null,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      updatedAt: serverTimestamp(),
      ...reminderFields(form),
    };
    try {
      if (editing) {
        const movedToAnotherDay = editing.date !== form.date;
        const newDayOrder = items
          .filter((item) => item.date === form.date && item.id !== editing.id)
          .reduce((max, item) => Math.max(max, item.order || 0), 0) + 1;
        await updateDoc(doc(db, 'trips', tripId, 'itinerary', editing.id), {
          ...data,
          ...(movedToAnotherDay ? { order: newDayOrder } : {}),
        });
      } else {
        const dayItems = items.filter((item) => item.date === form.date);
        await addDoc(collection(db, 'trips', tripId, 'itinerary'), {
          ...data,
          order: dayItems.reduce((max, item) => Math.max(max, item.order || 0), 0) + 1,
          createdBy: auth.currentUser?.email || null,
          createdAt: serverTimestamp(),
        });
      }
      setDialogOpen(false);
    } catch {
      setError('Could not save this itinerary activity.');
    } finally {
      setSaving(false);
    }
  };

  const removeActivity = async (item: ItineraryItem) => {
    if (!window.confirm(`Delete “${item.title}”?`)) return;
    try {
      await runWriteOnce(`itinerary-delete:${tripId}:${item.id}`, () => deleteDoc(doc(db, 'trips', tripId, 'itinerary', item.id)));
    } catch {
      setError('Could not delete this itinerary activity.');
    }
  };

  const reorderDay = async (ordered: ItineraryItem[]) => {
    const batch = writeBatch(db);
    ordered.forEach((item, index) => batch.update(doc(db, 'trips', tripId, 'itinerary', item.id), { order: index + 1, updatedAt: serverTimestamp() }));
    try {
      await runWriteOnce(`itinerary-reorder:${tripId}:${ordered.map((item) => item.id).join(',')}`, () => batch.commit());
    } catch {
      setError('Could not reorder these activities.');
    }
  };

  const moveItem = (item: ItineraryItem, direction: -1 | 1) => {
    const dayItems = sortedItems.filter((candidate) => candidate.date === item.date);
    const index = dayItems.findIndex((candidate) => candidate.id === item.id);
    const target = index + direction;
    if (target < 0 || target >= dayItems.length) return;
    [dayItems[index], dayItems[target]] = [dayItems[target], dayItems[index]];
    void reorderDay(dayItems);
  };

  const dropOn = (target: ItineraryItem) => {
    const dragged = items.find((item) => item.id === draggedId);
    setDraggedId(null);
    if (!dragged || dragged.id === target.id || dragged.date !== target.date) return;
    const dayItems = sortedItems.filter((item) => item.date === target.date && item.id !== dragged.id);
    dayItems.splice(dayItems.findIndex((item) => item.id === target.id), 0, dragged);
    void reorderDay(dayItems);
  };

  const updateStatus = async (item: ItineraryItem, status: ItineraryStatus) => {
    try {
      const reminderAtMillis = item.reminderSentAt || item.reminderMinutes === 0 || status === 'done' || status === 'cancelled'
        ? null
        : eventTime(item.date, item.startTime) - item.reminderMinutes * 60_000;
      await runWriteOnce(`itinerary-status:${tripId}:${item.id}:${status}`, () => updateDoc(doc(db, 'trips', tripId, 'itinerary', item.id), {
        status,
        updatedAt: serverTimestamp(),
        reminderAtMillis,
      }));
    } catch {
      setError('Could not update the activity status.');
    }
  };

  const addToGoogleCalendar = (item: ItineraryItem) => {
    const start = new Date(`${item.date}T${item.startTime}:00`);
    const end = item.endTime ? new Date(`${item.date}T${item.endTime}:00`) : new Date(start.getTime() + 60 * 60_000);
    const details = [item.notes, `Owner: ${userLabel(item.owner)}`, `PuraTrip: ${window.location.origin}/trip/${tripId}?section=itinerary`].filter(Boolean).join('\n\n');
    const params = new URLSearchParams({
      action: 'TEMPLATE',
      text: `${tripName}: ${item.title}`,
      dates: `${formatCalendarTime(start)}/${formatCalendarTime(end)}`,
      details,
      location: item.location || '',
      add: sortedUsers.filter((email) => email !== auth.currentUser?.email).join(','),
    });
    window.open(`https://calendar.google.com/calendar/render?${params.toString()}`, '_blank', 'noopener,noreferrer');
  };

  const dayLabel = (date: string) => new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(`${date}T12:00:00`));
  const reminderLabel = (minutes: ReminderMinutes) => ({ 0: 'No reminder', 15: '15 minutes before', 60: '1 hour before', 1440: '1 day before' }[minutes]);

  return (
    <Box sx={{ pb: { xs: 12, md: 0 } }}>
      <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ xs: 'stretch', sm: 'center' }} gap={1.5} sx={{ mb: 2 }}>
        <Box>
          <Typography variant="overline" color="primary" sx={{ fontWeight: 800 }}>Day by day</Typography>
          <Typography variant="h5" sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><ItineraryIcon color="primary" /> Trip Itinerary</Typography>
        </Box>
        <Button variant="contained" startIcon={<AddIcon />} onClick={openAdd} sx={{ display: { xs: 'none', md: 'inline-flex' } }}>Add activity</Button>
      </Stack>

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {aiEnabled && <Card variant="outlined" sx={{ mb: 2 }}><CardContent sx={{ p: { xs: 1.5, sm: 2.5 } }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ xs: 'flex-start', sm: 'center' }} gap={1}>
          <Box><Typography variant="h6" sx={{ display: 'flex', gap: 1, alignItems: 'center' }}><AiIcon color="primary" /> AI itinerary planner</Typography><Typography variant="body2" color="text.secondary">Ask for ideas, then add the activities you want to keep.</Typography></Box>
          <Button variant="outlined" onClick={() => setAiOpen((open) => !open)} aria-expanded={aiOpen} aria-controls="itinerary-ai-chat">{aiOpen ? 'Hide chat' : 'Ask AI'}</Button>
        </Stack>
        <Box id="itinerary-ai-chat" sx={{ display: aiOpen ? 'block' : 'none' }}><ItineraryAiChat tripId={tripId} /></Box>
      </CardContent></Card>}
      {items.length > 1 && <Alert severity="info" sx={{ mb: 2 }}>Drag activities within a day to reorder. On mobile, use the arrow buttons.</Alert>}

      {days.length === 0 && <Card><CardContent sx={{ p: { xs: 2, sm: 2.5 } }}><Typography variant="h6">No activities yet</Typography><Typography color="text.secondary" sx={{ mt: 0.5 }}>Build the trip one day at a time with schedules, owners, places, and reminders.</Typography><Button sx={{ mt: 2, display: { xs: 'none', md: 'inline-flex' } }} variant="outlined" startIcon={<AddIcon />} onClick={openAdd}>Add first activity</Button></CardContent></Card>}

      <Stack spacing={2}>
        {days.map(([date, dayItems]) => <Card key={date} variant="outlined">
          <CardContent sx={{ p: { xs: 1.5, sm: 2.5 } }}>
            <Typography variant="h6" sx={{ mb: 1.5 }}>{dayLabel(date)}</Typography>
            <Stack spacing={1}>
              {dayItems.map((item, index) => <Card
                key={item.id}
                draggable
                onDragStart={() => setDraggedId(item.id)}
                onDragEnd={() => setDraggedId(null)}
                onDragOver={(event) => event.preventDefault()}
                onDrop={() => dropOn(item)}
                sx={{ opacity: draggedId === item.id ? 0.55 : 1, border: 1, borderColor: 'divider', boxShadow: 0 }}
              >
                <CardContent sx={{ p: { xs: 1.25, sm: 1.75 }, '&:last-child': { pb: { xs: 1.25, sm: 1.75 } } }}>
                  <Stack direction="row" spacing={1} alignItems="flex-start">
                    <DragIcon color="disabled" sx={{ mt: 0.25, cursor: 'grab', display: { xs: 'none', sm: 'block' } }} />
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" gap={1}>
                        <Box>
                          <Typography variant="subtitle1" sx={{ fontWeight: 800, wordBreak: 'break-word' }}>{item.title}</Typography>
                          <Typography variant="body2" color="text.secondary">{item.startTime}{item.endTime ? `–${item.endTime}` : ''}</Typography>
                        </Box>
                        <Chip size="small" label={item.status[0].toUpperCase() + item.status.slice(1)} color={statusColor[item.status]} />
                      </Stack>
                      <Stack direction="row" flexWrap="wrap" gap={1} sx={{ mt: 1 }}>
                        {item.location && <Chip size="small" variant="outlined" icon={<LocationIcon />} label={item.location} />}
                        <Chip size="small" variant="outlined" icon={<PersonIcon />} label={userLabel(item.owner)} />
                        {item.reminderMinutes > 0 && <Chip size="small" variant="outlined" icon={<ReminderIcon />} label={reminderLabel(item.reminderMinutes)} />}
                      </Stack>
                      {item.notes && <Typography variant="body2" sx={{ mt: 1, whiteSpace: 'pre-wrap' }}>{item.notes}</Typography>}
                      <Stack direction="row" flexWrap="wrap" gap={0.5} alignItems="center" sx={{ mt: 1.25 }}>
                        <FormControl size="small" sx={{ minWidth: 124 }}><InputLabel>Status</InputLabel><Select value={item.status} label="Status" onChange={(event) => void updateStatus(item, event.target.value as ItineraryStatus)}><MenuItem value="planned">Planned</MenuItem><MenuItem value="confirmed">Confirmed</MenuItem><MenuItem value="done">Done</MenuItem><MenuItem value="cancelled">Cancelled</MenuItem></Select></FormControl>
                        <Tooltip title="Move up"><span><IconButton size="small" disabled={index === 0} onClick={() => moveItem(item, -1)}><UpIcon /></IconButton></span></Tooltip>
                        <Tooltip title="Move down"><span><IconButton size="small" disabled={index === dayItems.length - 1} onClick={() => moveItem(item, 1)}><DownIcon /></IconButton></span></Tooltip>
                        <Button size="small" startIcon={<CalendarIcon />} onClick={() => addToGoogleCalendar(item)}>Google Calendar</Button>
                        <IconButton size="small" aria-label="Edit activity" onClick={() => openEdit(item)}><EditIcon /></IconButton>
                        <IconButton size="small" color="error" aria-label="Delete activity" onClick={() => void removeActivity(item)}><DeleteIcon /></IconButton>
                      </Stack>
                    </Box>
                  </Stack>
                </CardContent>
              </Card>)}
            </Stack>
          </CardContent>
        </Card>)}
      </Stack>

      <MobilePrimaryAction label="Add Activity" icon={<AddIcon sx={{ mr: 1 }} />} onClick={openAdd} hidden={dialogOpen} />

      <ResponsiveFormDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        title={editing ? 'Edit activity' : 'Add itinerary activity'}
        submitting={saving}
        actions={<><Button onClick={() => setDialogOpen(false)} disabled={saving}>Cancel</Button><Button variant="contained" onClick={() => void saveActivity()} disabled={saving}>{saving ? 'Saving…' : 'Save activity'}</Button></>}
      >
          <Stack spacing={2}>
            <TextField required autoFocus label="Activity" value={form.title} onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))} inputProps={{ maxLength: 120 }} />
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
              <TextField required fullWidth label="Date" type="date" value={form.date} onChange={(event) => setForm((current) => ({ ...current, date: event.target.value }))} InputLabelProps={{ shrink: true }} />
              <TextField required fullWidth label="Start" type="time" value={form.startTime} onChange={(event) => setForm((current) => ({ ...current, startTime: event.target.value }))} InputLabelProps={{ shrink: true }} />
              <TextField fullWidth label="End" type="time" value={form.endTime} onChange={(event) => setForm((current) => ({ ...current, endTime: event.target.value }))} InputLabelProps={{ shrink: true }} />
            </Stack>
            <TextField label="Location" value={form.location} onChange={(event) => setForm((current) => ({ ...current, location: event.target.value }))} inputProps={{ maxLength: 200 }} />
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
              <FormControl fullWidth><InputLabel>Owner</InputLabel><Select value={form.owner} label="Owner" onChange={(event) => setForm((current) => ({ ...current, owner: event.target.value }))}><MenuItem value="">Anyone</MenuItem>{sortedUsers.map((email) => <MenuItem key={email} value={email}>{userLabel(email)}</MenuItem>)}</Select></FormControl>
              <FormControl fullWidth><InputLabel>Status</InputLabel><Select value={form.status} label="Status" onChange={(event) => setForm((current) => ({ ...current, status: event.target.value as ItineraryStatus }))}><MenuItem value="planned">Planned</MenuItem><MenuItem value="confirmed">Confirmed</MenuItem><MenuItem value="done">Done</MenuItem><MenuItem value="cancelled">Cancelled</MenuItem></Select></FormControl>
            </Stack>
            <FormControl fullWidth><InputLabel>Reminder</InputLabel><Select value={form.reminderMinutes} label="Reminder" onChange={(event) => setForm((current) => ({ ...current, reminderMinutes: Number(event.target.value) as ReminderMinutes }))}><MenuItem value={0}>No reminder</MenuItem><MenuItem value={15}>15 minutes before</MenuItem><MenuItem value={60}>1 hour before</MenuItem><MenuItem value={1440}>1 day before</MenuItem></Select></FormControl>
            <TextField multiline minRows={3} label="Notes" value={form.notes} onChange={(event) => setForm((current) => ({ ...current, notes: event.target.value }))} inputProps={{ maxLength: 2000 }} />
          </Stack>
      </ResponsiveFormDialog>
    </Box>
  );
};

export default ItineraryTab;
