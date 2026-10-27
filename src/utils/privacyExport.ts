import { httpsCallable } from 'firebase/functions';
import { getBlob, ref } from 'firebase/storage';
import { auth, functions, functionsBaseUrl, storage } from '../firebase/config';

export async function exportPrivacyData() {
  const result = await httpsCallable<Record<string, never>, { storagePath: string }>(functions, 'exportMyPrivacyData')({});
  let blob: Blob;
  try { blob = await getBlob(ref(storage, result.data.storagePath)); }
  catch {
    const token = await auth.currentUser?.getIdToken();
    if (!token) throw new Error('Sign in again to download your export.');
    const params = new URLSearchParams({ path: result.data.storagePath, filename: 'puratrip-data.json' });
    const proxy = import.meta.env.DEV ? `${functionsBaseUrl}/downloadFile` : '/download';
    const response = await fetch(`${proxy}?${params}`, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
    if (!response.ok) throw new Error('Your export could not be downloaded. Please try again or contact privacy support.');
    blob = await response.blob();
  }
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url; anchor.download = `puratrip-data-${new Date().toISOString().slice(0, 10)}.json`; anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
