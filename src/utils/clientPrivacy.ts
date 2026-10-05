// Clear app-owned client data explicitly; broad storage deletion can affect Auth.
import { clearIndexedDbPersistence } from 'firebase/firestore';
import { auth, db } from '../firebase/config';

// Removes consent-scoped client caches while preserving Firebase Auth persistence; this affects future local reads.
export const clearClientPrivacyData = async () => {
  try { localStorage.clear(); sessionStorage.clear(); } catch { /* storage may be unavailable */ }
  try { await clearIndexedDbPersistence(db); } catch { /* active listeners can defer this until the next load */ }
  if (typeof indexedDB !== 'undefined' && 'databases' in indexedDB) {
    try {
      const databases = await indexedDB.databases();
      await Promise.all((databases || []).map((database) => database.name ? new Promise<void>((resolve) => {
        const request = indexedDB.deleteDatabase(database.name!);
        request.onsuccess = request.onerror = request.onblocked = () => resolve();
      }) : Promise.resolve()));
    } catch { /* browser privacy APIs are optional */ }
  }
};

// Signs out, then clears permitted client data; downstream routes return to the public login state.
export const signOutAndClearClientData = async () => {
  await auth.signOut();
  await clearClientPrivacyData();
};
