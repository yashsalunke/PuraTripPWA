// Update UX replaces stale assets without deleting IndexedDB or Firebase Auth.
import { useEffect, useState } from 'react';
import { Alert, Button, Snackbar } from '@mui/material';
import { applyPwaUpdate, subscribeToPwaUpdate } from '../pwaUpdate';
import { APP_VERSION } from '../config/appVersion';

const PwaUpdatePrompt = () => {
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [updating, setUpdating] = useState(false);

  useEffect(() => {
    const unsubscribe = subscribeToPwaUpdate(() => setUpdateAvailable(true));
    return () => { unsubscribe(); };
  }, []);

  useEffect(() => {
    const justRefreshed = sessionStorage.getItem('puratrip:update-refreshing') === '1';
    if (justRefreshed) sessionStorage.removeItem('puratrip:update-refreshing');
    let cancelled = false;
    const checkVersion = () => fetch(`/app-version.json?ts=${Date.now()}`, { cache: 'no-store' })
      .then((response) => response.ok ? response.json() as Promise<{ version?: string }> : null)
      .then((latest) => {
        if (!cancelled && latest?.version && latest.version !== APP_VERSION) setUpdateAvailable(true);
      })
      .catch(() => undefined);
    if (!justRefreshed) void checkVersion();
    const interval = window.setInterval(() => { void checkVersion(); }, 5 * 60 * 1000);
    const onVisible = () => { if (document.visibilityState === 'visible') void checkVersion(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { cancelled = true; window.clearInterval(interval); document.removeEventListener('visibilitychange', onVisible); };
  }, []);

  const handleRefresh = async () => {
    if (updating) return;
    setUpdating(true);
    try {
      await Promise.race([
        applyPwaUpdate(),
        new Promise<void>((resolve) => window.setTimeout(resolve, 5000)),
      ]);
      // Remove only the PWA caches and worker. Auth persistence is not stored
      // in Cache Storage, so this keeps the user signed in.
      if ('caches' in window) {
        await Promise.all((await caches.keys()).map((name) => caches.delete(name)));
      }
      if ('serviceWorker' in navigator) {
        await Promise.all((await navigator.serviceWorker.getRegistrations()).map((registration) => registration.unregister()));
      }
      sessionStorage.setItem('puratrip:update-refreshing', '1');
      const url = new URL(window.location.href);
      url.searchParams.set('appRefresh', String(Date.now()));
      window.location.replace(url.toString());
    } catch {
      setUpdating(false);
    }
  };

  return (
    <Snackbar
      open={updateAvailable}
      anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      sx={{ mb: { xs: 7, sm: 2 } }}
    >
      <Alert
        severity="info"
        variant="filled"
        action={(
          <Button color="inherit" size="small" onClick={() => void handleRefresh()} disabled={updating}>
            {updating ? 'Updating…' : 'Refresh'}
          </Button>
        )}
      >
        {updating ? 'Updating PuraTrip in the background. Please wait…' : 'A newer version of PuraTrip is available.'}
      </Alert>
    </Snackbar>
  );
};

export default PwaUpdatePrompt;
