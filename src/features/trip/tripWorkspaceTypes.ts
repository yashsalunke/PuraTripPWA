import type { Timestamp } from 'firebase/firestore';

export interface TripUser {
  email: string;
  name: string;
  photoURL?: string;
  phoneNumber?: string;
  phoneLinked?: boolean;
  upiId?: string;
  bankName?: string;
  accountHolderName?: string;
  accountNumber?: string;
  ifscCode?: string;
}

export interface TripWorkspace {
  id: string;
  name: string;
  users: string[];
  createdBy: string;
  photoCount: number;
  expenseCount: number;
  totalAmount: number;
  isActive: boolean;
  planner?: string;
}

export interface DummyTripUser {
  id: string;
  username: string;
  createdBy: string;
  createdAt?: Timestamp;
  mergedInto?: string;
  mergedAt?: Timestamp;
}

export interface TripExpense {
  id: string;
  description: string;
  amount: number;
  paidBy: string;
  payerAmounts?: Record<string, number>;
  splitWith?: string[];
  splitMode?: 'equal' | 'percentage' | 'amount';
  splitValues?: Record<string, number>;
  timestamp: Timestamp;
  category?: string;
  createdByUid?: string;
  updatedByUid?: string;
  updatedAt?: Timestamp;
}

export interface TripPayment {
  id: string;
  fromUser: string;
  toUser: string;
  amount: number;
  timestamp: Timestamp;
  method?: string;
  createdByUid?: string;
  updatedByUid?: string;
  updatedAt?: Timestamp;
}

export interface TripMedia {
  id: string;
  url: string;
  uploadedBy: string;
  uploadedAt: Timestamp;
  type: string;
  size?: number;
  name?: string;
  storagePath?: string;
  thumbnailUrl?: string;
  thumbnailStoragePath?: string;
  thumbnailWidth?: number;
  thumbnailHeight?: number;
  thumbnailVersion?: number;
  favorite?: boolean;
  caption?: string;
  tags?: string[];
  album?: string;
  location?: string;
  deletedAt?: Timestamp | null;
  deletedBy?: string | null;
}

export interface TripDocumentRecord {
  id: string;
  url: string;
  uploadedBy?: string | null;
  uploadedAt?: Timestamp;
  type?: string;
  contentType?: string | null;
  size?: number;
  name?: string;
  storagePath?: string;
  folderId?: string | null;
  parentId?: string | null;
  createdBy?: string | null;
  access?: Record<string, 'none' | 'read' | 'write'>;
  deletedAt?: Timestamp;
  deletedBy?: string | null;
}

export type DownloadableMedia = Pick<TripMedia, 'id' | 'url' | 'type' | 'name' | 'storagePath' | 'thumbnailStoragePath'>;
