/* eslint-disable no-empty, @typescript-eslint/no-unused-vars */
// Downloads use the authenticated backend proxy; a Storage URL is not an auth
// boundary exposed directly to the browser.
import { auth, functionsBaseUrl, storage } from '../firebase/config';

// Downloads a Storage URL directly or through the authenticated proxy; it changes only local/browser download state.
export async function downloadUrl(url: string, filename: string) {
  // Robust download helper:
  // 1) Try to fetch the URL and ensure it returns a binary (not HTML).
  // 2) Create a blob URL and programmatically click an anchor to force download.
  // 3) If the response looks like an HTML error (often CORS/redirect), and the URL is a Firebase Storage URL,
  //    try to resolve a signed download URL via the Storage SDK and retry.
  // 4) If all else fails, open the URL in a new tab as a last resort.

  // Fetches bytes with the selected URL and saves them as the requested filename.
  async function tryFetchAndDownload(fetchUrl: string) {
    const res = await fetch(fetchUrl, { cache: 'no-store' });
    if (!res.ok) throw new Error(`Network response was not ok (${res.status})`);

    const contentType = res.headers.get('content-type') || '';
    const buffer = await res.arrayBuffer();

    // Detect HTML error pages (common when the signed URL expired, or CORS redirected to an auth page)
    const first = new TextDecoder().decode(buffer.slice(0, 256));
    const looksLikeHtml = contentType.includes('text/html') || /<html|<!doctype/i.test(first);
    if (looksLikeHtml) throw new Error('Received HTML instead of binary; possible CORS/redirect');

    const blob = new Blob([buffer]);
    const blobUrl = URL.createObjectURL(blob);

    try {
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = filename;
      a.style.display = 'none';
      document.body.appendChild(a);
      // A single click avoids duplicate downloads on browsers that honor both events.
      a.click();

      setTimeout(() => {
        try { a.remove(); } catch {}
        try { URL.revokeObjectURL(blobUrl); } catch {}
      }, 15000);
      return true;
    } catch (err) {
      console.error('Anchor-download approach failed, falling back to opening blob in new tab', err);
      try {
        const w = window.open('', '_blank');
        if (w) {
          w.location.href = blobUrl;
          setTimeout(() => { try { URL.revokeObjectURL(blobUrl); } catch {} }, 15000);
          return true;
        }
      } catch (e) {
        console.error('Opening blob in new tab failed', e);
      }
      throw new Error('Download click/open failed');
    }
  }

  // Parses Firebase Storage URLs so protected files can use the Cloud Function proxy.
  function getStorageInfo(storageUrl: string): { bucket: string; objectPath: string } | null {
    const storageMatch = storageUrl.match(/https:\/\/firebasestorage\.googleapis\.com\/v0\/b\/([^/]+)\/o\/(.+)$/);
    if (!storageMatch) return null;

    return {
      bucket: decodeURIComponent(storageMatch[1]),
      objectPath: decodeURIComponent(storageMatch[2].split(/[?#]/)[0]),
    };
  }

  // Extracts a trip id from a Storage path for proxy authorization context.
  function getTripIdFromObjectPath(objectPath: string): string | null {
    const match = objectPath.match(/^trips\/([^/]+)\//);
    return match ? match[1] : null;
  }

  // Reads the current Firebase ID token for authenticated proxy requests.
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

  // Fetches protected Storage bytes through the backend and preserves response filename handling.
  async function fetchProxyDownload(bucket: string, objectPath: string) {
    const params = new URLSearchParams({
      path: objectPath,
      bucket,
      filename,
    });
    const tripId = getTripIdFromObjectPath(objectPath);
    if (tripId) params.set('tripId', tripId);

    const headers = await getAuthHeaders();
    const relativeUrl = `/download?${params.toString()}`;
    const projectFunctionUrl = `${functionsBaseUrl}/downloadFile?${params.toString()}`;
    const urls = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
      ? [projectFunctionUrl, relativeUrl]
      : [relativeUrl, projectFunctionUrl];

    let lastError: unknown = null;
    for (const proxyUrl of urls) {
      try {
        const proxyRes = await fetch(proxyUrl, { headers });
        if (!proxyRes.ok) throw new Error(`Proxy download failed: ${proxyRes.status}`);

        const proxyBlob = await proxyRes.blob();
        const proxyType = proxyRes.headers.get('content-type') || '';
        if (proxyType.includes('text/html') || proxyBlob.size === 0) throw new Error('Download proxy returned an invalid response');
        const blobUrl = URL.createObjectURL(proxyBlob);
        const a = document.createElement('a');
        a.href = blobUrl;
        a.download = filename;
        a.style.display = 'none';
        document.body.appendChild(a);
        a.click();
        setTimeout(() => { try { a.remove(); } catch {} ; try { URL.revokeObjectURL(blobUrl); } catch {} }, 15000);
        return;
      } catch (err) {
        lastError = err;
      console.error('Proxy download failed', err);
      }
    }

    throw lastError || new Error('Proxy download failed');
  }

  try {
    // Primary attempt
    await tryFetchAndDownload(url);
    return;
  } catch (err) {
    console.error('Primary download attempt failed', err);
  }

  // If the URL is a Firebase Storage REST URL, try a few fallbacks:
  // 1) Resolve a signed URL with the Storage SDK and retry
  // 2) If that fails, call our server-side proxy (/download) which will stream the file with correct headers
  try {
    const storageInfo = getStorageInfo(url);
    if (storageInfo) {
      const { bucket, objectPath } = storageInfo;
      // Try Storage SDK signed URL first
      try {
        const { ref, getDownloadURL } = await import('firebase/storage');
        const storageRef = ref(storage, objectPath);
        const signed = await getDownloadURL(storageRef);
        try {
          await tryFetchAndDownload(signed);
          return;
        } catch (err) {
          console.error('Retry with storage SDK signed URL failed', err);
        }
      } catch (err) {
        console.error('Failed to resolve signed URL via Storage SDK', err);
      }

      // Finally try server-side proxy. Include ID token for auth if available.
      try { await fetchProxyDownload(bucket, objectPath); return; } catch (err) { console.error('Proxy download failed', err); }
    }
  } catch (err) {
    console.error('Storage URL detection failed', err);
  }

  // Final fallback: open the original URL in a new tab so the user can save manually
  try {
    window.open(url, '_blank');
  } catch (e) {
    console.error('Final download fallback failed', e);
    try {
      const { UploadManager } = await import('../services/UploadManager');
      if (!UploadManager.hasActiveUploads()) {
        alert('Download failed. The file may be blocked by the browser. Try opening it in a new tab and saving from there.');
      }
    } catch (err) {
      alert('Download failed. The file may be blocked by the browser. Try opening it in a new tab and saving from there.');
    }
  }
}
/* eslint-disable no-empty, @typescript-eslint/no-unused-vars */
