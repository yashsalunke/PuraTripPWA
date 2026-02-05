import React, { useEffect, useState } from 'react';
import { UploadManager } from '../services/UploadManager';
import { Box, LinearProgress, Typography, IconButton, Paper } from '@mui/material';
import PauseIcon from '@mui/icons-material/Pause';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import CancelIcon from '@mui/icons-material/Cancel';

const UploadItem: React.FC<{ u: any }> = ({ u }) => {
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
        <IconButton size="small" onClick={() => UploadManager.cancelUpload(u.id)} title="Cancel">
          <CancelIcon />
        </IconButton>
      </Box>
    </Paper>
  );
};

const UploadProgressPanel: React.FC = () => {
  // If uploads are active we hide this panel to keep only the aggregate toast visible
  if (UploadManager.hasActiveUploads()) return null;

  const [uploads, setUploads] = useState<any[]>([]);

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

  if (uploads.length === 0) return null;

  return (
    <Box sx={{ position: 'fixed', right: 16, bottom: 80, width: 360, zIndex: 1400 }}>
      {uploads.map(u => (
        <UploadItem key={u.id} u={u} />
      ))}
    </Box>
  );
};

export default UploadProgressPanel;
