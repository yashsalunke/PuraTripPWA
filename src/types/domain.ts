import type { Timestamp } from 'firebase/firestore';

export interface AppUserProfile {
  id?: string;
  email?: string;
  name?: string;
  displayName?: string;
  photoURL?: string;
  phoneNumber?: string;
  mobileNumber?: string;
  notificationPreferences?: Record<string, boolean>;
  [key: string]: unknown;
}

export interface TripRecord {
  id: string;
  name: string;
  users: string[];
  createdBy: string;
  planner?: string;
  photoCount?: number;
  expenseCount?: number;
  totalAmount?: number;
  createdAt?: Timestamp;
  [key: string]: unknown;
}

export interface DummyTripUser {
  id: string;
  username: string;
  createdBy: string;
  createdAt?: Timestamp;
  mergedInto?: string;
  mergedAt?: Timestamp;
}

export interface ExpenseRecord {
  id: string;
  description: string;
  amount: number;
  paidBy: string;
  payerAmounts?: Record<string, number>;
  splitWith?: string[];
  category?: string;
  splitMode?: 'equal' | 'percentage' | 'amount';
  splitValues?: Record<string, number>;
  timestamp?: Timestamp;
  [key: string]: unknown;
}

export interface PaymentRecord {
  id: string;
  from: string;
  to: string;
  amount: number;
  method?: string;
  timestamp?: Timestamp;
  [key: string]: unknown;
}

export interface MediaRecord {
  id: string;
  name: string;
  url: string;
  type: 'photo' | 'video' | string;
  uploadedBy: string;
  uploadedAt?: Timestamp;
  size?: number;
  width?: number;
  height?: number;
  thumbnailUrl?: string;
  thumbnailVersion?: number;
  storagePath?: string;
  thumbnailPath?: string;
  caption?: string;
  tags?: string[];
  album?: string;
  location?: string;
  favorite?: boolean;
  [key: string]: unknown;
}
