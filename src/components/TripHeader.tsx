import React from 'react';
import { AppBar, Toolbar, Typography, IconButton, Menu, MenuItem, Box } from '@mui/material';
import { ArrowBack as ArrowBackIcon, Share as ShareIcon, MoreVert as MoreVertIcon } from '@mui/icons-material';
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
        position="fixed"
        elevation={4}
        sx={{
          background: 'linear-gradient(45deg, #E3F2FD 30%, #BBDEFB 90%)',
          color: '#1565C0',
          width: '100%',
          left: 0,
          right: 0,
          zIndex: 1100
        }}
      >
        <Toolbar sx={{ px: { xs: 2, md: 4 } }}>
          <IconButton edge="start" color="inherit" onClick={() => navigate('/')}>
            <ArrowBackIcon />
          </IconButton>
          <Typography variant="h6" sx={{ flexGrow: 1, fontWeight: 'bold' }}>
            {tripName}
          </Typography>

          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <NotificationCenter tripIdFilter={tripId} />
            <IconButton color="inherit" onClick={onShare}>
              <ShareIcon />
            </IconButton>
            <IconButton color="inherit" onClick={onMenuOpen}>
              <MoreVertIcon />
            </IconButton>
          </Box>
        </Toolbar>
      </AppBar>

      <Menu anchorEl={menuAnchor} open={Boolean(menuAnchor)} onClose={onMenuClose}>
        <MenuItem onClick={onEditTripName}>Edit Trip Name</MenuItem>
        <MenuItem onClick={onMenuClose}>Leave Trip</MenuItem>
        {tripCreatedBy === auth.currentUser?.email && (
          <MenuItem onClick={onMenuClose}>Delete Trip</MenuItem>
        )}
      </Menu>
    </>
  );
};

export default TripHeader;