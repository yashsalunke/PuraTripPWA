import React from 'react';
import { AppBar, Toolbar, Typography, IconButton, Menu, MenuItem, Box, Tooltip, Stack, Chip } from '@mui/material';
import { ArrowBack as ArrowBackIcon, Share as ShareIcon, MoreVert as MoreVertIcon, Edit as EditIcon, Logout as LeaveIcon, Delete as DeleteIcon, BarChart as AnalyticsIcon, Search as SearchIcon, Archive as ArchiveIcon, Unarchive as UnarchiveIcon, Wifi as WifiIcon, WifiOff as WifiOffIcon } from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import { auth } from '../firebase/config';
import NotificationCenter from './NotificationCenter';
import SiteSearchDialog from './SiteSearchDialog';
import { useFeatureFlags } from '../contexts/FeatureFlagContext';

interface TripHeaderProps {
  tripName: string;
  onShare: () => void;
  onEditTripName: () => void;
  menuAnchor: null | HTMLElement;
  onMenuOpen: (event: React.MouseEvent<HTMLElement>) => void;
  onMenuClose: () => void;
  tripCreatedBy: string;
  tripId?: string;
  onOpenAnalytics?: () => void;
  onToggleArchive?: () => void;
  isActive?: boolean;
}

const TripHeader: React.FC<TripHeaderProps> = ({
  tripName,
  onShare,
  onEditTripName,
  menuAnchor,
  onMenuOpen,
  onMenuClose,
  tripCreatedBy,
  tripId,
  onOpenAnalytics,
  onToggleArchive,
  isActive = true,
}) => {
  const navigate = useNavigate();
  const [searchOpen, setSearchOpen] = React.useState(false);
  const [online, setOnline] = React.useState(() => navigator.onLine);
  const { isEnabled } = useFeatureFlags();

  React.useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => { window.removeEventListener('online', update); window.removeEventListener('offline', update); };
  }, []);

  return (
    <>
      <AppBar
        position="sticky"
        elevation={0}
        sx={{
          bgcolor: 'background.paper',
          color: 'text.primary',
          borderBottom: 1,
          borderColor: 'divider',
          zIndex: 1100,
        }}
      >
        <Toolbar sx={{ px: { xs: 1, sm: 1.5, md: 4 }, pt: 'env(safe-area-inset-top, 0px)', minHeight: 'var(--app-header-offset)', gap: { xs: 0.5, md: 1.5 } }}>
          <Tooltip title="Back to trips">
            <IconButton edge="start" color="inherit" aria-label="Back to trips" onClick={() => navigate('/')} size="small" sx={{ width: 44, height: 44 }}>
              <ArrowBackIcon />
            </IconButton>
          </Tooltip>
          <Box sx={{ flexGrow: 1, minWidth: 0 }}>
            <Typography variant="h6" sx={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: { xs: '1.05rem', sm: '1.25rem' } }}>
              {tripName}
            </Typography>
            <Typography variant="caption" color="text.secondary" sx={{ display: { xs: 'none', sm: 'block' } }}>
              Trip workspace
            </Typography>
          </Box>

          <Stack direction="row" spacing={{ xs: 0, sm: 0.5 }} alignItems="center">
            <Chip size="small" icon={online ? <WifiIcon /> : <WifiOffIcon />} label={online ? 'Connected' : 'Offline'} color={online ? 'success' : 'warning'} variant="outlined" sx={{ display: { xs: 'none', sm: 'inline-flex' }, fontWeight: 700 }} />
            {isEnabled('search') && <Tooltip title="Search this trip">
              <IconButton color="inherit" aria-label="Search this trip" onClick={() => setSearchOpen(true)} size="small" sx={{ width: 44, height: 44 }}>
                <SearchIcon />
              </IconButton>
            </Tooltip>}
            {isEnabled('notifications') && <NotificationCenter tripIdFilter={tripId} />}
            <Tooltip title="Share trip">
              <IconButton color="inherit" aria-label="Share trip" onClick={onShare} size="small" sx={{ display: { xs: 'none', sm: 'inline-flex' }, width: 44, height: 44 }}>
                <ShareIcon />
              </IconButton>
            </Tooltip>
            {onOpenAnalytics && isEnabled('analytics') && (
              <Tooltip title="Display analytics">
                <IconButton color="inherit" aria-label="Display analytics" onClick={onOpenAnalytics} size="small" sx={{ display: { xs: 'none', sm: 'inline-flex' }, width: 44, height: 44 }}>
                  <AnalyticsIcon />
                </IconButton>
              </Tooltip>
            )}
            <Tooltip title="Trip actions">
              <IconButton color="inherit" aria-label="Trip actions" onClick={onMenuOpen} size="small" sx={{ width: 44, height: 44 }}>
                <MoreVertIcon />
              </IconButton>
            </Tooltip>
          </Stack>
        </Toolbar>
      </AppBar>

      {isEnabled('search') && <SiteSearchDialog open={searchOpen} onClose={() => setSearchOpen(false)} tripIdFilter={tripId} />}

      <Menu anchorEl={menuAnchor} open={Boolean(menuAnchor)} onClose={onMenuClose}>
        <MenuItem sx={{ display: { xs: 'flex', sm: 'none' } }} onClick={() => { onMenuClose(); onShare(); }}>
          <ShareIcon fontSize="small" sx={{ mr: 1 }} />
          Share Trip
        </MenuItem>
        {onOpenAnalytics && isEnabled('analytics') && (
          <MenuItem sx={{ display: { xs: 'flex', sm: 'none' } }} onClick={() => { onMenuClose(); onOpenAnalytics(); }}>
            <AnalyticsIcon fontSize="small" sx={{ mr: 1 }} />
            Display Analytics
          </MenuItem>
        )}
        {isActive && <MenuItem onClick={onEditTripName}>
          <EditIcon fontSize="small" sx={{ mr: 1 }} />
          Edit Trip Name
        </MenuItem>}
        <MenuItem onClick={onMenuClose}>
          <LeaveIcon fontSize="small" sx={{ mr: 1 }} />
          Leave Trip
        </MenuItem>
        {tripCreatedBy === auth.currentUser?.email && (
          onToggleArchive && <MenuItem onClick={() => { onMenuClose(); onToggleArchive(); }}>
            {isActive ? <ArchiveIcon fontSize="small" sx={{ mr: 1 }} /> : <UnarchiveIcon fontSize="small" sx={{ mr: 1 }} />}
            {isActive ? 'Archive Trip' : 'Reactivate Trip'}
          </MenuItem>
        )}
        {tripCreatedBy === auth.currentUser?.email && (
          <MenuItem onClick={onMenuClose} sx={{ color: 'error.main' }}>
            <DeleteIcon fontSize="small" sx={{ mr: 1 }} />
            Delete Trip
          </MenuItem>
        )}
      </Menu>
    </>
  );
};

export default TripHeader;
