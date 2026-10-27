// Notification work must respect consent and topic preferences before delivery.
// src/components/NotificationService.tsx
import React, { useEffect, useState } from 'react';
import { Button, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle } from '@mui/material';
import { arrayUnion, doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { toast } from 'react-toastify';
import { auth, db, requestNotificationPermission, subscribeToForegroundMessages, syncNotificationToken } from '../firebase/config';
import { usePrivacy } from '../contexts/PrivacyContext';

const NotificationService: React.FC = () => {
  const { user, allowed, preferences } = usePrivacy();
  const [permissionOpen, setPermissionOpen] = useState(false);
  const [requesting, setRequesting] = useState(false);

  useEffect(() => {
    if (!user || !allowed || !preferences.notifications) { setPermissionOpen(false); return; }
    let active = true;

    const saveToken = async () => {
      const user = auth.currentUser;
      if (!user) return;
      const token = Notification.permission === 'granted'
        ? await syncNotificationToken()
        : await requestNotificationPermission();
      if (!token) return;
      await setDoc(doc(db, 'users', user.uid), {
        fcmToken: token,
        fcmTokens: arrayUnion(token),
        notificationsEnabled: true,
        fcmTokenUpdatedAt: serverTimestamp(),
      }, { merge: true });
    };

    if ('Notification' in window) {
      if (Notification.permission === 'granted') {
        void saveToken().catch((error) => console.error('Could not save FCM token', error));
      } else if (Notification.permission === 'default') {
        setPermissionOpen(true);
      }
    }

    const refreshToken = () => {
      if (active && auth.currentUser && Notification.permission === 'granted') {
        void saveToken().catch((error) => console.error('Could not refresh FCM token', error));
      }
    };
    window.addEventListener('focus', refreshToken);
    window.addEventListener('online', refreshToken);
    document.addEventListener('visibilitychange', refreshToken);

    const unsubscribeMessage = subscribeToForegroundMessages((payload) => {
      if (active) toast.info(payload.data?.body || 'New trip activity', { toastId: `push-${payload.messageId || Date.now()}` });
    });

    return () => {
      active = false;
      unsubscribeMessage();
      window.removeEventListener('focus', refreshToken);
      window.removeEventListener('online', refreshToken);
      document.removeEventListener('visibilitychange', refreshToken);
    };
  }, [user?.uid, allowed, preferences.notifications]);

  const handleEnable = async () => {
    if (!allowed || !preferences.notifications || !user) return;
    setRequesting(true);
    try {
      const permissionToken = await requestNotificationPermission();
      const token = permissionToken || await syncNotificationToken();
      if (!token) { toast.info('Notifications remain off. You can change browser permissions later.'); setPermissionOpen(false); return; }
      if (user && token) {
        await setDoc(doc(db, 'users', user.uid), {
          fcmToken: token,
          fcmTokens: arrayUnion(token),
          notificationsEnabled: true,
          fcmTokenUpdatedAt: serverTimestamp(),
        }, { merge: true });
      }
      setPermissionOpen(false);
      toast.success('Push notifications enabled.');
    } catch (error) {
      console.error('Could not enable push notifications', error);
      toast.error('Notifications could not be enabled. Please check your browser settings.');
    } finally {
      setRequesting(false);
    }
  };

  return (
    <Dialog
      open={permissionOpen}
      onClose={() => setPermissionOpen(false)}
      aria-labelledby="notification-permission-title"
      aria-describedby="notification-permission-description"
      fullWidth
      maxWidth="xs"
    >
      <DialogTitle id="notification-permission-title">Enable trip notifications?</DialogTitle>
      <DialogContent>
        <DialogContentText id="notification-permission-description">
          Get timely updates about expenses, payments, chat, media uploads, and planner changes.
        </DialogContentText>
      </DialogContent>
      <DialogActions>
        <Button onClick={() => setPermissionOpen(false)} disabled={requesting}>Not now</Button>
        <Button onClick={() => void handleEnable()} variant="contained" disabled={requesting} autoFocus>
          {requesting ? 'Enabling…' : 'Enable notifications'}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default NotificationService;
