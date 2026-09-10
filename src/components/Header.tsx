// src/components/Header.tsx
import React from 'react';
import { AppBar, Toolbar, Typography, Box, Avatar, Stack, Tooltip, IconButton } from '@mui/material';
import { Home as HomeIcon, AccountCircle as AccountIcon, AdminPanelSettings as AdminIcon, Search as SearchIcon } from '@mui/icons-material';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth } from '../firebase/config';
import { useNavigate } from 'react-router-dom';
import NotificationCenter from './NotificationCenter';
import { isAdminEmail } from '../utils/admin';
import SiteSearchDialog from './SiteSearchDialog';

interface HeaderProps {
  tripIdFilter?: string;
}

const Header: React.FC<HeaderProps> = ({ tripIdFilter }) => {
  const navigate = useNavigate();
  const [showAdmin, setShowAdmin] = React.useState(false);
  const [currentUser, setCurrentUser] = React.useState<User | null>(auth.currentUser);
  const [searchOpen, setSearchOpen] = React.useState(false);

  const handleHomeNavigation = () => {
    navigate('/');
  };

  React.useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setCurrentUser(user);
      if (!user) {
        setShowAdmin(false);
        return;
      }

      try {
        setShowAdmin(await isAdminEmail(user.email));
      } catch {
        setShowAdmin(false);
      }
    });

    return unsubscribe;
  }, []);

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
          {currentUser && (
            <Tooltip title="Search all my trips">
              <IconButton aria-label="Search all my trips" color="inherit" onClick={() => setSearchOpen(true)} size="small" sx={{ width: { xs: 38, md: 40 }, height: { xs: 38, md: 40 } }}>
                <SearchIcon />
              </IconButton>
            </Tooltip>
          )}
          <NotificationCenter tripIdFilter={tripIdFilter} />
          {showAdmin && (
            <Tooltip title="Admin">
              <IconButton color="inherit" onClick={() => navigate('/admin')} size="small" sx={{ width: { xs: 38, md: 40 }, height: { xs: 38, md: 40 } }}>
                <AdminIcon />
              </IconButton>
            </Tooltip>
          )}
          <Tooltip title="Profile">
            <IconButton color="inherit" onClick={() => navigate('/profile')} size="small" sx={{ width: { xs: 38, md: 40 }, height: { xs: 38, md: 40 } }}>
              <Avatar src={currentUser?.photoURL || undefined} sx={{ width: 30, height: 30, bgcolor: 'secondary.main' }}>
                {currentUser?.displayName?.[0]?.toUpperCase() || currentUser?.email?.[0]?.toUpperCase() || <AccountIcon fontSize="small" />}
              </Avatar>
            </IconButton>
          </Tooltip>

          <Stack direction="row" spacing={0.25} sx={{ display: { xs: 'flex', md: 'none' } }}>
            <Tooltip title="Home">
              <IconButton color="inherit" onClick={handleHomeNavigation} size="small" sx={{ width: 38, height: 38 }}>
                <HomeIcon />
              </IconButton>
            </Tooltip>
          </Stack>
        </Stack>
      </Toolbar>
      <SiteSearchDialog open={searchOpen} onClose={() => setSearchOpen(false)} />
    </AppBar>
  );
};

export default Header;
