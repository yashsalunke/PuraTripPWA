import React, { useEffect, useState } from 'react';
import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  List,
  ListItem,
  ListItemIcon,
  ListItemText,
  Typography,
} from '@mui/material';
import { AutoAwesome as AutoAwesomeIcon, CheckCircle as CheckCircleIcon } from '@mui/icons-material';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { auth, db } from '../firebase/config';
import { CURRENT_RELEASE } from '../config/releaseNotes';

const LOCAL_RELEASE_KEY = 'puratrip:lastSeenReleaseId';

const WhatsNewDialog: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);

      try {
        const localSeenRelease = window.localStorage.getItem(LOCAL_RELEASE_KEY);
        if (!currentUser) {
          setOpen(localSeenRelease !== CURRENT_RELEASE.id);
          return;
        }

        const userSnap = await getDoc(doc(db, 'users', currentUser.uid));
        const lastSeenReleaseId = userSnap.exists() ? userSnap.data().lastSeenReleaseId : null;
        // Authenticated users are tracked per account. A shared browser must not
        // hide a new release from a user who has not seen it yet.
        setOpen(lastSeenReleaseId !== CURRENT_RELEASE.id);
      } catch (error) {
        console.error('Failed to load release note status', error);
        setOpen(currentUser ? true : window.localStorage.getItem(LOCAL_RELEASE_KEY) !== CURRENT_RELEASE.id);
      }
    });

    return () => unsubscribe();
  }, []);

  const handleClose = async () => {
    setOpen(false);
    window.localStorage.setItem(LOCAL_RELEASE_KEY, CURRENT_RELEASE.id);

    if (!user) return;

    try {
      await setDoc(doc(db, 'users', user.uid), {
        lastSeenReleaseId: CURRENT_RELEASE.id,
      }, { merge: true });
    } catch (error) {
      console.error('Failed to save release note status', error);
    }
  };

  return (
    <Dialog open={open} onClose={handleClose} fullWidth maxWidth="sm">
      <DialogTitle>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <AutoAwesomeIcon color="primary" />
          <Box>
            <Typography variant="h6">{CURRENT_RELEASE.title}</Typography>
            <Typography variant="body2" color="text.secondary">{CURRENT_RELEASE.subtitle}</Typography>
          </Box>
        </Box>
      </DialogTitle>
      <DialogContent dividers>
        {CURRENT_RELEASE.sections.map((section) => (
          <Box key={section.title} sx={{ mb: 2.5 }}>
            <Typography variant="subtitle1" sx={{ fontWeight: 800, mb: 1 }}>
              {section.title}
            </Typography>
            <List dense disablePadding>
              {section.items.map((highlight) => (
                <ListItem key={highlight} disableGutters sx={{ alignItems: 'flex-start' }}>
                  <ListItemIcon sx={{ minWidth: 34, pt: 0.4 }}>
                    <CheckCircleIcon color="success" fontSize="small" />
                  </ListItemIcon>
                  <ListItemText primary={highlight} />
                </ListItem>
              ))}
            </List>
          </Box>
        ))}
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 2 }}>
        <Button variant="contained" onClick={handleClose}>
          Got it
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default WhatsNewDialog;
