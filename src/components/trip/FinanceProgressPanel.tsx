import React from 'react';
import { LinearProgress, Paper, Typography } from '@mui/material';

const FinanceProgressPanel: React.FC<{ label: string }> = ({ label }) => (
  <Paper elevation={4} sx={{ position: 'fixed', right: { xs: 16, sm: 24 }, bottom: { xs: 'var(--app-fixed-bottom-raised)', sm: 24 }, width: { xs: 'calc(100% - 32px)', sm: 360 }, p: 2, zIndex: 1500 }}>
    <Typography variant="body2" sx={{ fontWeight: 600, mb: 1 }}>{label}</Typography>
    <LinearProgress />
  </Paper>
);

export default FinanceProgressPanel;
