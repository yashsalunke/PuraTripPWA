/* eslint-disable @typescript-eslint/no-explicit-any */
import React, { useState } from 'react';
import { Badge, Box, Button, Chip, Dialog, DialogContent, DialogTitle, Divider, IconButton, List, ListItem, ListItemText, Typography, Stack } from '@mui/material';
import { Close as CloseIcon, DoneAll as DoneAllIcon, Notifications as NotificationsIcon } from '@mui/icons-material';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, db } from '../firebase/config';
import { collection, getDocs, limit, onSnapshot, orderBy, query, startAfter, where, type QueryDocumentSnapshot, type DocumentData } from 'firebase/firestore';
import type { AppNotification } from '../utils/notificationManager';
import { deleteNotification, markAllNotificationsAsRead, markNotificationAsRead } from '../utils/notificationManager';
import { useNavigate } from 'react-router-dom';
import { usePrivacy } from '../contexts/PrivacyContext';

const PAGE_SIZE = 15;
const NotificationCenter: React.FC<{ tripIdFilter?: string }> = ({ tripIdFilter }) => {
  const { allowed } = usePrivacy();
  const [user, setUser] = useState<User | null>(null);
  const [open, setOpen] = useState(false);
  const [history, setHistory] = useState(false);
  const [rows, setRows] = useState<AppNotification[]>([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(false);
  const [more, setMore] = useState(true);
  const [last, setLast] = useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const navigate = useNavigate();

  React.useEffect(() => onAuthStateChanged(auth, setUser), []);
  React.useEffect(() => {
    if (!user?.email || !allowed) return;
    const unreadQuery = query(collection(db, 'notifications'), where('userEmail', '==', user.email), where('read', '==', false), orderBy('createdAt', 'desc'), limit(50));
    return onSnapshot(unreadQuery, (snapshot) => setUnread(snapshot.size));
  }, [user?.email, allowed]);

  const load = async (reset = false, readOnly = history) => {
    if (!user?.email || loading || (!reset && !more)) return;
    setLoading(true);
    try {
      const constraints: any[] = [where('userEmail', '==', user.email)];
      if (readOnly) constraints.push(where('read', '==', true));
      if (tripIdFilter) constraints.push(where('tripId', '==', tripIdFilter));
      constraints.push(orderBy('createdAt', 'desc'), limit(PAGE_SIZE));
      if (!reset && last) constraints.push(startAfter(last));
      const snapshot = await getDocs(query(collection(db, 'notifications'), ...constraints));
      const next = snapshot.docs.map((item) => ({ id: item.id, ...item.data(), createdAt: item.data().createdAt?.toDate?.() || item.data().createdAt } as AppNotification));
      setRows((current) => reset ? next : [...current, ...next]);
      setLast(snapshot.docs.at(-1) || null);
      setMore(snapshot.docs.length === PAGE_SIZE);
    } finally { setLoading(false); }
  };

  const openCenter = () => { setOpen(true); setHistory(false); setLast(null); void load(true, false); };
  const openHistory = () => { setHistory(true); setLast(null); void load(true, true); };
  const markAll = async () => { if (!user?.email) return; await markAllNotificationsAsRead(user.email, tripIdFilter); setRows((items) => items.map((item) => ({ ...item, read: true }))); setUnread(0); };
  const click = async (item: AppNotification) => {
    if (!item.read) { await markNotificationAsRead(item.id); setRows((items) => items.map((row) => row.id === item.id ? { ...row, read: true } : row)); setUnread((value) => Math.max(0, value - 1)); }
    if (item.announcementId) {
      window.dispatchEvent(new CustomEvent('puratrip:open-announcement', { detail: { announcementId: item.announcementId, title: item.title, body: item.message, mediaUrls: item.mediaUrls } }));
      return;
    }
    if (!item.tripId) return;
    const sectionByType: Record<string, string> = {
      planner_updated: 'planner', trip_plan_changed: 'planner', itinerary_reminder: 'itinerary',
      media_uploaded: 'media', photo_added: 'media', chat_message: 'chat', chat_mention: 'chat',
      user_added_to_trip: 'people', user_joined_trip: 'people', user_removed_from_trip: 'people',
      trip_name_changed: 'dashboard', trip_deleted: 'dashboard',
      expense_added: 'finances', expense_updated: 'finances', expense_deleted: 'finances',
      payment_added: 'finances', payment_updated: 'finances', payment_deleted: 'finances',
      user_settled: 'finances', debt_settled: 'finances',
    };
    const params = new URLSearchParams({ section: sectionByType[item.type] || 'dashboard' });
    if (item.relatedExpenseId) params.set('expense', item.relatedExpenseId);
    if (item.relatedPaymentId) params.set('payment', item.relatedPaymentId);
    navigate(`/trip/${encodeURIComponent(item.tripId)}?${params.toString()}`);
    setOpen(false);
  };
  const handleScroll = (event: React.UIEvent<HTMLDivElement>) => { const element = event.currentTarget; if (element.scrollHeight - element.scrollTop - element.clientHeight < 100) void load(); };

  return <>
    <IconButton onClick={openCenter} aria-label="Notifications" sx={{ width: 44, height: 44 }}><Badge badgeContent={unread} color="error"><NotificationsIcon /></Badge></IconButton>
    <Dialog open={open} onClose={() => setOpen(false)} fullWidth maxWidth="sm">
      <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between' }}>{history ? 'Previous notifications' : 'Notifications'}<IconButton onClick={() => setOpen(false)}><CloseIcon /></IconButton></DialogTitle>
      <Divider />
      <DialogContent onScroll={handleScroll} sx={{ p: 0, maxHeight: '65vh', overflowY: 'auto' }}>
        {!history && unread > 0 && <Button startIcon={<DoneAllIcon />} onClick={() => void markAll()} sx={{ m: 1 }}>Mark all as read</Button>}
        {rows.length === 0 && !loading ? <Typography sx={{ p: 3 }} color="text.secondary">No previous notifications yet</Typography> : <List>{rows.map((item) => <React.Fragment key={item.id}><ListItem component="div" onClick={() => void click(item)} sx={{ cursor: 'pointer' }}><ListItemText primary={<Typography fontWeight={item.read ? 400 : 700}>{item.title}</Typography>} secondary={<Box><Typography variant="body2">{item.message}</Typography><Stack direction="row" spacing={0.75} flexWrap="wrap" sx={{ mt: 0.75 }}>{item.relatedUser && <Chip size="small" label={item.relatedUser} />}{typeof item.amount === 'number' && <Chip size="small" color="warning" label={`₹${item.amount.toLocaleString('en-IN')}`} />}{item.dueAt && <Chip size="small" color="error" label={`Due ${item.dueAt instanceof Date ? item.dueAt.toLocaleDateString() : ''}`} />}</Stack><Typography variant="caption" color="text.secondary">{item.createdAt instanceof Date ? item.createdAt.toLocaleString() : ''}</Typography></Box>} /><IconButton edge="end" onClick={(event) => { event.stopPropagation(); void deleteNotification(item.id); setRows((items) => items.filter((row) => row.id !== item.id)); }}><CloseIcon fontSize="small" /></IconButton></ListItem><Divider /></React.Fragment>)}</List>}
        {loading && <Typography sx={{ p: 2 }} align="center">Loading…</Typography>}
        {!history && <Button fullWidth onClick={openHistory} sx={{ my: 1 }}>View previous notifications</Button>}
      </DialogContent>
    </Dialog>
  </>;
};
export default NotificationCenter;
/* eslint-disable @typescript-eslint/no-explicit-any */
