// public/firebase-messaging-sw.js
importScripts('https://www.gstatic.com/firebasejs/9.22.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/9.22.0/firebase-messaging-compat.js');

const firebaseConfig = {
  apiKey: "AIzaSyBK27A63NXUTmrU-QohtsHdGbZcLFdGjdQ",
  authDomain: "pura-trip-firebase.firebaseapp.com",
  projectId: "pura-trip-firebase",
  storageBucket: "pura-trip-firebase.firebasestorage.app",
  messagingSenderId: "495005860711",
  appId: "1:495005860711:web:696c81fb3c5ae80ce1e5c2"
};

firebase.initializeApp(firebaseConfig);

const messaging = firebase.messaging();

// Handle background messages
messaging.onBackgroundMessage((payload) => {

  const notificationTitle = payload.notification?.title || 'PuraTrip';
  const notificationOptions = {
    body: payload.notification?.body || 'New notification',
    icon: '/icon-192x192.png',
    badge: '/icon-192x192.png',
    data: payload.data,
    tag: payload.data?.type || 'general', // Group similar notifications
    requireInteraction: true, // Keep notification visible until user interacts
  };

  self.registration.showNotification(notificationTitle, notificationOptions);
});

// Handle notification click
self.addEventListener('notificationclick', (event) => {

  event.notification.close();

  // Handle different notification types
  const data = event.notification.data;
  let url = '/';

  if (data && data.tripId) {
    url = `/trip/${data.tripId}`;
  }

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      // Check if there is already a window/tab open with the target URL
      for (let client of windowClients) {
        if (client.url.includes(url) && 'focus' in client) {
          return client.focus();
        }
      }
      // If not, open a new window/tab with the target URL
      if (clients.openWindow) {
        return clients.openWindow(url);
      }
    })
  );
});