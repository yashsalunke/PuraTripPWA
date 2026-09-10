import React from 'react';
import { Alert, Box, Button, Typography } from '@mui/material';
import { getErrorDetails, reportOperationalEvent } from '../utils/operationalEvents';

interface State {
  error: Error | null;
}

class AppErrorBoundary extends React.Component<React.PropsWithChildren, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    const details = getErrorDetails(error);
    reportOperationalEvent('react_render_error', details.message, {
      severity: 'critical',
      metadata: { stack: details.stack, componentStack: info.componentStack || '' },
    });
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <Box sx={{ maxWidth: 640, mx: 'auto', p: 3 }}>
        <Alert severity="error">
          <Typography fontWeight={800}>PuraTrip could not display this screen.</Typography>
          <Typography variant="body2">The error was recorded. Refresh to try again.</Typography>
          <Button sx={{ mt: 1 }} size="small" variant="contained" onClick={() => window.location.reload()}>Refresh</Button>
        </Alert>
      </Box>
    );
  }
}

export default AppErrorBoundary;

