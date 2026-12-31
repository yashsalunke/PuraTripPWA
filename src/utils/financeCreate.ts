import { collection, doc, runTransaction, Timestamp, type Firestore } from 'firebase/firestore';

export type FinanceRequest = { id: string; tripId: string; uid: string };

// A draft keeps its ID through a lost acknowledgement. A new draft may
// legitimately contain exactly the same amounts and participants.
export async function createFinanceRecord(
  db: Firestore, tripId: string, kind: 'expenses' | 'payments',
  uid: string, email: string, request: { current: FinanceRequest | null },
  fields: Record<string, unknown>,
) {
  const tripRef = doc(db, 'trips', tripId);
  const records = collection(tripRef, kind);
  if (!request.current || request.current.tripId !== tripId || request.current.uid !== uid) {
    request.current = { id: doc(records).id, tripId, uid };
  }
  const ref = doc(records, request.current.id);
  const timestamp = Timestamp.now();
  const created = await runTransaction(db, async (tx) => {
    const trip = (await tx.get(tripRef)).data();
    if (!trip || trip.isActive === false) throw new Error('This trip is no longer active.');
    const members = [...(trip.users || []), trip.createdBy];
    if (!email || !members.some(member => member?.toLowerCase() === email.toLowerCase())) {
      throw new Error('You are no longer a member of this trip.');
    }
    const existing = await tx.get(ref);
    if (existing.exists()) {
      if (existing.data().createdByUid !== uid) throw new Error('Unable to confirm your previous save.');
      return false;
    }
    tx.set(ref, { ...fields, createdByUid: uid, timestamp });
    return true;
  });
  request.current = null;
  return { id: ref.id, created };
}
