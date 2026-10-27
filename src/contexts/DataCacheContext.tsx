// Shared read cache only: Firestore listeners remain authoritative and must be
// unsubscribed whenever the authenticated user or trip scope changes.
/* eslint-disable react-refresh/only-export-components */
import React, { createContext, useContext, useEffect, useState, useRef } from 'react';
import { db } from '../firebase/config';
import { collection, onSnapshot, query, where, orderBy, limit } from 'firebase/firestore';
import { usePrivacy } from './PrivacyContext';
import { getMemberProfiles } from '../utils/memberProfiles';
import type { AppUserProfile } from '../types/domain';
import type { TripExpense, TripMedia, TripPayment, TripWorkspace } from '../features/trip/tripWorkspaceTypes';
import { getAdminPreviewEmail } from '../utils/adminPreview';

type TripData = {
  trip: TripWorkspace | null;
  expenses: TripExpense[];
  photos: TripMedia[];
  payments: TripPayment[];
};

type DataCacheContextType = {
  ready: boolean;
  trips: Record<string, TripData>;
  users: Record<string, AppUserProfile>;
  getTripData: (tripId: string) => TripData | null;
};

const DataCacheContext = createContext<DataCacheContextType | undefined>(undefined);

export const DataCacheProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, profile, allowed } = usePrivacy();
  const [ready, setReady] = useState(false);
  const [trips, setTrips] = useState<Record<string, TripData>>({});
  const [users, setUsers] = useState<Record<string, AppUserProfile>>({});

  // keep track of unsubscribes so we can clean up
  const unsubRefs = useRef<Record<string, () => void>>({});

  useEffect(() => {
    let active = true;
    const start = async () => {
      // cleanup previous listeners
      Object.values(unsubRefs.current).forEach((u) => u());
      unsubRefs.current = {};
      setTrips({});
      setUsers({});
      setReady(false);

      if (!user || !allowed) {
        setReady(true);
        return;
      }

      // Phone-auth users have no Firebase email. Resolve the linked profile email
      // before querying email-based trip membership and member profiles.
      const effectiveEmail = user.email || profile?.email || '';

      // Subscribe to trips where the current user is a member
      const previewEmail = getAdminPreviewEmail();
      const tripsQuery = previewEmail ? query(collection(db, 'trips')) : query(collection(db, 'trips'), where('users', 'array-contains', effectiveEmail || user.uid));

      const tripsUnsub = onSnapshot(tripsQuery, (snapshot) => {
        const memberEmails = Array.from(new Set(snapshot.docs.flatMap((d) => (d.data().users || []) as string[]))).filter(Boolean);
        // The trusted projection supports Google and linked-phone sessions.
        if (memberEmails.length) {
          getMemberProfiles(undefined, memberEmails)
            .then((profiles) => {
              if (active) setUsers(profiles);
            })
            .catch((error) => console.error('Failed to load trip member profiles', error));
        }
        snapshot.forEach((d) => {
          if (previewEmail && !(Array.isArray(d.data().users) && (d.data().users as unknown[]).some((member: unknown) => String(member).toLowerCase() === previewEmail))) return;
          const tripId = d.id;
          // set basic trip object
          setTrips(prev => ({
            ...prev,
            [tripId]: {
              trip: { id: d.id, ...d.data() } as TripWorkspace,
              expenses: prev[tripId]?.expenses || [],
              photos: prev[tripId]?.photos || [],
              payments: prev[tripId]?.payments || [],
            }
          }));

          // If subcollections not subscribed, subscribe now
          const logSubcollectionError = (collectionName: string) => (error: unknown) => {
            const firebaseError = error as { code?: string; name?: string; message?: string; stack?: string; customData?: unknown };
            console.error('[DataCache] Firestore trip subcollection listener failed', {
              path: `trips/${tripId}/${collectionName}`,
              code: firebaseError.code,
              name: firebaseError.name,
              message: firebaseError.message,
              stack: firebaseError.stack,
              customData: firebaseError.customData,
              auth: { uid: user.uid, email: user.email, emailVerified: user.emailVerified },
            });
          };
          if (!unsubRefs.current[`expenses-${tripId}`]) {
            const expensesUnsub = onSnapshot(query(collection(db, 'trips', tripId, 'expenses'), orderBy('timestamp','desc'), limit(25)), (snapExp) => {
              const arr: TripExpense[] = [];
              snapExp.forEach((ed) => arr.push({ id: ed.id, ...ed.data() } as TripExpense));
              setTrips(prev => ({ ...prev, [tripId]: { ...(prev[tripId] || { trip: null, expenses: [], photos: [], payments: [] }), expenses: arr } }));
            }, logSubcollectionError('expenses'));
            unsubRefs.current[`expenses-${tripId}`] = expensesUnsub;
          }

          if (!unsubRefs.current[`photos-${tripId}`]) {
            const photosUnsub = onSnapshot(query(collection(db, 'trips', tripId, 'photos'), orderBy('uploadedAt','desc'), limit(50)), (snapPhotos) => {
              const arr: TripMedia[] = [];
              snapPhotos.forEach((pd) => arr.push({ id: pd.id, ...pd.data() } as TripMedia));
              setTrips(prev => ({ ...prev, [tripId]: { ...(prev[tripId] || { trip: null, expenses: [], photos: [], payments: [] }), photos: arr } }));
            }, logSubcollectionError('photos'));
            unsubRefs.current[`photos-${tripId}`] = photosUnsub;
          }

          if (!unsubRefs.current[`payments-${tripId}`]) {
            const paymentsUnsub = onSnapshot(query(collection(db, 'trips', tripId, 'payments'), orderBy('timestamp','desc'), limit(50)), (snapPayments) => {
              const arr: TripPayment[] = [];
              snapPayments.forEach((pd) => arr.push({ id: pd.id, ...pd.data() } as TripPayment));
              setTrips(prev => ({ ...prev, [tripId]: { ...(prev[tripId] || { trip: null, expenses: [], photos: [], payments: [] }), payments: arr } }));
            }, logSubcollectionError('payments'));
            unsubRefs.current[`payments-${tripId}`] = paymentsUnsub;
          }
        });

        // mark ready after initial snapshot
        setReady(true);
      }, (error) => {
        console.error('[DataCache] Firestore trips listener failed', {
          code: error?.code,
          name: error?.name,
          message: error?.message,
          stack: error?.stack,
          customData: error?.customData,
          path: 'trips',
          query: previewEmail ? 'collection(trips)' : `where(users, array-contains, ${user.email || user.uid})`,
          auth: { uid: user.uid, email: user.email, emailVerified: user.emailVerified },
          previewEmail: previewEmail || null,
        });
      });

      unsubRefs.current['trips'] = tripsUnsub;

    };
    void start();

    return () => {
      active = false;
      Object.values(unsubRefs.current).forEach((u) => u());
      unsubRefs.current = {};
    };
  }, [user?.uid, allowed, profile?.email]);

  const getTripData = (tripId: string) => {
    return trips[tripId] || null;
  };

  return (
    <DataCacheContext.Provider value={{ ready, trips, users, getTripData }}>
      {children}
    </DataCacheContext.Provider>
  );
};

export const useDataCache = () => {
  const ctx = useContext(DataCacheContext);
  if (!ctx) throw new Error('useDataCache must be used within DataCacheProvider');
  return ctx;
};

export default DataCacheContext;
/* eslint-disable react-refresh/only-export-components */
