// Reads are user-scoped; announcement logs prevent repeated presentation after
// a user has acknowledged an item.
import React, { useEffect, useState } from 'react';
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Typography } from '@mui/material';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, db } from '../firebase/config';
import { isAdminEmail } from '../utils/admin';
import { collection, doc, getDoc, getDocs, limit, orderBy, query, setDoc, Timestamp } from 'firebase/firestore';

type Announcement = { id: string; title: string; body: string; mediaUrls?: string[]; createdAt?: Timestamp; publishedAt?: Timestamp };

const AnnouncementService: React.FC = () => {
  const [user, setUser] = useState<User | null>(null);
  const [announcement, setAnnouncement] = useState<Announcement | null>(null);
  const [open, setOpen] = useState(false);

  const showAnnouncement = async (id?: string, fallback?: { title?: string; body?: string; mediaUrls?: string[] }) => {
    if (!auth.currentUser) {
      if (id && fallback?.title && fallback.body) {
        setAnnouncement({ id, title: fallback.title, body: fallback.body, mediaUrls: fallback.mediaUrls });
        setOpen(true);
      }
      return;
    }
    try {
      const snapshot = id
        ? await getDoc(doc(db, 'announcements', id))
        : (await getDocs(query(collection(db, 'announcements'), orderBy('publishedAt', 'desc'), limit(1)))).docs[0];
      if (snapshot?.exists()) {
        setAnnouncement({ id: snapshot.id, ...snapshot.data() } as Announcement);
        setOpen(true);
        return;
      }
    } catch (error) { console.error('Could not load announcement record', error); }
    if (id && fallback?.title && fallback.body) {
      setAnnouncement({ id, title: fallback.title, body: fallback.body, mediaUrls: fallback.mediaUrls });
      setOpen(true);
    }
  };

  useEffect(() => onAuthStateChanged(auth, setUser), []);
  useEffect(() => {
    const listener = (event: Event) => { const detail = (event as CustomEvent<{ announcementId?: string; title?: string; body?: string; mediaUrls?: string[] }>).detail; void showAnnouncement(detail?.announcementId, detail); };
    window.addEventListener('puratrip:open-announcement', listener);
    return () => window.removeEventListener('puratrip:open-announcement', listener);
  }, []);
  useEffect(() => {
    if (!user?.email) return;
    void (async () => {
      const announcementSnapshot = await getDocs(collection(db, 'announcements'));
      const latest = announcementSnapshot.docs.sort((left, right) => (right.data().publishedAt?.toMillis?.() || 0) - (left.data().publishedAt?.toMillis?.() || 0))[0];
      if (!latest) return;
      if (latest.data().audience === 'admins' && !(await isAdminEmail(user.email))) return;
      const logId = `${latest.id}_${user.uid}`;
      const log = await getDoc(doc(db, 'announcementLogs', logId));
      if (!log.exists()) await showAnnouncement(latest.id);
    })().catch((error) => console.error('Could not load announcement', error));
  }, [user?.email]);

  const close = async () => {
    setOpen(false);
    if (!user?.email || !announcement) return;
    await setDoc(doc(db, 'announcementLogs', `${announcement.id}_${user.uid}`), {
      announcementId: announcement.id,
      userEmail: user.email,
      seenAt: Timestamp.now(),
    });
  };

  return <Dialog open={open} onClose={close} fullWidth maxWidth="sm" PaperProps={{ sx: { borderRadius: 3 } }}>
    <DialogTitle sx={{ pb: 1 }}>{announcement?.title || 'Announcement'}</DialogTitle>
    <DialogContent dividers>
      <Alert severity="info" sx={{ mb: 2 }}>A new update is available in PuraTrip.</Alert>
      <Box sx={{ whiteSpace: 'pre-wrap', lineHeight: 1.7 }}><Typography>{announcement?.body}</Typography></Box>
      {announcement?.mediaUrls?.length ? <Box sx={{ display: 'grid', gap: 1.25, mt: 2 }}>{announcement.mediaUrls.map((url) => <Box key={url} component="img" src={url} alt="Announcement attachment" sx={{ width: '100%', maxHeight: 360, objectFit: 'contain', borderRadius: 2 }} />)}</Box> : null}
    </DialogContent>
    <DialogActions><Button variant="contained" onClick={() => void close()}>Got it</Button></DialogActions>
  </Dialog>;
};

export default AnnouncementService;
