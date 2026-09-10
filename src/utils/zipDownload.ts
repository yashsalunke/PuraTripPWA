import { UploadManager } from '../services/UploadManager';
import { auth, functionsBaseUrl } from '../firebase/config';

type FileEntry = { url: string; filename: string };
export type DownloadProgress = {
  stage: 'downloading' | 'packing' | 'saving';
  done: number;
  total: number;
  percent: number;
};

function uniquifyFilenames(entries: FileEntry[]) {
  const seen = new Map<string, number>();

  return entries.map((entry) => {
    const rawName = entry.filename || 'media';
    const count = seen.get(rawName) || 0;
    seen.set(rawName, count + 1);

    if (count === 0) {
      return entry;
    }

    const dotIndex = rawName.lastIndexOf('.');
    const hasExtension = dotIndex > 0 && dotIndex < rawName.length - 1;
    const filename = hasExtension
      ? `${rawName.slice(0, dotIndex)} (${count + 1})${rawName.slice(dotIndex)}`
      : `${rawName} (${count + 1})`;

    return { ...entry, filename };
  });
}

// Simple limited concurrency fetch helper with retries and basic HTML/error detection
async function fetchWithConcurrency(entries: FileEntry[], concurrency = 4, onProgress?: (progress: DownloadProgress) => void) {
  const results: Array<{ entry: FileEntry; data?: ArrayBuffer; error?: { message: string; status?: number; url?: string; isHtml?: boolean } }> = [];
  let index = 0;
  let done = 0;

  function getStorageInfo(storageUrl: string): { bucket: string; objectPath: string } | null {
    const storageMatch = storageUrl.match(/https:\/\/firebasestorage\.googleapis\.com\/v0\/b\/([^/]+)\/o\/(.+)$/);
    if (!storageMatch) return null;

    return {
      bucket: decodeURIComponent(storageMatch[1]),
      objectPath: decodeURIComponent(storageMatch[2].split(/[?#]/)[0]),
    };
  }

  function getTripIdFromObjectPath(objectPath: string): string | null {
    const match = objectPath.match(/^trips\/([^/]+)\//);
    return match ? match[1] : null;
  }

  async function getAuthHeaders(): Promise<Record<string, string>> {
    try {
      const user = auth.currentUser;
      if (user) {
        const token = await user.getIdToken();
        return { Authorization: `Bearer ${token}` };
      }
    } catch (e) {
      // ignore
    }

    return {};
  }

  async function tryFetchProxy(bucket: string, objectPath: string, filename: string) {
    const params = new URLSearchParams({
      path: objectPath,
      bucket,
      filename: filename || objectPath.split('/').pop() || 'file',
    });
    const tripId = getTripIdFromObjectPath(objectPath);
    if (tripId) params.set('tripId', tripId);

    const headers = await getAuthHeaders();
    const relativeUrl = `/download?${params.toString()}`;
    const projectFunctionUrl = `${functionsBaseUrl}/downloadFile?${params.toString()}`;
    const urls = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
      ? [projectFunctionUrl, relativeUrl]
      : [relativeUrl, projectFunctionUrl];

    let lastError: any = null;
    for (const proxyUrl of urls) {
      try {
        const proxyRes = await fetch(proxyUrl, { headers });
        if (!proxyRes.ok) throw { message: `Proxy HTTP ${proxyRes.status}`, status: proxyRes.status };
        const proxyBuffer = await proxyRes.arrayBuffer();
        return { buffer: proxyBuffer };
      } catch (err) {
        lastError = err;
      }
    }

    return { error: lastError };
  }

  async function tryFetch(url: string, filename: string, retries = 2) {
    let lastError: any = null;
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        const res = await fetch(url, { cache: 'no-store' });
        if (!res.ok) throw { message: `HTTP ${res.status}`, status: res.status };
        const buffer = await res.arrayBuffer();
        // quick sanity check: if content-type is html or the first bytes look like an HTML error page, treat as error
        const ct = res.headers.get('content-type') || '';
        const first = new TextDecoder().decode(buffer.slice(0, 256));
        const looksLikeHtml = ct.includes('text/html') || /<html|<!doctype/i.test(first);
        if (looksLikeHtml) throw { message: 'Received HTML instead of media (possible CORS/redirect)', status: res.status };
        return { buffer };
      } catch (err) {
        lastError = err;
        // small backoff
        await new Promise((r) => setTimeout(r, 200 * (attempt + 1)));
      }
    }

    // If direct fetch failed or returned HTML, and this looks like a Firebase Storage URL, try the server proxy
    try {
      const storageInfo = getStorageInfo(url);
      if (storageInfo) {
        const proxyResult = await tryFetchProxy(storageInfo.bucket, storageInfo.objectPath, filename);
        if ((proxyResult as any).buffer) return proxyResult;
        lastError = (proxyResult as any).error || lastError;
      }
    } catch (err) {
      // ignore
    }

    return { error: lastError };
  }

  async function worker() {
    while (index < entries.length) {
      const i = index++;
      const entry = entries[i];
      try {
        const r = await tryFetch(entry.url, entry.filename, 2);
        if ((r as any).buffer) {
          results[i] = { entry, data: (r as any).buffer };
        } else {
          const err = (r as any).error || { message: 'Unknown fetch error' };
          results[i] = { entry, error: { message: String(err.message || err), status: err.status, url: entry.url, isHtml: !!err.message && String(err.message).toLowerCase().includes('html') } };
        }
      } catch (err) {
        results[i] = { entry, error: { message: String(err || 'Unknown'), url: entry.url } };
      }
      done++;
      onProgress?.({ stage: 'downloading', done, total: entries.length, percent: Math.round((done / entries.length) * 80) });
    }
  }

  const workers = [];
  for (let i = 0; i < concurrency; i++) workers.push(worker());
  await Promise.all(workers);
  return results;
}

export async function downloadAsZip(entries: FileEntry[], zipName = 'media.zip', onProgress?: (progress: DownloadProgress) => void) {
  if (!entries || entries.length === 0) return;
  const uniqueEntries = uniquifyFilenames(entries);

  // dynamic import to avoid compile-time missing types and keep bundle small when not used
  const JSZipModule = await import('jszip');
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const JSZip = (JSZipModule as any).default || (JSZipModule as any);
  const jszip = new JSZip();

  // Fetch all files (limited concurrency) and add to zip
  const mobileLike = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;
  const fetched = await fetchWithConcurrency(uniqueEntries, mobileLike ? 2 : 4, onProgress);

  let failed = 0;
  fetched.forEach((r) => {
    if (r.data) {
      // use Uint8Array to ensure binary is preserved
      jszip.file(r.entry.filename, new Uint8Array(r.data));
    } else {
      failed++;
      const err = r.error;
      // Add helpful files to let the user retry or inspect why the fetch failed
      jszip.file(`${r.entry.filename}.error.txt`, `Failed to fetch ${r.entry.filename}: ${String((err && err.message) || err)}\nURL: ${r.entry.url}`);
      jszip.file(`${r.entry.filename}.download-url.txt`, r.entry.url);
    }
  });

  onProgress?.({ stage: 'packing', done: uniqueEntries.length, total: uniqueEntries.length, percent: 80 });
  const blob = await jszip.generateAsync(
    { type: 'blob', streamFiles: true, compression: 'STORE' },
    (metadata: { percent: number }) => onProgress?.({
      stage: 'packing',
      done: uniqueEntries.length,
      total: uniqueEntries.length,
      percent: 80 + Math.round(metadata.percent * 0.19),
    }),
  );

  // if any failed, show a warning unless uploads are active
  if (failed > 0) {
    try {
      if (!UploadManager.hasActiveUploads()) {
        (await import('react-toastify')).toast.warn(`${failed} files failed to fetch and are included as .error.txt in the zip`);
      }
    } catch {
      // ignore toast failures
    }
  }

  // Trigger download
  const blobUrl = URL.createObjectURL(blob);
  onProgress?.({ stage: 'saving', done: uniqueEntries.length, total: uniqueEntries.length, percent: 100 });
  const a = document.createElement('a');
  a.href = blobUrl;
  a.download = zipName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(blobUrl), 20000);
}
