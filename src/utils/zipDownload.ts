/* eslint-disable no-empty, @typescript-eslint/no-unused-vars, @typescript-eslint/no-explicit-any */
import { UploadManager } from '../services/UploadManager';
import { auth, functionsBaseUrl } from '../firebase/config';

export type FileEntry = { url: string; filename: string; size?: number };
export type DownloadResult = { failedEntries: FileEntry[]; downloadedBytes: number };
export type DownloadProgress = {
  stage: 'downloading' | 'packing' | 'saving' | 'paused' | 'cancelled';
  done: number;
  total: number;
  percent: number;
  bytesDone?: number;
  bytesTotal?: number;
  speedBytesPerSecond?: number;
  remainingSeconds?: number;
  currentFile?: string;
};

export type DownloadHistoryEntry = { id: string; startedAt: number; finishedAt?: number; status: 'completed' | 'failed' | 'cancelled'; total: number; bytesTotal?: number };
const HISTORY_KEY = 'puratrip-download-history';
const PENDING_QUEUE_KEY = 'puratrip-pending-downloads';
const activeDownloadKeys = new Set<string>();
// Reads local download history; this state is optional and never changes Firestore.
export const getDownloadHistory = (): DownloadHistoryEntry[] => { try { return JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]'); } catch { return []; } };
// Adds one local history entry, affecting only the user's browser history list.
export const recordDownloadHistory = (entry: DownloadHistoryEntry) => { try { localStorage.setItem(HISTORY_KEY, JSON.stringify([entry, ...getDownloadHistory()].slice(0, 50))); } catch { /* storage optional */ } };
// Clears local download history without deleting downloaded source files.
export const clearDownloadHistory = () => { try { localStorage.removeItem(HISTORY_KEY); } catch { /* storage optional */ } };
export type PendingDownload = { id: string; createdAt: number; zipName: string; entries: FileEntry[] };
// Reads queued downloads used to resume interrupted browser work.
export const getPendingDownloads = (): PendingDownload[] => { try { return JSON.parse(localStorage.getItem(PENDING_QUEUE_KEY) || '[]'); } catch { return []; } };
// Persists the bounded pending queue; changes only local resume state.
const savePendingDownloads = (items: PendingDownload[]) => { try { localStorage.setItem(PENDING_QUEUE_KEY, JSON.stringify(items.slice(-10))); } catch { /* storage optional */ } };
// Removes one pending item after completion/cancellation.
export const removePendingDownload = (id: string) => savePendingDownloads(getPendingDownloads().filter((item) => item.id !== id));
// Requests service-worker background sync when supported; it affects retry scheduling only.
export const registerDownloadBackgroundSync = async () => {
  try {
    const registration = await navigator.serviceWorker?.ready;
    await (registration as ServiceWorkerRegistration & { sync?: { register: (tag: string) => Promise<void> } })?.sync?.register('puratrip-media-download');
  } catch { /* Background Sync is optional and not available on every mobile browser. */ }
};

// Requests a screen wake lock during long downloads; it changes device power state only.
export const requestDownloadWakeLock = async () => {
  try { return await (navigator as Navigator & { wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock?.request('screen'); } catch { return undefined; }
};

// Runs download jobs with bounded concurrency and reports active/total state to the UI.
export async function queueDownloads<T>(jobs: Array<() => Promise<T>>, onChange?: (active: number, total: number) => void) {
  const results: T[] = []; for (let i = 0; i < jobs.length; i++) { onChange?.(i, jobs.length); results.push(await jobs[i]()); } onChange?.(jobs.length, jobs.length); return results;
}

export interface DownloadControls {
  pause: () => void;
  resume: () => void;
  cancel: () => void;
  waitUntilRunnable: () => Promise<void>;
  signal: AbortSignal;
  isPaused: () => boolean;
}

let lastNotifiedPercent = -1;
// Forwards normalized progress to the caller; it changes no persistent state.
export function emitDownloadProgress(progress: DownloadProgress, onProgress?: (progress: DownloadProgress) => void) {
  onProgress?.(progress);
  if (progress.stage === 'cancelled') return;
  if (typeof navigator === 'undefined' || Notification.permission !== 'granted' || !('serviceWorker' in navigator)) return;
  if (progress.percent < 100 && progress.percent - lastNotifiedPercent < 10) return;
  lastNotifiedPercent = progress.percent;
  void navigator.serviceWorker.ready.then((registration) => registration.showNotification(
    progress.stage === 'cancelled' ? 'Media download cancelled' : progress.percent >= 100 ? 'Media download complete' : progress.stage === 'paused' ? 'Media download paused' : progress.stage === 'packing' ? 'Preparing ZIP file' : 'Downloading media',
    ({ body: progress.stage === 'packing' ? `Building ZIP… ${progress.percent}% complete` : progress.stage === 'downloading' ? `${progress.percent}% complete` : progress.stage === 'saving' ? 'Saving download…' : 'Manage this download from the app.', icon: '/ic_launcher.webp', badge: '/notification-badge.png', tag: 'puratrip-media-download', data: { type: 'media_download' }, actions: progress.percent >= 100 || progress.stage === 'cancelled' ? [] : [{ action: progress.stage === 'paused' ? 'resume' : 'pause', title: progress.stage === 'paused' ? 'Resume' : 'Pause' }, { action: 'cancel', title: 'Cancel' }] } as NotificationOptions),
  ) as Promise<void>);
}

// Creates cancellation/pause controls shared by download workers and UI buttons.
export const createDownloadControls = (): DownloadControls => {
  let paused = false;
  let resolveWaiters: Array<() => void> = [];
  const controller = new AbortController();
  const wake = () => { const waiters = resolveWaiters; resolveWaiters = []; waiters.forEach((resolve) => resolve()); };
  if (typeof window !== 'undefined') window.addEventListener('online', wake);
  return {
    pause: () => { paused = true; },
    resume: () => { paused = false; wake(); },
    cancel: () => { controller.abort(); wake(); void navigator.serviceWorker?.ready.then((registration) => registration.getNotifications({ tag: 'puratrip-media-download' }).then((notifications) => notifications.forEach((notification) => notification.close()))); },
    waitUntilRunnable: async () => {
      if (controller.signal.aborted) throw new DOMException('Download cancelled', 'AbortError');
      while (paused || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
        if (controller.signal.aborted) throw new DOMException('Download cancelled', 'AbortError');
        await new Promise<void>((resolve) => { resolveWaiters.push(resolve); });
      }
    },
    signal: controller.signal,
    isPaused: () => paused || (typeof navigator !== 'undefined' && navigator.onLine === false),
  };
};

// Detects whether the browser can share file objects; this selects native share vs ZIP fallback.
const canShareFiles = () => {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function') return false;
  try {
    return navigator.canShare({ files: [new File([''], 'media.txt', { type: 'text/plain' })] });
  } catch {
    return false;
  }
};

// Makes duplicate filenames unique so downloaded files do not overwrite each other.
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
// Fetches selected files with bounded parallelism and progress/cancellation propagation.
async function fetchWithConcurrency(entries: FileEntry[], concurrency = 4, onProgress?: (progress: DownloadProgress) => void, controls?: DownloadControls) {
  const results: Array<{ entry: FileEntry; data?: ArrayBuffer; error?: { message: string; status?: number; url?: string; isHtml?: boolean } }> = [];
  let index = 0;
  let done = 0;
  const startedAt = Date.now();
  let bytesDone = 0;
  const bytesTotal = entries.reduce((sum, entry) => sum + (entry.size || 0), 0) || undefined;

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
        const proxyRes = await fetch(proxyUrl, { headers, signal: controls?.signal });
        if (!proxyRes.ok) throw { message: `Proxy HTTP ${proxyRes.status}`, status: proxyRes.status };
        const proxyBuffer = await proxyRes.arrayBuffer();
        return { buffer: proxyBuffer };
      } catch (err) {
        lastError = err;
      }
    }

    return { error: lastError };
  }

  async function tryFetch(url: string, filename: string, retries = 2, onBytes?: (bytes: number) => void) {
    let lastError: any = null;
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        await controls?.waitUntilRunnable();
        const res = await fetch(url, { cache: 'no-store', signal: controls?.signal });
        if (!res.ok) throw { message: `HTTP ${res.status}`, status: res.status };
        let buffer: ArrayBuffer;
        if (res.body) {
          const reader = res.body.getReader();
          const chunks: Uint8Array[] = [];
          let length = 0;
          while (true) {
            const chunk = await reader.read();
            if (chunk.done) break;
            chunks.push(chunk.value);
            length += chunk.value.byteLength;
            onBytes?.(chunk.value.byteLength);
          }
          const merged = new Uint8Array(length);
          let offset = 0;
          chunks.forEach((chunk) => { merged.set(chunk, offset); offset += chunk.byteLength; });
          buffer = merged.buffer;
        } else buffer = await res.arrayBuffer();
        // quick sanity check: if content-type is html or the first bytes look like an HTML error page, treat as error
        const ct = res.headers.get('content-type') || '';
        const first = new TextDecoder().decode(buffer.slice(0, 256));
        const looksLikeHtml = ct.includes('text/html') || /<html|<!doctype/i.test(first);
        if (looksLikeHtml) throw { message: 'Received HTML instead of media (possible CORS/redirect)', status: res.status };
        return { buffer };
      } catch (err) {
        if (controls?.signal.aborted) throw err;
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
        await controls?.waitUntilRunnable();
        if (controls?.isPaused()) emitDownloadProgress({ stage: 'paused', done, total: entries.length, percent: Math.round((done / entries.length) * 80) }, onProgress);
        let currentFileBytes = 0;
        const r = await tryFetch(entry.url, entry.filename, 2, (chunkBytes) => {
          currentFileBytes += chunkBytes;
          const elapsed = Math.max(1, (Date.now() - startedAt) / 1000);
          const inFlightBytes = bytesDone + currentFileBytes;
          const speedBytesPerSecond = inFlightBytes / elapsed;
          emitDownloadProgress({ stage: 'downloading', done, total: entries.length, percent: Math.round(((done + (entry.size ? currentFileBytes / entry.size : 0)) / entries.length) * 80), bytesDone: inFlightBytes, bytesTotal, speedBytesPerSecond, remainingSeconds: bytesTotal && speedBytesPerSecond ? Math.max(0, (bytesTotal - inFlightBytes) / speedBytesPerSecond) : undefined, currentFile: entry.filename }, onProgress);
        });
        if ((r as any).buffer) {
          results[i] = { entry, data: (r as any).buffer };
        } else {
          const err = (r as any).error || { message: 'Unknown fetch error' };
          results[i] = { entry, error: { message: String(err.message || err), status: err.status, url: entry.url, isHtml: !!err.message && String(err.message).toLowerCase().includes('html') } };
        }
      } catch (err) {
        if (controls?.signal.aborted) {
          emitDownloadProgress({ stage: 'cancelled', done, total: entries.length, percent: Math.round((done / entries.length) * 80) }, onProgress);
          return;
        }
        results[i] = { entry, error: { message: String(err || 'Unknown'), url: entry.url } };
      }
      done++;
      bytesDone += results[i]?.data?.byteLength || 0;
      const elapsed = Math.max(1, (Date.now() - startedAt) / 1000);
      const speedBytesPerSecond = bytesDone / elapsed;
      emitDownloadProgress({ stage: 'downloading', done, total: entries.length, percent: Math.round((done / entries.length) * 80), bytesDone, bytesTotal, speedBytesPerSecond, remainingSeconds: speedBytesPerSecond > 0 ? Math.max(0, ((bytesTotal || (bytesDone / Math.max(1, done)) * entries.length) - bytesDone) / speedBytesPerSecond) : undefined, currentFile: entry.filename }, onProgress);
    }
  }

  const workers = [];
  for (let i = 0; i < concurrency; i++) workers.push(worker());
  await Promise.all(workers);
  return results;
}

