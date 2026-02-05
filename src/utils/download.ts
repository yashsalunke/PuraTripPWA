export async function downloadUrl(url: string, filename: string) {
  // Robust download helper:
  // 1) Try to fetch the URL and ensure it returns a binary (not HTML).
  // 2) Create a blob URL and programmatically click an anchor to force download.
  // 3) If the response looks like an HTML error (often CORS/redirect), and the URL is a Firebase Storage URL,
  //    try to resolve a signed download URL via the Storage SDK and retry.
  // 4) If all else fails, open the URL in a new tab as a last resort.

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
      // Try a couple of click methods to be robust across browsers
      a.click();
      a.dispatchEvent(new MouseEvent('click'));

      setTimeout(() => {
        try { a.remove(); } catch {}
        try { URL.revokeObjectURL(blobUrl); } catch {}
      }, 15000);
      return true;
    } catch (err) {
      console.warn('Anchor-download approach failed, falling back to opening blob in new tab', err);
      try {
        const w = window.open('', '_blank');
        if (w) {
          w.location.href = blobUrl;
          setTimeout(() => { try { URL.revokeObjectURL(blobUrl); } catch {} }, 15000);
          return true;
        }
      } catch (e) {
        console.warn('Opening blob in new tab failed', e);
      }
      throw new Error('Download click/open failed');
    }
  }

  try {
    // Primary attempt
    await tryFetchAndDownload(url);
    return;
  } catch (err) {
    console.warn('Primary download attempt failed', err);
  }

  // If the URL is a Firebase Storage REST URL, try a few fallbacks:
  // 1) Resolve a signed URL with the Storage SDK and retry
  // 2) If that fails, call our server-side proxy (/download) which will stream the file with correct headers
  try {
    const storageMatch = url.match(/https:\/\/firebasestorage\.googleapis\.com\/v0\/b\/([^/]+)\/o\/(.+)$/);
    if (storageMatch) {
      const objectPath = decodeURIComponent(storageMatch[2].split(/[?#]/)[0]);
      // Try Storage SDK signed URL first
      try {
        const { ref, getDownloadURL } = await import('firebase/storage');
        const { storage } = await import('../firebase/config');
        const storageRef = ref(storage, objectPath);
        const signed = await getDownloadURL(storageRef);
        try {
          await tryFetchAndDownload(signed);
          return;
        } catch (err) {
          console.warn('Retry with storage SDK signed URL failed', err);
        }
      } catch (err) {
        console.warn('Failed to resolve signed URL via Storage SDK', err);
      }

      // Finally try server-side proxy. Include ID token for auth if available.
      try {
        let headers = {};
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

        const proxyUrl = `/download?path=${encodeURIComponent(objectPath)}&filename=${encodeURIComponent(filename)}`;
        const proxyRes = await fetch(proxyUrl, { headers });
        if (!proxyRes.ok) throw new Error(`Proxy download failed: ${proxyRes.status}`);

        // Proxy streams the file; get blob and trigger download
        const proxyBlob = await proxyRes.blob();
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
        console.warn('Proxy download failed', err);
      }
    }
  } catch (err) {
    console.warn('Storage URL detection failed', err);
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
