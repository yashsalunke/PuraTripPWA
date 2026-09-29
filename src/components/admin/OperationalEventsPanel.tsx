import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Box, Button, Card, CardContent, Checkbox, Chip, CircularProgress, Collapse, FormControl, InputLabel, MenuItem, Select, Stack, Typography, IconButton } from '@mui/material';
import { Refresh as RefreshIcon, ExpandMore as ExpandMoreIcon, DoneAll as DoneAllIcon } from '@mui/icons-material';
import { getOperationalEvents, updateOperationalEventStatus, type OperationalEvent, type OperationalSeverity, type OperationalSource, type OperationalStatus } from '../../utils/operationalEvents';

const formatTime = (value: number | null) => value ? new Date(value).toLocaleString() : 'Pending timestamp';
const severityColor = (severity: OperationalSeverity): 'default' | 'info' | 'warning' | 'error' => severity === 'critical' || severity === 'error' ? 'error' : severity;

const OperationalEventsPanel = () => {
  const [events, setEvents] = useState<OperationalEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [status, setStatus] = useState<OperationalStatus | 'all'>('open');
  const [source, setSource] = useState<OperationalSource | 'all'>('all');
  const [severity, setSeverity] = useState<OperationalSeverity | 'all'>('all');
  const [updatingId, setUpdatingId] = useState('');
  const [open, setOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const result = await getOperationalEvents({ status, source, severity, limit: 100 });
      setEvents(result.events);
      setSelectedIds(new Set());
    } catch (loadError) {
      setError((loadError as Error).message || 'Operational events are unavailable.');
    } finally {
      setLoading(false);
    }
  }, [severity, source, status]);

  useEffect(() => { void load(); }, [load]);

  const counts = useMemo(() => ({
    critical: events.filter((event) => event.severity === 'critical').length,
    errors: events.filter((event) => event.severity === 'error').length,
    notification: events.filter((event) => event.source === 'notification').length,
    upload: events.filter((event) => event.source === 'upload').length,
  }), [events]);

  const setEventStatus = async (event: OperationalEvent, nextStatus: OperationalStatus) => {
    try {
      setUpdatingId(event.id);
      await updateOperationalEventStatus(event.id, nextStatus);
      setEvents((current) => status === 'all'
        ? current.map((item) => item.id === event.id ? { ...item, status: nextStatus } : item)
        : current.filter((item) => item.id !== event.id));
    } catch (updateError) {
      setError((updateError as Error).message || 'Could not update the event.');
    } finally {
      setUpdatingId('');
    }
  };

  const resolveSelected = async () => {
    const selected = events.filter((event) => selectedIds.has(event.id) && event.status === 'open');
    for (const event of selected) await setEventStatus(event, 'resolved');
    setSelectedIds(new Set());
  };

  return (
    <Card>
      <CardContent sx={{ p: { xs: 2, md: 3 } }}>
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} justifyContent="space-between" alignItems={{ md: 'center' }} role="button" tabIndex={0} onClick={() => setOpen((value) => !value)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setOpen((value) => !value); } }} sx={{ cursor: 'pointer' }}>
          <Box>
            <Typography variant="h5" component="h2">Operational Health</Typography>
            <Typography color="text.secondary">Frontend, upload, Function, and notification delivery events.</Typography>
          </Box>
          <Stack direction="row" spacing={1} alignItems="center"><Button startIcon={<RefreshIcon />} variant="outlined" onClick={(event) => { event.stopPropagation(); void load(); }} disabled={loading}>Refresh</Button><IconButton aria-label={open ? 'Collapse operational health' : 'Expand operational health'} onClick={(event) => { event.stopPropagation(); setOpen((value) => !value); }}><ExpandMoreIcon sx={{ transform: open ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 160ms ease' }} /></IconButton></Stack>
        </Stack>

        <Collapse in={open} timeout="auto" unmountOnExit>
        <Stack direction="row" flexWrap="wrap" gap={1} sx={{ my: 2 }}>
          <Chip color={counts.critical ? 'error' : 'default'} label={`${counts.critical} critical`} />
          <Chip color={counts.errors ? 'warning' : 'default'} label={`${counts.errors} errors`} />
          <Chip label={`${counts.notification} notification`} />
          <Chip label={`${counts.upload} upload`} />
        </Stack>
        {events.some((event) => event.status === 'open') && <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 2 }}><Button size="small" startIcon={<DoneAllIcon />} variant="outlined" onClick={() => setSelectedIds(selectedIds.size === events.filter((event) => event.status === 'open').length ? new Set() : new Set(events.filter((event) => event.status === 'open').map((event) => event.id)))}>{selectedIds.size ? `${selectedIds.size} selected` : 'Select incidents'}</Button>{selectedIds.size > 0 && <Button size="small" variant="contained" onClick={() => void resolveSelected()} disabled={Boolean(updatingId)}>Resolve selected</Button>}</Stack>}

        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, 1fr)' }, gap: 1.5, mb: 2 }}>
          <FormControl size="small"><InputLabel>Status</InputLabel><Select label="Status" value={status} onChange={(event) => setStatus(event.target.value as OperationalStatus | 'all')}><MenuItem value="open">Open</MenuItem><MenuItem value="resolved">Resolved</MenuItem><MenuItem value="all">All</MenuItem></Select></FormControl>
          <FormControl size="small"><InputLabel>Source</InputLabel><Select label="Source" value={source} onChange={(event) => setSource(event.target.value as OperationalSource | 'all')}><MenuItem value="all">All</MenuItem><MenuItem value="frontend">Frontend</MenuItem><MenuItem value="upload">Upload</MenuItem><MenuItem value="function">Function</MenuItem><MenuItem value="notification">Notification</MenuItem></Select></FormControl>
          <FormControl size="small"><InputLabel>Severity</InputLabel><Select label="Severity" value={severity} onChange={(event) => setSeverity(event.target.value as OperationalSeverity | 'all')}><MenuItem value="all">All</MenuItem><MenuItem value="critical">Critical</MenuItem><MenuItem value="error">Error</MenuItem><MenuItem value="warning">Warning</MenuItem><MenuItem value="info">Info</MenuItem></Select></FormControl>
        </Box>

        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        {loading ? <Box sx={{ display: 'grid', placeItems: 'center', py: 4 }}><CircularProgress size={28} /></Box> : events.length === 0 ? <Alert severity="success">No matching operational events.</Alert> : (
          <Stack spacing={1.25}>
            {events.map((event) => (
              <Box key={event.id} sx={{ border: 1, borderColor: event.severity === 'critical' ? 'error.main' : 'divider', borderRadius: 1.5, p: 1.5 }}>
                <Stack direction="row" spacing={1} alignItems="flex-start" justifyContent="space-between">
                  <Checkbox sx={{ p: 0.5, mt: -0.25, flexShrink: 0 }} checked={selectedIds.has(event.id)} disabled={event.status !== 'open'} onChange={() => setSelectedIds((current) => { const next = new Set(current); if (next.has(event.id)) next.delete(event.id); else next.add(event.id); return next; })} inputProps={{ 'aria-label': `Select incident ${event.eventType}` }} />
                  <Box sx={{ minWidth: 0, flex: 1 }}>
                    <Stack direction="row" flexWrap="wrap" gap={0.75} alignItems="center">
                      <Chip size="small" color={severityColor(event.severity)} label={event.severity} />
                      <Chip size="small" variant="outlined" label={event.source} />
                      <Typography fontWeight={800}>{event.eventType}</Typography>
                    </Stack>
                    <Typography variant="body2" sx={{ mt: 0.75, wordBreak: 'break-word' }}>{event.message}</Typography>
                    <Typography variant="caption" color="text.secondary">{formatTime(event.createdAtMillis)}{event.tripId ? ` · Trip ${event.tripId}` : ''}{event.email ? ` · ${event.email}` : ''}</Typography>
                    {Object.keys(event.metadata || {}).length > 0 && <Typography component="pre" variant="caption" sx={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word', bgcolor: 'action.hover', p: 1, borderRadius: 1, mt: 1, mb: 0 }}>{JSON.stringify(event.metadata, null, 2)}</Typography>}
                  </Box>
                  <Button size="small" sx={{ alignSelf: { xs: 'stretch', sm: 'flex-start' } }} disabled={updatingId === event.id} onClick={() => void setEventStatus(event, event.status === 'open' ? 'resolved' : 'open')}>{event.status === 'open' ? 'Resolve' : 'Reopen'}</Button>
                </Stack>
              </Box>
            ))}
          </Stack>
        )}
        </Collapse>
      </CardContent>
    </Card>
  );
};

export default OperationalEventsPanel;
