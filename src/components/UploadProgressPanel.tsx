/* eslint-disable react-hooks/set-state-in-effect */
import React, { useEffect, useState } from 'react';
import { UploadManager } from '../services/UploadManager';
import { Box, LinearProgress, Typography, IconButton, Paper, Collapse } from '@mui/material';
import PauseIcon from '@mui/icons-material/Pause';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import CancelIcon from '@mui/icons-material/Cancel';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import type { UploadState } from '../services/UploadManager';

const UploadItem: React.FC<{ u: UploadState }> = ({ u }) => {
  return (
    <Paper sx={{ px: 2, py: 1, mb: 1, display: 'flex', alignItems: 'center', gap: 2 }}>
      <Box sx={{ flex: 1 }}>
        <Typography variant="body2" sx={{ fontWeight: 600 }}>{u.fileName}</Typography>
        <Typography variant="caption" color="text.secondary">
          {u.status === 'uploading' ? `${u.progress}%` : u.status}
        </Typography>
        <Box sx={{ mt: 1 }}><LinearProgress variant="determinate" value={u.progress} /></Box>
      </Box>
      <Box sx={{ display: 'flex', gap: 1 }}>
        {u.status === 'uploading' && (
          <IconButton size="small" onClick={() => UploadManager.pauseUpload(u.id)} title="Pause">
            <PauseIcon />
          </IconButton>
        )}
        {u.status === 'paused' && (
          <IconButton size="small" onClick={() => UploadManager.resumeUpload(u.id)} title="Resume">
            <PlayArrowIcon />
          </IconButton>
        )}
        {u.status === 'failed' && (
          <IconButton size="small" onClick={() => UploadManager.retryUpload(u.id)} title="Retry">
            <PlayArrowIcon />
          </IconButton>
        )}
        <IconButton size="small" onClick={() => UploadManager.cancelUpload(u.id)} title="Cancel">
          <CancelIcon />
        </IconButton>
      </Box>
    </Paper>
  );
};

const UploadProgressPanel: React.FC = () => {
  const [uploads, setUploads] = useState<UploadState[]>([]);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    const arr = UploadManager.getAll();
    setUploads([...arr]);

    // subscribe to all upload ids
    const unsubscribes: (() => void)[] = [];
    arr.forEach(u => {
      const unsub = UploadManager.subscribe(u.id, (updated) => {
        setUploads(prev => {
          const found = prev.findIndex(p => p.id === updated.id);
          if (found >= 0) {
            const copy = [...prev]; copy[found] = updated; return copy;
          }
          return [...prev, updated];
        });
      });
      unsubscribes.push(unsub);
    });

    // global polling for new uploads (simple approach)
    const interval = setInterval(() => {
      const all = UploadManager.getAll();
      setUploads(prev => {
        // include any new uploads
        const ids = new Set(prev.map(p => p.id));
        const added = all.filter(a => !ids.has(a.id));
        return [...prev.filter(p => all.find(a => a.id === p.id)), ...added];
      });
    }, 1000);

    return () => {
      unsubscribes.forEach(u => u());
      clearInterval(interval);
    };
  }, []);

  const visibleUploads = uploads.filter((upload) => upload.status !== 'completed' && upload.status !== 'canceled');
  if (visibleUploads.length === 0) return null;

  const pauseAll = () => visibleUploads.forEach((upload) => UploadManager.pauseUpload(upload.id));
  const resumeAll = () => visibleUploads.forEach((upload) => UploadManager.resumeUpload(upload.id));
  const cancelAll = () => visibleUploads.forEach((upload) => UploadManager.cancelUpload(upload.id));
  const summaries = UploadManager.getBatchSummaries().filter((batch) => batch.uploads.some((upload) => visibleUploads.some((item) => item.id === upload.id)));
  const displayedUploads = expanded ? visibleUploads.slice(0, 12) : [];

  return (
    <Box sx={{ position: 'fixed', right: 16, bottom: 'var(--app-fixed-bottom-raised)', width: { xs: 'calc(100vw - 32px)', sm: 360 }, zIndex: 1400, contain: 'layout paint' }}>
      <Paper sx={{ px: 1, py: 0.5, display: 'flex', alignItems: 'center', gap: 0.5 }}>
        <Typography variant="caption" sx={{ flex: 1, fontWeight: 700, pl: 1 }}>
          {visibleUploads.length} upload{visibleUploads.length === 1 ? '' : 's'} in progress
        </Typography>
        <IconButton size="small" onClick={() => setExpanded((current) => !current)} title={expanded ? 'Hide upload details' : 'Show upload details'}>
          {expanded ? <ExpandMoreIcon /> : <ExpandLessIcon />}
        </IconButton>
        <IconButton size="small" onClick={pauseAll} title="Pause all uploads"><PauseIcon /></IconButton>
        <IconButton size="small" onClick={resumeAll} title="Resume all uploads"><PlayArrowIcon /></IconButton>
        <IconButton size="small" onClick={cancelAll} title="Cancel all uploads"><CancelIcon /></IconButton>
      </Paper>
      <Collapse in={expanded} timeout={150} unmountOnExit>
        <Box sx={{ mt: 1, maxHeight: 'min(55vh, 520px)', overflowY: 'auto' }}>
          {summaries.map((batch) => (
            <Typography key={batch.batchId} variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>
              Batch: {batch.completed}/{batch.total} uploaded{batch.failed ? `, ${batch.failed} failed` : ''}
            </Typography>
          ))}
          {displayedUploads.map(u => <UploadItem key={u.id} u={u} />)}
          {visibleUploads.length > displayedUploads.length && (
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', textAlign: 'center', py: 1 }}>
              {visibleUploads.length - displayedUploads.length} more uploads hidden
            </Typography>
          )}
        </Box>
      </Collapse>
    </Box>
  );
};

export default UploadProgressPanel;
/* eslint-disable react-hooks/set-state-in-effect */
