import React from 'react';
import { AppBar, Toolbar, Typography, IconButton, Menu, MenuItem, Box, Tooltip, Stack } from '@mui/material';
import { ArrowBack as ArrowBackIcon, Share as ShareIcon, MoreVert as MoreVertIcon, Edit as EditIcon, Logout as LeaveIcon, Delete as DeleteIcon, BarChart as AnalyticsIcon } from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import { auth } from '../firebase/config';
import NotificationCenter from './NotificationCenter';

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
}) => {
  const navigate = useNavigate();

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
        <Toolbar sx={{ px: { xs: 1.5, md: 4 }, minHeight: { xs: 60, md: 72 }, gap: { xs: 1, md: 1.5 } }}>
          <Tooltip title="Back to trips">
            <IconButton edge="start" color="inherit" onClick={() => navigate('/')} size="small" sx={{ width: { xs: 40, md: 44 }, height: { xs: 40, md: 44 } }}>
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

          <Stack direction="row" spacing={0.5} alignItems="center">
            <NotificationCenter tripIdFilter={tripId} />
            <Tooltip title="Share trip">
              <IconButton color="inherit" aria-label="Share trip" onClick={onShare} size="small" sx={{ width: { xs: 38, md: 40 }, height: { xs: 38, md: 40 } }}>
                <ShareIcon />
              </IconButton>
            </Tooltip>
            {onOpenAnalytics && (
              <Tooltip title="Display analytics">
                <IconButton color="inherit" onClick={onOpenAnalytics} size="small" sx={{ width: { xs: 38, md: 40 }, height: { xs: 38, md: 40 } }}>
                  <AnalyticsIcon />
                </IconButton>
              </Tooltip>
            )}
            <Tooltip title="Trip actions">
              <IconButton color="inherit" onClick={onMenuOpen} size="small" sx={{ width: { xs: 38, md: 40 }, height: { xs: 38, md: 40 } }}>
                <MoreVertIcon />
              </IconButton>
            </Tooltip>
          </Stack>
        </Toolbar>
      </AppBar>

      <Menu anchorEl={menuAnchor} open={Boolean(menuAnchor)} onClose={onMenuClose}>
        <MenuItem onClick={onEditTripName}>
          <EditIcon fontSize="small" sx={{ mr: 1 }} />
          Edit Trip Name
        </MenuItem>
        <MenuItem onClick={onMenuClose}>
          <LeaveIcon fontSize="small" sx={{ mr: 1 }} />
          Leave Trip
        </MenuItem>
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
