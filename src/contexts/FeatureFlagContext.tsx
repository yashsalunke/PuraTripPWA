import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { db } from '../firebase/config';

export type FeatureFlagKey =
  | 'createTrip' | 'invites' | 'analytics' | 'notifications' | 'search'
  | 'finances' | 'media' | 'documents' | 'people' | 'itinerary' | 'locations'
  | 'planner' | 'chat' | 'timeline' | 'checklist' | 'decisions' | 'emergency' | 'aiPlanner';

export const FEATURE_FLAG_LABELS: Record<FeatureFlagKey, string> = {
  createTrip: 'Create trips', invites: 'Trip invites', analytics: 'Trip analytics', notifications: 'Notifications', search: 'Trip search',
  finances: 'Finances', media: 'Media', documents: 'Documents', people: 'People', itinerary: 'Itinerary', locations: 'Live locations',
  planner: 'Planner', chat: 'Chat', timeline: 'Timeline', checklist: 'Checklist', decisions: 'Decisions', emergency: 'Emergency pack',
  aiPlanner: 'AI itinerary planner',
};

export const DEFAULT_FEATURE_FLAGS: Record<FeatureFlagKey, boolean> = Object.keys(FEATURE_FLAG_LABELS)
  .reduce((flags, key) => ({ ...flags, [key]: true }), {} as Record<FeatureFlagKey, boolean>);

const FEATURE_FLAGS_DOC = doc(db, 'adminbroadcasts', 'feature-flags');
const FeatureFlagContext = createContext<{
  flags: Record<FeatureFlagKey, boolean>;
  isEnabled: (key: FeatureFlagKey) => boolean;
  setFlag: (key: FeatureFlagKey, enabled: boolean) => Promise<void>;
  resetFlags: () => Promise<void>;
  error: string | null;
} | null>(null);

const normalizeFlags = (value: unknown): Record<FeatureFlagKey, boolean> => {
  const source = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  return (Object.keys(DEFAULT_FEATURE_FLAGS) as FeatureFlagKey[]).reduce((result, key) => {
    result[key] = source[key] === false || source[key] === 'false' ? false : DEFAULT_FEATURE_FLAGS[key];
    return result;
  }, {} as Record<FeatureFlagKey, boolean>);
};

export const FeatureFlagProvider: React.FC<React.PropsWithChildren> = ({ children }) => {
  const [flags, setFlags] = useState<Record<FeatureFlagKey, boolean>>(DEFAULT_FEATURE_FLAGS);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    return onSnapshot(FEATURE_FLAGS_DOC, (snapshot) => {
      const snapshotData = snapshot.data() || {};
      const data = snapshotData.flags && typeof snapshotData.flags === 'object' ? snapshotData.flags : snapshotData;
      setFlags(normalizeFlags(data));
      setError(null);
    }, (snapshotError) => {
      if (snapshotError.message?.toLowerCase().includes('firestore shutting down')) return;
      console.error('Could not load global feature flags', snapshotError);
      setError('Global feature flags could not be loaded. Defaults are active.');
    });
  }, []);
  const saveFlags = useCallback(async (next: Record<FeatureFlagKey, boolean>) => {
    try {
      await setDoc(FEATURE_FLAGS_DOC, { flags: next, updatedAt: new Date() }, { merge: true });
      setError(null);
    } catch (saveError) {
      console.error('Could not save global feature flags', saveError);
      setError('Global feature flags could not be saved. Check admin access.');
      throw saveError;
    }
  }, []);
  const setFlag = useCallback(async (key: FeatureFlagKey, enabled: boolean) => {
    const next = { ...flags, [key]: enabled };
    setFlags(next);
    try { await saveFlags(next); } catch { setFlags(flags); }
  }, [flags, saveFlags]);
  const resetFlags = useCallback(async () => { setFlags(DEFAULT_FEATURE_FLAGS); try { await saveFlags(DEFAULT_FEATURE_FLAGS); } catch { /* error is surfaced in context */ } }, [saveFlags]);
  const value = useMemo(() => ({ flags, isEnabled: (key: FeatureFlagKey) => flags[key] !== false, setFlag, resetFlags, error }), [flags, setFlag, resetFlags, error]);
  return <FeatureFlagContext.Provider value={value}>{children}</FeatureFlagContext.Provider>;
};

export const useFeatureFlags = () => {
  const context = useContext(FeatureFlagContext);
  if (!context) throw new Error('useFeatureFlags must be used within FeatureFlagProvider');
  return context;
};

export const FeatureFlagGate: React.FC<React.PropsWithChildren<{ flag: FeatureFlagKey }>> = ({ flag, children }) => {
  const { isEnabled } = useFeatureFlags();
  return isEnabled(flag) ? <>{children}</> : <Navigate to="/" replace />;
};
