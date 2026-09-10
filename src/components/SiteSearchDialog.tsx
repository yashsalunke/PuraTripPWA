import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Chip,
  CircularProgress,
  Dialog,
  DialogContent,
  DialogTitle,
  FormControl,
  IconButton,
  InputAdornment,
  InputLabel,
  List,
  ListItemButton,
  ListItemText,
  MenuItem,
  Select,
  Stack,
  TextField,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import { Close, Refresh, Search as SearchIcon } from '@mui/icons-material';
import { collection, getDocs, type DocumentData } from 'firebase/firestore';
import { useNavigate } from 'react-router-dom';
import { db } from '../firebase/config';
import { useDataCache } from '../contexts/DataCacheContext';

interface SiteSearchDialogProps {
  open: boolean;
  onClose: () => void;
  tripIdFilter?: string;
}

interface SearchItem {
  id: string;
  tripId: string;
  tripName: string;
  type: string;
  title: string;
  text: string;
  section: string;
}

const SEARCH_COLLECTIONS = [
  ['expenses', 'Expense', 'finances'],
  ['payments', 'Payment', 'finances'],
  ['photos', 'Media', 'media'],
  ['documents', 'Document', 'docs'],
  ['messages', 'Chat', 'chat'],
  ['itinerary', 'Itinerary', 'itinerary'],
  ['decisions', 'Decision', 'decisions'],
  ['emergencyPack', 'Emergency', 'emergency'],
  ['checklist', 'Checklist', 'checklist'],
] as const;

const stripHtml = (value: string) => value.replace(/<[^>]+>/g, ' ');

const flattenText = (value: unknown): string => {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) return value.map(flattenText).join(' ');
  if (typeof value === 'object') {
    return Object.entries(value as Record<string, unknown>)
      .filter(([key]) => !['url', 'thumbnailUrl', 'storagePath', 'thumbnailStoragePath'].includes(key))
      .map(([, item]) => flattenText(item))
      .join(' ');
  }
  return '';
};

const resultTitle = (type: string, data: DocumentData) => {
  if (type === 'Expense') return data.description || 'Expense';
  if (type === 'Payment') return `${data.fromUser || data.from || 'Member'} paid ${data.toUser || data.to || 'member'}`;
  if (type === 'Media') return data.name || data.caption || 'Media item';
  if (type === 'Document') return data.name || 'Document';
  if (type === 'Chat') return data.text || data.pollQuestion || 'Chat message';
  if (type === 'Itinerary') return data.title || 'Trip activity';
  if (type === 'Decision') return data.title || 'Group decision';
  if (type === 'Emergency') return data.title || data.contactName || 'Emergency item';
  if (type === 'Checklist') return data.title || data.text || 'Checklist item';
  return type;
};

