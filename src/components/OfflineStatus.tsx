import React, { useEffect, useState } from 'react';
import { Alert, Box } from '@mui/material';

const OfflineStatus: React.FC = () => {
  const [online, setOnline] = useState(() => navigator.onLine);

  useEffect(() => {
    const updateStatus = () => setOnline(navigator.onLine);
    window.addEventListener('online', updateStatus);
    window.addEventListener('offline', updateStatus);
    return () => {
      window.removeEventListener('online', updateStatus);
      window.removeEventListener('offline', updateStatus);
    };
  }, []);

  if (online) return null;

  return (
    <Box sx={{ position: 'fixed', left: 12, right: 12, bottom: 'var(--app-fixed-bottom)', zIndex: 1600 }}>
      <Alert severity="warning" variant="filled">
        Offline mode. Cached trip data remains available and changes will sync when connected.
      </Alert>
    </Box>
  );
};

export default OfflineStatus;
