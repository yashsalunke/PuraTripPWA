// Clear app-owned client data explicitly; never delete Firebase Auth/Firestore persistence.
import { auth } from '../firebase/config';

// Removes consent-scoped client caches while preserving Firebase Auth persistence; this affects future local reads.
export const clearClientPrivacyData = async () => {
  try {
    const appOwnedPrefixes = ['puratrip:dashboardTrips:', 'puratrip:chat-seen:', 'puratrip-media-filters-', 'puratrip-tour-'];
    Object.keys(localStorage).forEach((key) => {
      if (appOwnedPrefixes.some((prefix) => key.startsWith(prefix))) localStorage.removeItem(key);
    });
    sessionStorage.removeItem('puratrip:update-refreshing');
  } catch { /* storage may be unavailable */ }
};

// Signs out, then clears permitted client data; downstream routes return to the public login state.
export const signOutAndClearClientData = async () => {
  await auth.signOut();
  await clearClientPrivacyData();
};