const SiteSearchDialog: React.FC<SiteSearchDialogProps> = ({ open, onClose, tripIdFilter }) => {
  const navigate = useNavigate();
  const theme = useTheme();
  const fullScreen = useMediaQuery(theme.breakpoints.down('sm'));
  const { ready, trips, users } = useDataCache();
  const [term, setTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState('All');
  const [tripFilter, setTripFilter] = useState('All');
  const [items, setItems] = useState<SearchItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [partialError, setPartialError] = useState(false);
  const [loadedSignature, setLoadedSignature] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  const tripEntries = useMemo(
    () => Object.entries(trips)
      .filter(([tripId, data]) => Boolean(data.trip) && (!tripIdFilter || tripId === tripIdFilter))
      .sort((a, b) => (a[1].trip?.name || '').localeCompare(b[1].trip?.name || '')),
    [trips, tripIdFilter],
  );
  const signature = tripEntries.map(([tripId]) => tripId).join('|');

  useEffect(() => {
    if (!open || !ready || (loadedSignature === signature && refreshKey === 0)) return;
    let active = true;

    const load = async () => {
      setLoading(true);
      setPartialError(false);
      const nextItems: SearchItem[] = [];
      let failed = false;

      await Promise.all(tripEntries.map(async ([tripId, cached]) => {
        const trip = cached.trip;
        if (!trip) return;
        const tripName = trip.name || 'Untitled trip';
        const memberNames = (trip.users || []).map((email) => users[email]?.name || users[email]?.displayName || email).join(' ');
        nextItems.push({ id: `trip-${tripId}`, tripId, tripName, type: 'Trip', title: tripName, text: `${memberNames} ${stripHtml(trip.planner || '')}`, section: 'dashboard' });
        if (trip.planner) nextItems.push({ id: `planner-${tripId}`, tripId, tripName, type: 'Planner', title: 'Trip planner', text: stripHtml(trip.planner), section: 'planner' });

        const results = await Promise.allSettled(SEARCH_COLLECTIONS.map(async ([collectionName, type, section]) => {
          const snapshot = await getDocs(collection(db, 'trips', tripId, collectionName));
          snapshot.docs.forEach((document) => {
            const data = document.data();
            if (data.deletedAt) return;
            nextItems.push({
              id: `${collectionName}-${document.id}`,
              tripId,
              tripName,
              type,
              title: String(resultTitle(type, data)),
              text: flattenText(data),
              section,
            });
          });
        }));
        if (results.some((result) => result.status === 'rejected')) failed = true;
      }));

      if (!active) return;
      setItems(nextItems);
      setPartialError(failed);
      setLoadedSignature(signature);
      setRefreshKey(0);
      setLoading(false);
    };

    void load();
    return () => { active = false; };
  }, [open, ready, signature, loadedSignature, refreshKey, tripEntries, users]);

  const normalizedTerm = term.trim().toLocaleLowerCase();
  const results = useMemo(() => {
    if (normalizedTerm.length < 2) return [];
    return items.filter((item) => {
      const matchesTerm = `${item.title} ${item.text} ${item.tripName}`.toLocaleLowerCase().includes(normalizedTerm);
      return matchesTerm && (typeFilter === 'All' || item.type === typeFilter) && (tripFilter === 'All' || item.tripId === tripFilter);
    }).slice(0, 200);
  }, [items, normalizedTerm, tripFilter, typeFilter]);

  const types = useMemo(() => Array.from(new Set(items.map((item) => item.type))).sort(), [items]);
  const openResult = (item: SearchItem) => {
    onClose();
    navigate(`/trip/${item.tripId}?section=${item.section}`);
  };

  return (
    <Dialog open={open} onClose={onClose} fullScreen={fullScreen} fullWidth maxWidth="md" aria-labelledby="site-search-title">
      <DialogTitle id="site-search-title" sx={{ pr: 7 }}>
        {tripIdFilter ? 'Search this trip' : 'Search all my trips'}
        <IconButton aria-label="Close search" onClick={onClose} sx={{ position: 'absolute', right: 12, top: 12 }}><Close /></IconButton>
      </DialogTitle>
      <DialogContent dividers sx={{ px: { xs: 1.5, sm: 3 } }}>
        <TextField
          fullWidth
          autoFocus
          label={tripIdFilter ? 'Search this trip' : 'Search trips, expenses, plans, chat and more'}
          value={term}
          onChange={(event) => setTerm(event.target.value)}
          InputProps={{ startAdornment: <InputAdornment position="start"><SearchIcon /></InputAdornment> }}
        />
        <Stack direction="row" spacing={1} sx={{ mt: 1.5 }}>
          {!tripIdFilter && (
            <FormControl fullWidth size="small">
              <InputLabel>Trip</InputLabel>
              <Select value={tripFilter} label="Trip" onChange={(event) => setTripFilter(event.target.value)}>
                <MenuItem value="All">All my trips</MenuItem>
                {tripEntries.map(([tripId, data]) => <MenuItem key={tripId} value={tripId}>{data.trip?.name || 'Untitled trip'}</MenuItem>)}
              </Select>
            </FormControl>
          )}
          <FormControl fullWidth size="small">
            <InputLabel>Type</InputLabel>
            <Select value={typeFilter} label="Type" onChange={(event) => setTypeFilter(event.target.value)}>
              <MenuItem value="All">All content</MenuItem>
              {types.map((type) => <MenuItem key={type} value={type}>{type}</MenuItem>)}
            </Select>
          </FormControl>
          <Tooltip title="Refresh search data">
            <span><IconButton aria-label="Refresh search data" disabled={loading} onClick={() => setRefreshKey((value) => value + 1)}><Refresh /></IconButton></span>
          </Tooltip>
        </Stack>

        {partialError && <Alert severity="warning" sx={{ mt: 1.5 }}>Some trip content could not be loaded. Cached and available results are still shown.</Alert>}
        {loading && <Stack direction="row" spacing={1} alignItems="center" sx={{ mt: 2 }}><CircularProgress size={20} /><Typography variant="body2">Loading your trips...</Typography></Stack>}
        {!loading && ready && tripEntries.length === 0 && <Alert severity="info" sx={{ mt: 2 }}>You do not have any trips to search yet.</Alert>}
        {!loading && normalizedTerm.length < 2 && tripEntries.length > 0 && <Typography color="text.secondary" sx={{ mt: 2 }}>Enter at least 2 characters. {tripIdFilter ? 'Only this trip will be searched.' : 'Search is limited to trips you belong to.'}</Typography>}
        {!loading && normalizedTerm.length >= 2 && (
          <Box sx={{ mt: 2 }}>
            <Chip size="small" label={`${results.length}${results.length === 200 ? '+' : ''} result${results.length === 1 ? '' : 's'}`} />
            <List sx={{ mt: 0.5 }}>
              {results.length === 0 && <Typography color="text.secondary" sx={{ py: 2 }}>No matches found.</Typography>}
              {results.map((item) => (
                <ListItemButton key={`${item.tripId}-${item.id}`} onClick={() => openResult(item)} divider>
                  <ListItemText primary={item.title} secondary={`${item.tripName} · ${item.type}`} primaryTypographyProps={{ noWrap: true }} secondaryTypographyProps={{ noWrap: true }} />
                </ListItemButton>
              ))}
            </List>
          </Box>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default SiteSearchDialog;
