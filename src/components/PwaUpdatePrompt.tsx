import { useEffect, useState } from 'react';
import { Alert, Button, Snackbar } from '@mui/material';
import { applyPwaUpdate, subscribeToPwaUpdate } from '../pwaUpdate';
import { APP_VERSION } from '../config/appVersion';

const PwaUpdatePrompt = () => {
  const [updateAvailable, setUpdateAvailable] = useState(false);

  useEffect(() => {
    const unsubscribe = subscribeToPwaUpdate(() => setUpdateAvailable(true));
    return () => { unsubscribe(); };
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch(`/app-version.json?ts=${Date.now()}`, { cache: 'no-store' })
      .then((response) => response.ok ? response.json() as Promise<{ version?: string }> : null)
      .then((latest) => {
        if (!cancelled && latest?.version && latest.version !== APP_VERSION) setUpdateAvailable(true);
      })
      .catch(() => undefined);
    return () => { cancelled = true; };
  }, []);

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
          <Button color="inherit" size="small" onClick={applyPwaUpdate}>
            Refresh
          </Button>
        )}
      >
        A newer version of PuraTrip is available.
      </Alert>
    </Snackbar>
  );
};

export default PwaUpdatePrompt;
