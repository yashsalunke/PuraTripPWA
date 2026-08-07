import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { db } from '../firebase/config';

export interface AppUserProfile {
  uid?: string;
  email: string;
  name: string;
  mobileNumber?: string;
  phoneNumber?: string;
  phoneLinked?: boolean;
  photoURL?: string;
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