// Fetches files, creates a ZIP, and triggers a browser download; local progress state is reported to the caller.
export async function downloadAsZip(entries: FileEntry[], zipName = 'media.zip', onProgress?: (progress: DownloadProgress) => void, controls?: DownloadControls): Promise<DownloadResult | undefined> {
  if (!entries || entries.length === 0) return undefined;
  const downloadKey = entries.map((entry) => entry.url).sort().join('|');
  if (activeDownloadKeys.has(downloadKey)) throw new Error('This media selection is already downloading.');
  activeDownloadKeys.add(downloadKey);
  const historyId = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const pending: PendingDownload = { id: historyId, createdAt: Date.now(), zipName, entries };
  savePendingDownloads([...getPendingDownloads(), pending]);
  void registerDownloadBackgroundSync();
  const startedAt = Date.now();
  const wakeLock = await requestDownloadWakeLock();
  const uniqueEntries = uniquifyFilenames(entries);

  // dynamic import to avoid compile-time missing types and keep bundle small when not used
  const JSZipModule = await import('jszip');
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const JSZip = (JSZipModule as any).default || (JSZipModule as any);
  const jszip = new JSZip();

  // Fetch all files (limited concurrency) and add to zip
  const mobileLike = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;
  let fetched;
  try { fetched = await fetchWithConcurrency(uniqueEntries, mobileLike ? 2 : 4, onProgress, controls); } catch (error) { activeDownloadKeys.delete(downloadKey); removePendingDownload(historyId); recordDownloadHistory({ id: historyId, startedAt, finishedAt: Date.now(), status: controls?.signal.aborted ? 'cancelled' : 'failed', total: entries.length }); await wakeLock?.release(); throw error; }

  let failed = 0;
  const failedEntries: FileEntry[] = [];
  fetched.forEach((r) => {
    if (r.data) {
      // use Uint8Array to ensure binary is preserved
      jszip.file(r.entry.filename, new Uint8Array(r.data));
    } else {
      failed++;
      failedEntries.push(r.entry);
      const err = r.error;
      // Add helpful files to let the user retry or inspect why the fetch failed
      jszip.file(`${r.entry.filename}.error.txt`, `Failed to fetch ${r.entry.filename}: ${String((err && err.message) || err)}\nURL: ${r.entry.url}`);
      jszip.file(`${r.entry.filename}.download-url.txt`, r.entry.url);
    }
  });

  emitDownloadProgress({ stage: 'packing', done: uniqueEntries.length, total: uniqueEntries.length, percent: 80 }, onProgress);
  await controls?.waitUntilRunnable();
  const blob = await jszip.generateAsync(
    { type: 'blob', streamFiles: true, compression: 'STORE' },
    (metadata: { percent: number }) => emitDownloadProgress({
      stage: 'packing',
      done: uniqueEntries.length,
      total: uniqueEntries.length,
      percent: 80 + Math.round(metadata.percent * 0.19),
    }, onProgress),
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
  emitDownloadProgress({ stage: 'saving', done: uniqueEntries.length, total: uniqueEntries.length, percent: 100 }, onProgress);
  const a = document.createElement('a');
  a.href = blobUrl;
  a.download = zipName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(blobUrl), 20000);
  recordDownloadHistory({ id: historyId, startedAt, finishedAt: Date.now(), status: 'completed', total: entries.length, bytesTotal: fetched.reduce((sum, item) => sum + (item.data?.byteLength || 0), 0) });
  removePendingDownload(historyId);
  await wakeLock?.release();
  activeDownloadKeys.delete(downloadKey);
  return { failedEntries, downloadedBytes: fetched.reduce((sum, item) => sum + (item.data?.byteLength || 0), 0) };
}

// Fetches files and invokes native sharing when available, otherwise returns a result for fallback handling.
export async function shareAsFiles(entries: FileEntry[], title: string, onProgress?: (progress: DownloadProgress) => void, controls?: DownloadControls) {
  if (!entries.length || !canShareFiles()) return false;
  const fetched = await fetchWithConcurrency(entries, 4, onProgress, controls);
  const files = fetched
    .filter((result): result is typeof result & { data: ArrayBuffer } => Boolean(result.data))
    .map((result) => new File([result.data], result.entry.filename, { type: 'application/octet-stream' }));
  if (!files.length || files.length !== entries.length) return false;
  emitDownloadProgress({ stage: 'saving', done: files.length, total: files.length, percent: 100 }, onProgress);
  await navigator.share({ title, files });
  return true;
}
/* eslint-disable no-empty, @typescript-eslint/no-unused-vars, @typescript-eslint/no-explicit-any */
