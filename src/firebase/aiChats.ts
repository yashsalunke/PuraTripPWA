import {
  collection, deleteDoc, doc, onSnapshot, serverTimestamp, setDoc, where, query,
  type Timestamp, type Unsubscribe,
} from 'firebase/firestore';
import { db } from './config';
import { functions } from './config';
import { httpsCallable } from 'firebase/functions';

export type AiChatMessage = { role: 'user' | 'assistant'; text: string };

export type SavedAiChat = {
  id: string;
  tripId: string;
  title: string;
  messages: AiChatMessage[];
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
};

const chatsFor = (uid: string) => collection(db, 'users', uid, 'aiChats');

export const newAiChatId = (uid: string) => doc(chatsFor(uid)).id;

export const watchAiChats = (
  uid: string,
  tripId: string,
  onChats: (chats: SavedAiChat[]) => void,
  onError: (error: Error) => void,
): Unsubscribe => {
  if (!uid || !tripId) {
    onError(new Error('AI chat history requires a user and trip ID.'));
    return () => undefined;
  }
  return onSnapshot(query(chatsFor(uid), where('tripId', '==', tripId)), (snapshot) => {
    const chats = snapshot.docs.map((item) => {
      const data = item.data({ serverTimestamps: 'estimate' });
      const messages = Array.isArray(data.messages) ? data.messages.filter((message): message is AiChatMessage =>
        (message?.role === 'user' || message?.role === 'assistant') && typeof message.text === 'string') : [];
      return {
        id: item.id,
        tripId,
        title: typeof data.title === 'string' ? data.title : 'Untitled chat',
        messages,
        createdAt: data.createdAt || null,
        updatedAt: data.updatedAt || null,
      };
    });
    chats.sort((a, b) => (b.updatedAt?.toMillis() || 0) - (a.updatedAt?.toMillis() || 0));
    onChats(chats);
  }, onError);
};

export const saveAiChat = async (
  uid: string,
  tripId: string,
  chatId: string,
  messages: AiChatMessage[],
  isNew: boolean,
) => {
  const firstQuestion = messages.find((message) => message.role === 'user')?.text || 'Untitled chat';
  await setDoc(doc(chatsFor(uid), chatId), {
    tripId,
    title: firstQuestion.slice(0, 100),
    messages,
    updatedAt: serverTimestamp(),
    ...(isNew ? { createdAt: serverTimestamp() } : {}),
  }, { merge: true });
};

export const deleteAiChat = (uid: string, chatId: string) => deleteDoc(doc(chatsFor(uid), chatId));

const reportClientOperationalEvent = httpsCallable(functions, 'reportClientOperationalEvent');

export const reportAiSafetyEvent = async (tripId: string, category: string) => {
  await reportClientOperationalEvent({
    source: 'frontend', severity: 'critical', eventType: 'ai-safety-block',
    message: 'AI prompt blocked by safety policy.', tripId,
    route: typeof window === 'undefined' ? null : window.location.pathname,
    metadata: { category },
  });
};
