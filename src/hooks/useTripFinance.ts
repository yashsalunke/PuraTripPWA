import { useEffect, useState } from 'react';
import { db } from '../firebase/config';
import { watchFinanceRecords, type FinanceRecords } from '../utils/financeRecords';

export function useTripFinance(tripId?: string) {
  const [state, setState] = useState<{ id: string; records: FinanceRecords | null; failed: boolean }>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!tripId) return;
    return watchFinanceRecords(db, tripId,
      records => setState({ id: tripId, records, failed: false }),
      () => setState({ id: tripId, records: null, failed: true }));
  }, [tripId, attempt]);
  const current = state?.id === tripId ? state : undefined;
  return {
    records: current?.records,
    failed: current?.failed,
    retry: () => { setState(undefined); setAttempt(value => value + 1); },
  };
}
