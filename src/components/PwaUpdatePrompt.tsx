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
    let cancelled = false;
    const checkVersion = () => fetch(`/app-version.json?ts=${Date.now()}`, { cache: 'no-store' })
      .then((response) => response.ok ? response.json() as Promise<{ version?: string }> : null)
      .then((latest) => {
        if (!cancelled && latest?.version && latest.version !== APP_VERSION) setUpdateAvailable(true);
      })
      .catch(() => undefined);
    void checkVersion();
    const interval = window.setInterval(() => { void checkVersion(); }, 5 * 60 * 1000);
    const onVisible = () => { if (document.visibilityState === 'visible') void checkVersion(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { cancelled = true; window.clearInterval(interval); document.removeEventListener('visibilitychange', onVisible); };
  }, []);

  const handleRefresh = async () => {
    if (updating) return;
    setUpdating(true);
    try {
      await applyPwaUpdate();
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
