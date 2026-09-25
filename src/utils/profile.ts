import type { User } from 'firebase/auth';
import { collection, doc, getDoc, getDocs, limit, query, serverTimestamp, setDoc, where } from 'firebase/firestore';
import { db } from '../firebase/config';

export interface AppUserProfile {
  uid?: string;
  email: string;
  name: string;
  mobileNumber?: string;
  phoneNumber?: string;
  phoneLinked?: boolean;
  photoURL?: string;
  privacyConsent?: boolean;
  consentPreferences?: { analytics: boolean; notifications: boolean; marketing: boolean };
  notificationPreferences?: {
    chat?: boolean;
    expenses?: boolean;
    payments?: boolean;
    media?: boolean;
    planner?: boolean;
  };
  autoPaymentReminders?: boolean;
  [key: string]: unknown;
}

export const normalizePhoneNumber = (value: string): string => {
  const trimmed = value.trim();
  if (!trimmed) return '';

  const cleaned = trimmed.replace(/[^\d+]/g, '');
  if (cleaned.startsWith('+')) {
    return `+${cleaned.slice(1).replace(/\D/g, '')}`;
  }

  const digits = cleaned.replace(/\D/g, '');
  if (digits.length === 10) {
    return `+91${digits}`;
  }

  return digits ? `+${digits}` : '';
};

export const looksLikePhoneNumber = (value: string): boolean => {
  const digits = value.replace(/\D/g, '');
  return digits.length >= 10;
};

export const findUserByPhoneNumber = async (phoneNumber: string): Promise<AppUserProfile | null> => {
  const normalized = normalizePhoneNumber(phoneNumber);
  if (!normalized) return null;

  const usersQuery = query(
    collection(db, 'users'),
    where('phoneNumber', '==', normalized),
    where('phoneLinked', '==', true),
    limit(1)
  );
  const snapshot = await getDocs(usersQuery);
  const match = snapshot.docs[0];

  if (!match) return null;

  return { uid: match.id, ...(match.data() as AppUserProfile) };
};

export const ensureUserProfileDocument = async (user: User): Promise<AppUserProfile> => {
  const userRef = doc(db, 'users', user.uid);
  const userSnap = await getDoc(userRef);
  const existing = userSnap.exists() ? userSnap.data() as AppUserProfile : null;

  const fallbackName = user.displayName || user.email || 'PuraTrip User';
  const updates: Partial<AppUserProfile> & Record<string, unknown> = {};

  if (!existing) {
    updates.uid = user.uid;
    updates.email = user.email || '';
    updates.name = fallbackName;
    updates.photoURL = user.photoURL || '';
    updates.mobileNumber = user.phoneNumber || '';
    updates.phoneNumber = user.phoneNumber || '';
    updates.phoneLinked = Boolean(user.phoneNumber);
    updates.createdAt = serverTimestamp();
    updates.updatedAt = serverTimestamp();
  } else {
    if (!existing.uid) updates.uid = user.uid;
    if (!existing.email && user.email) updates.email = user.email;
    if (!existing.name) updates.name = fallbackName;
    if (!existing.photoURL && user.photoURL) updates.photoURL = user.photoURL;
    if (user.phoneNumber && !existing.phoneNumber) {
      updates.mobileNumber = user.phoneNumber;
      updates.phoneNumber = user.phoneNumber;
      updates.phoneLinked = true;
    }
    if (Object.keys(updates).length > 0) {
      updates.updatedAt = serverTimestamp();
    }
  }

  if (Object.keys(updates).length > 0) {
    await setDoc(userRef, updates, { merge: true });
  }

  return { uid: user.uid, email: user.email || '', name: fallbackName, ...(existing || {}), ...updates };
};
