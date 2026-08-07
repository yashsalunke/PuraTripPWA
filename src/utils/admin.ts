import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { db } from '../firebase/config';

export const isAdminEmail = async (email: string | null | undefined): Promise<boolean> => {
  if (!email) return false;

  const normalizedEmail = email.trim();
  if (!normalizedEmail) return false;

  const exactMatch = await getDocs(query(collection(db, 'admin'), where('email', '==', normalizedEmail), limit(1)));
  if (!exactMatch.empty) return true;

  const lowercaseEmail = normalizedEmail.toLowerCase();
  if (lowercaseEmail === normalizedEmail) return false;

  const lowercaseMatch = await getDocs(query(collection(db, 'admin'), where('email', '==', lowercaseEmail), limit(1)));
  return !lowercaseMatch.empty;
};
