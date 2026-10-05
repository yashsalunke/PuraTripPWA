/* eslint-disable prefer-const */
// src/utils/notificationManager.ts
import { db } from '../firebase/config';
import {
  collection,
  addDoc,
  query,
  where,
  limit,
  orderBy,
  getDocs,
  updateDoc,
  deleteDoc,
  doc,
  writeBatch,
  Timestamp,
  QueryConstraint,
} from 'firebase/firestore';

export interface AppNotification {
  id: string;
  userEmail: string;
  tripId: string;
  type: string;
  title: string;
  message: string;
  read: boolean;
  createdAt: Timestamp | Date;
  relatedUser?: string;
  relatedExpenseId?: string;
  relatedPaymentId?: string;
  relatedPhotoId?: string;
  announcementId?: string;
  amount?: number;
  dueAt?: Timestamp | Date;
}

export type NotificationType =
  | 'user_added_to_trip'
  | 'user_joined_trip'
  | 'planner_updated'
  | 'trip_plan_changed'
  | 'trip_name_changed'
  | 'trip_deleted'
  | 'user_removed_from_trip'
  | 'expense_added'
  | 'expense_updated'
  | 'expense_deleted'
  | 'payment_added'
  | 'payment_updated'
  | 'payment_deleted'
  | 'user_settled'
  | 'media_uploaded'
  | 'photo_added'
  | 'debt_settled'
  | 'chat_message'
  | 'chat_mention'
  | 'itinerary_reminder'
  | 'payment_reminder';

// Maps notification types to user preference keys; it controls filtering without changing notifications.
const preferenceForType = (type: NotificationType): 'chat' | 'expenses' | 'payments' | 'media' | 'planner' | null => {
  if (type.startsWith('chat_')) return 'chat';
  if (type.startsWith('expense_')) return 'expenses';
  if (type.startsWith('payment_') || type === 'payment_reminder' || type === 'user_settled' || type === 'debt_settled') return 'payments';
  if (type === 'media_uploaded' || type === 'photo_added') return 'media';
  if (type === 'planner_updated' || type === 'trip_plan_changed' || type === 'itinerary_reminder') return 'planner';
  return null;
};

/**
 * Create a new notification in Firestore
 */
// Persists one notification and triggers downstream unread/push consumers.
export async function createNotification(
  userEmail: string,
  tripId: string,
  type: NotificationType,
  title: string,
  message: string,
  relatedData?: {
    relatedUser?: string;
    relatedExpenseId?: string;
    relatedPaymentId?: string;
    relatedPhotoId?: string;
    amount?: number;
    dueAt?: Timestamp | Date;
  }
): Promise<string> {
  const preference = preferenceForType(type);
  if (preference) {
    const profileSnapshot = await getDocs(query(collection(db, 'users'), where('email', '==', userEmail), limit(1)));
    const preferences = profileSnapshot.docs[0]?.data().notificationPreferences;
    if (preferences && preferences[preference] === false) return '';
  }
  const notificationsRef = collection(db, 'notifications');
  const docRef = await addDoc(notificationsRef, {
    userEmail,
    tripId,
    type,
    title,
    message,
    read: false,
    createdAt: Timestamp.now(),
    ...(relatedData || {}),
  });
  return docRef.id;
}

/**
 * Get unread notifications for a user (globally or filtered by trip)
 */
// Loads unread notifications for the selected user/trip; it changes no notification state.
export async function getUnreadNotifications(
  userEmail: string,
  tripIdFilter?: string
): Promise<AppNotification[]> {
  const constraints: QueryConstraint[] = [
    where('userEmail', '==', userEmail),
    where('read', '==', false),
    orderBy('createdAt', 'desc'),
  ];

  if (tripIdFilter) {
    constraints.push(where('tripId', '==', tripIdFilter));
  }

  const q = query(collection(db, 'notifications'), ...constraints);
  const snapshot = await getDocs(q);

  return snapshot.docs.map((doc) => ({
    id: doc.id,
    ...doc.data(),
  })) as AppNotification[];
}

/**
 * Get all notifications for a user (globally or filtered by trip)
 */
// Loads paginated notification history; pagination state remains with the caller.
export async function getAllNotifications(
  userEmail: string,
  tripIdFilter?: string,
  limit?: number
): Promise<AppNotification[]> {
  const constraints: QueryConstraint[] = [
    where('userEmail', '==', userEmail),
    orderBy('createdAt', 'desc'),
  ];

  if (tripIdFilter) {
    constraints.push(where('tripId', '==', tripIdFilter));
  }

  let q = query(collection(db, 'notifications'), ...constraints);
  const snapshot = await getDocs(q);

  let notifications = snapshot.docs.map((doc) => ({
    id: doc.id,
    ...doc.data(),
  })) as AppNotification[];

  if (limit) {
    notifications = notifications.slice(0, limit);
  }

  return notifications;
}

/**
 * Mark a single notification as read
 */
// Marks one notification read, reducing future unread counts and badges.
export async function markNotificationAsRead(notificationId: string): Promise<void> {
  const notifRef = doc(db, 'notifications', notificationId);
  await updateDoc(notifRef, { read: true });
}

/**
 * Mark all notifications as read (for a user globally or in a trip)
 */
// Marks matching notifications read in a batch, updating future center counts.
export async function markAllNotificationsAsRead(userEmail: string, tripIdFilter?: string): Promise<void> {
  const constraints: QueryConstraint[] = [where('userEmail', '==', userEmail), where('read', '==', false)];
  if (tripIdFilter) {
    constraints.push(where('tripId', '==', tripIdFilter));
  }

  const q = query(collection(db, 'notifications'), ...constraints);
  const snapshot = await getDocs(q);

  if (snapshot.empty) return;

  const batch = writeBatch(db);
  snapshot.docs.forEach((d) => {
    batch.update(doc(db, 'notifications', d.id), { read: true });
  });

  await batch.commit();
}

/**
 * Delete a notification
 */
// Deletes one notification and removes it from subsequent history reads.
export async function deleteNotification(notificationId: string): Promise<void> {
  const notifRef = doc(db, 'notifications', notificationId);
  await deleteDoc(notifRef);
}

/**
 * Delete all notifications for a user (globally or in a trip)
 */
// Deletes matching notifications in a batch; it affects only notification history.
export async function deleteAllNotifications(userEmail: string, tripIdFilter?: string): Promise<void> {
  const constraints: QueryConstraint[] = [where('userEmail', '==', userEmail)];

  if (tripIdFilter) {
    constraints.push(where('tripId', '==', tripIdFilter));
  }

  const q = query(collection(db, 'notifications'), ...constraints);
  const snapshot = await getDocs(q);

  for (const doc_item of snapshot.docs) {
    await deleteDoc(doc_item.ref);
  }
}
