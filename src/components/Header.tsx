// src/components/Header.tsx
import React from 'react';
import { AppBar, Toolbar, Typography, Button, Box, Avatar, Stack, Tooltip, IconButton } from '@mui/material';
import { Add as AddIcon, HelpOutline as HelpIcon, Logout as LogoutIcon, Home as HomeIcon, AccountCircle as AccountIcon } from '@mui/icons-material';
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

  const currentUser = auth.currentUser;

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
      <Toolbar sx={{ minHeight: { xs: 60, md: 72 }, px: { xs: 1.5, md: 4 }, gap: { xs: 1, md: 2 } }}>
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
          <Avatar src="/ic_launcher.webp" sx={{ width: { xs: 36, md: 40 }, height: { xs: 36, md: 40 }, mr: { xs: 1, md: 1.5 } }} />
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="h6" sx={{ lineHeight: 1.1, fontSize: { xs: '1.05rem', sm: '1.25rem' } }}>
              PuraTrip
            </Typography>
            <Typography variant="caption" color="text.secondary" sx={{ display: { xs: 'none', sm: 'block' } }}>
              Trips, expenses, chat, and media
            </Typography>
          </Box>
        </Box>

        <Stack direction="row" spacing={1} alignItems="center">
          <NotificationCenter tripIdFilter={tripIdFilter} />
          <Tooltip title="Profile">
            <IconButton color="inherit" onClick={() => navigate('/profile')} size="small" sx={{ width: { xs: 38, md: 40 }, height: { xs: 38, md: 40 } }}>
              <Avatar src={currentUser?.photoURL || undefined} sx={{ width: 30, height: 30, bgcolor: 'secondary.main' }}>
                {currentUser?.displayName?.[0]?.toUpperCase() || currentUser?.email?.[0]?.toUpperCase() || <AccountIcon fontSize="small" />}
              </Avatar>
            </IconButton>
          </Tooltip>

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

          <Stack direction="row" spacing={0.25} sx={{ display: { xs: 'flex', md: 'none' } }}>
            <Tooltip title="Home">
              <IconButton color="inherit" onClick={handleHomeNavigation} size="small" sx={{ width: 38, height: 38 }}>
                <HomeIcon />
              </IconButton>
            </Tooltip>
            <Tooltip title="New Trip">
              <IconButton color="primary" onClick={() => navigate('/create-trip')} size="small" sx={{ width: 38, height: 38 }}>
                <AddIcon />
              </IconButton>
            </Tooltip>
            <Tooltip title="Support">
              <IconButton color="inherit" onClick={() => navigate('/support')} size="small" sx={{ width: 38, height: 38 }}>
                <HelpIcon />
              </IconButton>
            </Tooltip>
            <Tooltip title="Sign Out">
              <IconButton color="inherit" onClick={handleSignOut} size="small" sx={{ width: 38, height: 38 }}>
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
