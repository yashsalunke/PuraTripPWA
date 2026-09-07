import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Box, Card, CardContent, Chip, CircularProgress, FormControl, InputAdornment, InputLabel, List, ListItem, ListItemText, MenuItem, Select, Stack, TextField, Typography } from '@mui/material';
import { Search as SearchIcon } from '@mui/icons-material';
import { collection, onSnapshot, orderBy, query } from 'firebase/firestore';
import { db } from '../firebase/config';

interface SearchItem { id: string; type: string; title: string; text: string; }
interface TripSearchTabProps { tripId: string; planner: string; expenses: Array<{ id: string; description: string; category?: string; paidBy: string }>; documents: Array<{ id: string; name?: string; type?: string }>; getUserName: (email: string) => string; }

const TripSearchTab: React.FC<TripSearchTabProps> = ({ tripId, planner, expenses, documents, getUserName }) => {
  const [term, setTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState('All');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [messages, setMessages] = useState<SearchItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const messagesQuery = query(collection(db, 'trips', tripId, 'messages'), orderBy('timestamp', 'desc'));
    return onSnapshot(messagesQuery, (snapshot) => {
      setMessages(snapshot.docs.map((item) => {
        const data = item.data();
        return { id: item.id, type: 'Chat', title: data.sender ? getUserName(data.sender) : 'Chat', text: String(data.text || '') };
      }));
      setLoading(false);
    }, () => { setError('Chat search is unavailable right now.'); setLoading(false); });
  }, [tripId, getUserName]);

  const allItems = useMemo<SearchItem[]>(() => [
    ...(planner ? [{ id: 'planner', type: 'Planner', title: 'Trip planner', text: planner.replace(/<[^>]+>/g, ' ') }] : []),
    ...expenses.map((expense) => ({ id: expense.id, type: 'Expense', title: expense.description, text: `${expense.description} ${expense.category || 'Other'} ${getUserName(expense.paidBy)}` })),
    ...documents.map((document) => ({ id: document.id, type: 'Document', title: document.name || 'Untitled document', text: `${document.name || ''} ${document.type || ''}` })),
    ...messages,
  ], [planner, expenses, documents, messages, getUserName]);
  const categories = Array.from(new Set(expenses.map((expense) => expense.category || 'Other'))).sort();
  const results = allItems.filter((item) => {
    const matchesTerm = !term.trim() || `${item.title} ${item.text}`.toLowerCase().includes(term.trim().toLowerCase());
    const matchesType = typeFilter === 'All' || item.type === typeFilter;
    const matchesCategory = categoryFilter === 'All' || item.type !== 'Expense' || item.text.toLowerCase().includes(categoryFilter.toLowerCase());
    return matchesTerm && matchesType && matchesCategory;
  });
  const hasFilter = Boolean(term.trim() || typeFilter !== 'All' || categoryFilter !== 'All');

  return <Box>
    <Typography variant="overline" color="primary" sx={{ fontWeight: 800 }}>Find anything</Typography>
    <Typography variant="h5" sx={{ mb: 2 }}>Trip Search</Typography>
    <TextField fullWidth autoFocus label="Search chat, documents, expenses and planner" value={term} onChange={(event) => setTerm(event.target.value)} InputProps={{ startAdornment: <InputAdornment position="start"><SearchIcon /></InputAdornment> }} />
    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ mt: 1.5 }}>
      <FormControl fullWidth><InputLabel>Content type</InputLabel><Select value={typeFilter} label="Content type" onChange={(event) => setTypeFilter(event.target.value)}><MenuItem value="All">All content</MenuItem><MenuItem value="Planner">Planner</MenuItem><MenuItem value="Expense">Expenses</MenuItem><MenuItem value="Document">Documents</MenuItem><MenuItem value="Chat">Chat</MenuItem></Select></FormControl>
      <FormControl fullWidth disabled={categories.length === 0}><InputLabel>Expense category</InputLabel><Select value={categoryFilter} label="Expense category" onChange={(event) => setCategoryFilter(event.target.value)}><MenuItem value="All">All categories</MenuItem>{categories.map((category) => <MenuItem key={category} value={category}>{category}</MenuItem>)}</Select></FormControl>
    </Stack>
    {error && <Alert severity="warning" sx={{ mt: 2 }}>{error}</Alert>}
    {loading && <CircularProgress size={24} sx={{ mt: 2 }} />}
    {hasFilter && !loading && <Card sx={{ mt: 2 }}><CardContent><Stack direction="row" spacing={1} sx={{ mb: 1 }}><Chip label={`${results.length} result${results.length === 1 ? '' : 's'}`} size="small" />{typeFilter !== 'All' && <Chip label={typeFilter} size="small" onDelete={() => setTypeFilter('All')} />}{categoryFilter !== 'All' && <Chip label={categoryFilter} size="small" onDelete={() => setCategoryFilter('All')} />}</Stack><List>{results.length === 0 && <ListItem><ListItemText primary="No matches" secondary="Try another keyword or filter." /></ListItem>}{results.map((item) => <ListItem key={`${item.type}-${item.id}`}><ListItemText primary={item.title} secondary={`${item.type} · ${item.text}`} /></ListItem>)}</List></CardContent></Card>}
  </Box>;
};

export default TripSearchTab;
