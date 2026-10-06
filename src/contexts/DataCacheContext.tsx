// Shared read cache only: Firestore listeners remain authoritative and must be
// unsubscribed whenever the authenticated user or trip scope changes.
/* eslint-disable react-refresh/only-export-components */
import React, { createContext, useContext, useEffect, useState, useRef } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, db } from '../firebase/config';
import { collection, onSnapshot, query, where, orderBy, limit, getDocs } from 'firebase/firestore';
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
  const [ready, setReady] = useState(false);
  const [trips, setTrips] = useState<Record<string, TripData>>({});
  const [users, setUsers] = useState<Record<string, AppUserProfile>>({});

  // keep track of unsubscribes so we can clean up
  const unsubRefs = useRef<Record<string, () => void>>({});

  useEffect(() => {
    const authUnsub = onAuthStateChanged(auth, (user) => {
      // cleanup previous listeners
      Object.values(unsubRefs.current).forEach((u) => u());
      unsubRefs.current = {};
      setTrips({});
      setUsers({});
      setReady(false);

      if (!user) {
        setReady(true);
        return;
      }

      // Subscribe to trips where the current user is a member
      const previewEmail = getAdminPreviewEmail();
      const tripsQuery = previewEmail ? query(collection(db, 'trips')) : query(collection(db, 'trips'), where('users', 'array-contains', user.email || user.uid));

      const tripsUnsub = onSnapshot(tripsQuery, (snapshot) => {
        const memberEmails = Array.from(new Set(snapshot.docs.flatMap((d) => (d.data().users || []) as string[]))).filter(Boolean);
        if (memberEmails.length) {
          const lookupEmails = Array.from(new Set(memberEmails.flatMap((email) => [email, email.toLowerCase()]))).slice(0, 30);
          getDocs(query(collection(db, 'users'), where('email', 'in', lookupEmails)))
            .then((profiles) => {
              const usersMap: Record<string, AppUserProfile> = {};
              profiles.forEach((d) => { const data = d.data(); if (data.email) usersMap[String(data.email).toLowerCase()] = data as AppUserProfile; });
              setUsers(usersMap);
            })
            .catch((error) => console.warn('Failed to load trip member profiles', error));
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
          if (!unsubRefs.current[`expenses-${tripId}`]) {
            const expensesUnsub = onSnapshot(query(collection(db, 'trips', tripId, 'expenses'), orderBy('timestamp','desc'), limit(25)), (snapExp) => {
              const arr: TripExpense[] = [];
              snapExp.forEach((ed) => arr.push({ id: ed.id, ...ed.data() } as TripExpense));
              setTrips(prev => ({ ...prev, [tripId]: { ...(prev[tripId] || { trip: null, expenses: [], photos: [], payments: [] }), expenses: arr } }));
            });
            unsubRefs.current[`expenses-${tripId}`] = expensesUnsub;
          }

          if (!unsubRefs.current[`photos-${tripId}`]) {
            const photosUnsub = onSnapshot(query(collection(db, 'trips', tripId, 'photos'), orderBy('uploadedAt','desc'), limit(50)), (snapPhotos) => {
              const arr: TripMedia[] = [];
              snapPhotos.forEach((pd) => arr.push({ id: pd.id, ...pd.data() } as TripMedia));
              setTrips(prev => ({ ...prev, [tripId]: { ...(prev[tripId] || { trip: null, expenses: [], photos: [], payments: [] }), photos: arr } }));
            });
            unsubRefs.current[`photos-${tripId}`] = photosUnsub;
          }

          if (!unsubRefs.current[`payments-${tripId}`]) {
            const paymentsUnsub = onSnapshot(query(collection(db, 'trips', tripId, 'payments'), orderBy('timestamp','desc'), limit(50)), (snapPayments) => {
              const arr: TripPayment[] = [];
              snapPayments.forEach((pd) => arr.push({ id: pd.id, ...pd.data() } as TripPayment));
              setTrips(prev => ({ ...prev, [tripId]: { ...(prev[tripId] || { trip: null, expenses: [], photos: [], payments: [] }), payments: arr } }));
            });
            unsubRefs.current[`payments-${tripId}`] = paymentsUnsub;
          }
        });

        // mark ready after initial snapshot
        setReady(true);
      });

      unsubRefs.current['trips'] = tripsUnsub;

    });

    return () => {
      authUnsub();
      Object.values(unsubRefs.current).forEach((u) => u());
      unsubRefs.current = {};
    };
  }, []);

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
