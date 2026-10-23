// In-process protection against rapid clicks and repeated submit events.
// Firestore rules and deterministic IDs/transactions remain the server-side contract.
const activeWrites = new Set<string>();

export const runWriteOnce = async <T>(key: string, operation: () => Promise<T>): Promise<T | undefined> => {
  if (activeWrites.has(key)) return undefined;
  activeWrites.add(key);
  try { return await operation(); } finally { activeWrites.delete(key); }
};
