/* eslint-disable @typescript-eslint/no-explicit-any */
/* eslint-disable @typescript-eslint/no-unused-vars */
// src/components/NotificationService.tsx
import { useEffect } from 'react';
import { requestNotificationPermission, onMessageListener } from '../firebase/config';
import { doc, updateDoc } from 'firebase/firestore';
import { db, auth } from '../firebase/config';
import { onAuthStateChanged } from 'firebase/auth';
import { toast } from 'react-toastify';

const NotificationService: React.FC = () => {
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user) {
        // Register service worker for background notifications
        if ('serviceWorker' in navigator) {
          try {
            await navigator.serviceWorker.register('/firebase-messaging-sw.js');
          } catch (error) {
            // Service Worker registration failed
          }
        }

        // Request notification permission and store token
        const token = await requestNotificationPermission();
        
        if (token) {
          // Store the FCM token in the user's document
          const userRef = doc(db, 'users', user.uid);
          await updateDoc(userRef, {
            fcmToken: token,
            notificationsEnabled: true
          });
        } else {
          // No FCM token received
        }
      }
    });

    // Listen for foreground messages
    onMessageListener().then((payload: any) => {
      // Suppress toasts/notifications while media uploads are in progress
      try {
        const UploadManager = require('../services/UploadManager').UploadManager;
        if (UploadManager && UploadManager.hasActiveUploads && UploadManager.hasActiveUploads()) {
          // Do not show any toast/alert when uploads are active
          return;
        }
      } catch (e) {
        // ignore
      }

      // Show toast notification
      toast.info(payload.notification?.body || 'New notification', {
        position: "top-right",
        autoClose: 5000,
      });
    }).catch((err) => {
      // Failed to receive message
      console.error(err)
    });

    return () => unsubscribe();
  }, []);

  return null; // This component doesn't render anything
};

export default NotificationService;