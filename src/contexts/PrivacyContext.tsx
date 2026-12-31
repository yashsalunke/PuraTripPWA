/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useEffect, useState, type PropsWithChildren } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { auth, db, configureAnalyticsConsent } from '../firebase/config';
import { ensureUserProfileDocument, type AppUserProfile } from '../utils/profile';
import { DEFAULT_PRIVACY_PREFERENCES, hasPrivacyAccess, type PrivacyPreferences } from '../config/privacy';

const Context = createContext<{ user: User | null; profile: AppUserProfile | null; ready: boolean; allowed: boolean; error: string; preferences: PrivacyPreferences; pendingBirthDate: string; setPendingBirthDate: (date: string) => void }>({
  user: null, profile: null, ready: false, allowed: false, error: '', preferences: DEFAULT_PRIVACY_PREFERENCES, pendingBirthDate: '', setPendingBirthDate: () => {},
});
export function PrivacyProvider({ children }: PropsWithChildren) {
  // Never put the sign-in date in router history, a profile or browser storage.
  const [pendingBirthDate, setPendingBirthDate] = useState('');
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<AppUserProfile | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let stopProfile = () => {};
    let generation = 0;
    let userId: string | undefined;
    const stopAuth = onAuthStateChanged(auth, (current) => {
      const run = ++generation;
      if (!current || (userId && current.uid !== userId)) setPendingBirthDate('');
      userId = current?.uid;
      stopProfile();
      configureAnalyticsConsent(false);
      window.dispatchEvent(new CustomEvent('puratrip:privacy-session', { detail: null }));
      setUser(current); setProfile(null); setError(''); setReady(!current);
      if (!current) return;
      void ensureUserProfileDocument(current).then(() => {
        if (run !== generation) return;
        stopProfile = onSnapshot(doc(db, 'users', current.uid), (snapshot) => {
          if (run !== generation) return;
          const value = snapshot.exists() ? snapshot.data() as AppUserProfile : null;
          if (hasPrivacyAccess(value) || value?.erasureRequested) setPendingBirthDate('');
          setProfile(value); setReady(true);
          configureAnalyticsConsent(hasPrivacyAccess(value) && value?.consentPreferences?.analytics === true);
          window.dispatchEvent(new CustomEvent('puratrip:privacy-session', { detail: hasPrivacyAccess(value) ? current.uid : null }));
        }, () => { setError('Your privacy settings could not be loaded. Check your connection and refresh.'); setReady(true); configureAnalyticsConsent(false); });
      }).catch(() => { if (run === generation) { setError('Your account could not be loaded. Check your connection and refresh.'); setReady(true); } });
    });
    return () => { generation++; stopAuth(); stopProfile(); configureAnalyticsConsent(false); };
  }, []);
  const preferences = { ...DEFAULT_PRIVACY_PREFERENCES, ...profile?.consentPreferences };
  return <Context.Provider value={{ user, profile, ready, error, allowed: hasPrivacyAccess(profile), preferences, pendingBirthDate, setPendingBirthDate }}>{children}</Context.Provider>;
}
export const usePrivacy = () => useContext(Context);
