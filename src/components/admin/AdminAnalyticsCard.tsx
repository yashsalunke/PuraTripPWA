import { useState } from 'react';
import { Alert, Box, Card, CardContent, Chip, Collapse, Divider, Stack, Typography } from '@mui/material';
import { BarChart as AnalyticsIcon } from '@mui/icons-material';
import type { AdminAnalytics } from '../../utils/analytics';

const AdminAnalyticsCard = ({ analytics, error }: { analytics: AdminAnalytics | null; error: string }) => {
  const [open, setOpen] = useState(true);
  const toggle = () => setOpen((current) => !current);
  return <Card><CardContent>{analytics ? <>
    <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} justifyContent="space-between" alignItems={{ xs: 'flex-start', md: 'center' }} onClick={toggle} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') toggle(); }} sx={{ cursor: 'pointer' }} role="button" tabIndex={0}>
      <Box><Typography variant="h5" component="h2">App Analytics</Typography><Typography color="text.secondary">Last {analytics.days} days · privacy-safe event counts</Typography></Box>
      <Chip icon={<AnalyticsIcon />} label={`${analytics.totalEvents} events · ${analytics.uniqueUsers} signed-in users`} color="primary" variant="outlined" />
    </Stack>
    <Collapse in={open} timeout="auto" unmountOnExit>
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, 1fr)' }, gap: 2, mt: 2 }}>{Object.entries(analytics.byEvent).sort(([, left], [, right]) => right - left).slice(0, 6).map(([eventName, count]) => <Box key={eventName} sx={{ p: 1.5, border: 1, borderColor: 'divider', borderRadius: 1 }}><Typography variant="body2" color="text.secondary">{eventName}</Typography><Typography variant="h5">{count}</Typography></Box>)}</Box>
      <Divider sx={{ my: 2 }} /><Typography variant="h6" gutterBottom>Most visited routes</Typography>
      <Stack spacing={0.75}>{Object.entries(analytics.byRoute).sort(([, left], [, right]) => right - left).slice(0, 8).map(([route, count]) => <Stack key={route} direction="row" justifyContent="space-between" sx={{ borderBottom: 1, borderColor: 'divider', py: 0.5 }}><Typography sx={{ wordBreak: 'break-all' }}>{route}</Typography><Typography fontWeight={700}>{count}</Typography></Stack>)}</Stack>
    </Collapse>
  </> : <><Typography variant="h5" component="h2" sx={{ mb: 1 }}>App Analytics</Typography><Alert severity="info">{error || 'No analytics data is available yet.'}</Alert></>}</CardContent></Card>;
};

export default AdminAnalyticsCard;
