import React from 'react';
import { AppBar, Toolbar, Typography, IconButton, Menu, MenuItem, Box, Tooltip, Stack } from '@mui/material';
import { ArrowBack as ArrowBackIcon, Share as ShareIcon, MoreVert as MoreVertIcon, Edit as EditIcon, Logout as LeaveIcon, Delete as DeleteIcon } from '@mui/icons-material';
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
        <Toolbar sx={{ px: { xs: 2, md: 4 }, minHeight: { xs: 64, md: 72 }, gap: 1.5 }}>
          <Tooltip title="Back to trips">
            <IconButton edge="start" color="inherit" onClick={() => navigate('/')}>
              <ArrowBackIcon />
            </IconButton>
          </Tooltip>
          <Box sx={{ flexGrow: 1, minWidth: 0 }}>
            <Typography variant="h6" sx={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {tripName}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              Trip workspace
            </Typography>
          </Box>

          <Stack direction="row" spacing={0.5} alignItems="center">
            <NotificationCenter tripIdFilter={tripId} />
            <Tooltip title="Share invite">
              <IconButton color="inherit" onClick={onShare}>
                <ShareIcon />
              </IconButton>
            </Tooltip>
            <Tooltip title="Trip actions">
              <IconButton color="inherit" onClick={onMenuOpen}>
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
