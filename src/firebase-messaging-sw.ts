// The single background messaging worker. Do not register a second FCM worker.
/// <reference lib="webworker" />
import { cleanupOutdatedCaches, precacheAndRoute } from 'workbox-precaching';

declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: Array<unknown> };
declare const firebase: {
  initializeApp: (config: Record<string, string>) => void;
  messaging: () => { onBackgroundMessage: (listener: (payload: { data?: Record<string, string> }) => void) => void };
};

self.skipWaiting();
precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();

// Background-capable download control hook. The page owns the actual transfer;
// this keeps notifications actionable when the app is backgrounded.
self.addEventListener('message', (event: ExtendableMessageEvent) => {
  if (event.data?.type === 'media-download-progress') {
    event.waitUntil(self.registration.showNotification(event.data.title || 'Media download', {
      body: event.data.body || 'Download in progress',
      icon: '/ic_launcher.webp', badge: '/notification-badge.png',
      tag: 'puratrip-media-download', data: { type: 'media_download' },
    }));
  }
});

self.addEventListener('sync', ((event: Event & { tag?: string; waitUntil: (promise: Promise<unknown>) => void }) => {
  if (event.tag !== 'puratrip-media-download') return;
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
    clients.forEach((client) => client.postMessage({ type: 'media-download-resume' }));
  }));
}) as EventListener);

importScripts('https://www.gstatic.com/firebasejs/12.9.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/12.9.0/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
});

firebase.messaging().onBackgroundMessage((payload) => {
  const data = payload.data || {};
  self.registration.showNotification(data.title || 'PuraTrip', {
    body: data.body || 'New trip activity',
    icon: '/ic_launcher.webp',
    badge: '/notification-badge.png',
    ...(data.imageUrl ? { image: data.imageUrl } : {}),
    data,
    tag: data.type || 'general',
  });
});

self.addEventListener('notificationclick', (event: NotificationEvent) => {
  const data = event.notification.data || {};
  if (data.type === 'media_download' && event.action) {
    event.notification.close();
    event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      windowClients.forEach((client) => client.postMessage({ type: 'media-download-control', action: event.action }));
    }));
    return;
  }
  event.notification.close();
  const tripId = event.notification.data?.tripId;
  const requestedUrl = event.notification.data?.url;
  const targetUrl = new URL(requestedUrl || (tripId ? `/trip/${tripId}` : '/'), self.location.origin).href;

  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
    const client = windowClients.find((item) => 'focus' in item);
    return client ? client.focus() : self.clients.openWindow(targetUrl);
  }));
});
