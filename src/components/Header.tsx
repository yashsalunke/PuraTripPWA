// src/components/Header.tsx
import React from 'react';
import { AppBar, Toolbar, Typography, Button, Box, Avatar, Stack, Tooltip, IconButton } from '@mui/material';
import { Add as AddIcon, HelpOutline as HelpIcon, Logout as LogoutIcon, Home as HomeIcon } from '@mui/icons-material';
import { signOut } from 'firebase/auth';
import { auth } from '../firebase/config';
import { useNavigate } from 'react-router-dom';
import NotificationCenter from './NotificationCenter';

interface HeaderProps {
  tripIdFilter?: string;
}

const Header: React.FC<HeaderProps> = ({ tripIdFilter }) => {
  const navigate = useNavigate();

  const handleSignOut = async () => {
    try {
      await signOut(auth);
      navigate('/login');
    } catch (error) {
      console.error('Error signing out:', error);
    }
  };

  const handleHomeNavigation = () => {
    navigate('/');
  };

  return (
    <AppBar
      position="sticky"
      elevation={0}
      sx={{
        bgcolor: 'background.paper',
        color: 'text.primary',
        borderBottom: 1,
        borderColor: 'divider',
      }}
    >
      <Toolbar sx={{ minHeight: { xs: 64, md: 72 }, px: { xs: 2, md: 4 }, gap: 2 }}>
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            flexGrow: 1,
            minWidth: 0,
            cursor: 'pointer',
          }}
          onClick={handleHomeNavigation}
        >
          <Avatar src="/ic_launcher.webp" sx={{ width: 40, height: 40, mr: 1.5 }} />
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="h6" sx={{ lineHeight: 1.1 }}>
              PuraTrip
            </Typography>
            <Typography variant="caption" color="text.secondary" sx={{ display: { xs: 'none', sm: 'block' } }}>
              Trips, expenses, chat, and media
            </Typography>
          </Box>
        </Box>

        <Stack direction="row" spacing={1} alignItems="center">
          <NotificationCenter tripIdFilter={tripIdFilter} />

          <Stack direction="row" spacing={1} sx={{ display: { xs: 'none', md: 'flex' } }}>
            <Button startIcon={<AddIcon />} variant="contained" onClick={() => navigate('/create-trip')}>
              New Trip
            </Button>
            <Button startIcon={<HelpIcon />} variant="outlined" onClick={() => navigate('/support')}>
              Support
            </Button>
            <Button startIcon={<LogoutIcon />} color="inherit" onClick={handleSignOut}>
              Sign Out
            </Button>
          </Stack>

          <Stack direction="row" spacing={0.5} sx={{ display: { xs: 'flex', md: 'none' } }}>
            <Tooltip title="Home">
              <IconButton color="inherit" onClick={handleHomeNavigation}>
                <HomeIcon />
              </IconButton>
            </Tooltip>
            <Tooltip title="New Trip">
              <IconButton color="primary" onClick={() => navigate('/create-trip')}>
                <AddIcon />
              </IconButton>
            </Tooltip>
            <Tooltip title="Support">
              <IconButton color="inherit" onClick={() => navigate('/support')}>
                <HelpIcon />
              </IconButton>
            </Tooltip>
            <Tooltip title="Sign Out">
              <IconButton color="inherit" onClick={handleSignOut}>
                <LogoutIcon />
              </IconButton>
            </Tooltip>
          </Stack>
        </Stack>
      </Toolbar>
    </AppBar>
  );
};

export default Header;
