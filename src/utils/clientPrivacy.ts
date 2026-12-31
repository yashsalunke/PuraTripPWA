// Clear app-owned client data explicitly; never delete Firebase Auth/Firestore persistence.
import { auth, messaging, configureAnalyticsConsent } from '../firebase/config';
import { deleteToken } from 'firebase/messaging';
import { AGE_BLOCK_KEY } from '../config/privacy';

// Removes consent-scoped client caches while preserving Firebase Auth persistence; this affects future local reads.
export const clearClientPrivacyData = async () => {
  configureAnalyticsConsent(false);
  window.dispatchEvent(new Event('puratrip:clear-upload-queue'));
  // Only PuraTrip's upload queue is cleared; Firebase Auth/Firestore databases remain intact.
  if (typeof indexedDB !== 'undefined') await new Promise<void>((resolve) => {
    const request = indexedDB.open('puratrip-media-upload-queue');
    request.onerror = () => resolve();
    request.onsuccess = () => {
      const database = request.result;
      const names = ['uploads', 'batches'].filter((name) => database.objectStoreNames.contains(name));
      if (!names.length) { database.close(); resolve(); return; }
      const transaction = database.transaction(names, 'readwrite');
      names.forEach((name) => transaction.objectStore(name).clear());
      transaction.oncomplete = transaction.onerror = transaction.onabort = () => { database.close(); resolve(); };
    };
  });
  if (messaging) await deleteToken(messaging).catch(() => undefined);
  try {
    const appOwnedPrefixes = ['puratrip'];
    Object.keys(localStorage).forEach((key) => {
      // The browser eligibility restriction applies across sign-outs and accounts.
      if (key !== AGE_BLOCK_KEY && appOwnedPrefixes.some((prefix) => key.startsWith(prefix))) localStorage.removeItem(key);
    });
    sessionStorage.removeItem('puratrip:update-refreshing');
  } catch { /* storage may be unavailable */ }
};

// Signs out, then clears permitted client data; downstream routes return to the public login state.
export const signOutAndClearClientData = async () => {
  await auth.signOut();
  await clearClientPrivacyData();
};
