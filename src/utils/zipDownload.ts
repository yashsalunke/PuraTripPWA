import { UploadManager } from '../services/UploadManager';

type FileEntry = { url: string; filename: string };

// Simple limited concurrency fetch helper with retries and basic HTML/error detection
async function fetchWithConcurrency(entries: FileEntry[], concurrency = 4, onProgress?: (done: number, total: number) => void) {
  const results: Array<{ entry: FileEntry; data?: ArrayBuffer; error?: { message: string; status?: number; url?: string; isHtml?: boolean } }> = [];
  let index = 0;
  let done = 0;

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
      const storageMatch = url.match(/https:\/\/firebasestorage\.googleapis\.com\/v0\/b\/([^/]+)\/o\/(.+)$/);
      if (storageMatch) {
        const objectPath = decodeURIComponent(storageMatch[2].split(/[?#]/)[0]);
        try {
          let headers: Record<string, string> = {};
          try {
            const { auth } = await import('../firebase/config');
            const user = auth.currentUser;
            if (user) {
              const token = await user.getIdToken();
              headers = { Authorization: `Bearer ${token}` };
            }
          } catch (e) {
            // ignore
          }

          const proxyUrl = `/download?path=${encodeURIComponent(objectPath)}&filename=${encodeURIComponent(filename || objectPath.split('/').pop() || 'file')}`;
          const proxyRes = await fetch(proxyUrl, { headers });
          if (!proxyRes.ok) throw { message: `Proxy HTTP ${proxyRes.status}`, status: proxyRes.status };
          const proxyBuffer = await proxyRes.arrayBuffer();
          return { buffer: proxyBuffer };
        } catch (err) {
          lastError = err;
        }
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
      if (onProgress) onProgress(done, entries.length);
    }
  }

  const workers = [];
  for (let i = 0; i < concurrency; i++) workers.push(worker());
  await Promise.all(workers);
  return results;
}

export async function downloadAsZip(entries: FileEntry[], zipName = 'media.zip', onProgress?: (done: number, total: number) => void) {
  if (!entries || entries.length === 0) return;

  // dynamic import to avoid compile-time missing types and keep bundle small when not used
  const JSZipModule = await import('jszip');
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const JSZip = (JSZipModule as any).default || (JSZipModule as any);
  const jszip = new JSZip();

  // Fetch all files (limited concurrency) and add to zip
  const fetched = await fetchWithConcurrency(entries, 4, onProgress);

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

  const blob = await jszip.generateAsync({ type: 'blob' });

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
  const a = document.createElement('a');
  a.href = blobUrl;
  a.download = zipName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(blobUrl), 20000);
}
