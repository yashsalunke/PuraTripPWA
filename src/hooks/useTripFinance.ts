import { useEffect, useState } from 'react';
import { db } from '../firebase/config';
import { summaryIsCurrent, watchFinanceRecords, watchFinanceSummary, type FinanceRecords, type FinanceSummary } from '../utils/financeRecords';

export function useTripFinance(tripId?: string) {
  const [state, setState] = useState<{ id: string; records: FinanceRecords | null; failed: boolean }>();
  const [cloud, setCloud] = useState<{ id: string; summary: FinanceSummary | null; failed: boolean }>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!tripId) return;
    const stops = [
      watchFinanceRecords(db, tripId,
        records => setState({ id: tripId, records, failed: false }),
        () => setState({ id: tripId, records: null, failed: true })),
      watchFinanceSummary(db, tripId,
        summary => setCloud({ id: tripId, summary, failed: false }),
        () => setCloud({ id: tripId, summary: null, failed: true })),
    ];
    return () => stops.forEach(stop => stop());
  }, [tripId, attempt]);
  const current = state?.id === tripId ? state : undefined;
  const currentCloud = cloud?.id === tripId ? cloud : undefined;
  const records = current?.records;
  const summary = currentCloud?.summary;
  return {
    records,
    summary,
    // Show the last server result while it catches up, but do not act on it.
    updating: Boolean(records && summary && !summaryIsCurrent(summary, records)),
    failed: current?.failed || currentCloud?.failed,
    retry: () => { setState(undefined); setCloud(undefined); setAttempt(value => value + 1); },
  };
}
