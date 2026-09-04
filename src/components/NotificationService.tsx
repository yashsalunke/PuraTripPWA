/* eslint-disable @typescript-eslint/no-explicit-any */
/* eslint-disable @typescript-eslint/no-unused-vars */
// src/components/NotificationService.tsx
import React, { useEffect } from 'react';
import { Button } from '@mui/material';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { toast } from 'react-toastify';
import { auth, db, onMessageListener, requestNotificationPermission } from '../firebase/config';

const NotificationService: React.FC = () => {
  useEffect(() => {
    let active = true;
    let unsubscribeMessage: (() => void) | undefined;

    const saveToken = async () => {
      const user = auth.currentUser;
      if (!user) return;
      const token = await requestNotificationPermission();
      if (!token) return;
      await setDoc(doc(db, 'users', user.uid), {
        fcmToken: token,
        notificationsEnabled: true,
        fcmTokenUpdatedAt: serverTimestamp(),
      }, { merge: true });
    };

    const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      if (!user || !active || !('Notification' in window)) return;
      if (Notification.permission === 'granted') {
        void saveToken().catch((error) => console.error('Could not save FCM token', error));
      } else if (Notification.permission === 'default') {
        toast.info(<span>Enable push notifications for trip updates. <Button size="small" onClick={() => void saveToken().catch(console.error)}>Enable</Button></span>, { toastId: 'enable-push' });
      }
    });

    void onMessageListener().then((payload: any) => {
      if (active) toast.info(payload.data?.body || 'New trip activity', { toastId: `push-${payload.messageId || Date.now()}` });
    });
    unsubscribeMessage = () => { active = false; };

    return () => {
      active = false;
      unsubscribeAuth();
      unsubscribeMessage?.();
    };
  }, []);

  return null;
};

export default NotificationService;
