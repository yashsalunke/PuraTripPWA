// src/components/Header.tsx
import React from 'react';
import { AppBar, Toolbar, Typography, Box, Avatar, Stack, Tooltip, IconButton, Menu, MenuItem, Divider, ListItemIcon, Button } from '@mui/material';
import { Home as HomeIcon, AccountCircle as AccountIcon, AdminPanelSettings as AdminIcon, Search as SearchIcon, Person as PersonIcon, NotificationsActive as NotificationsIcon, AccountBalance as AccountBalanceIcon, Security as SecurityIcon, Logout as LogoutIcon, HelpOutline as HelpIcon } from '@mui/icons-material';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { auth } from '../firebase/config';
import { useNavigate } from 'react-router-dom';
import NotificationCenter from './NotificationCenter';
import { isAdminEmail } from '../utils/admin';
import SiteSearchDialog from './SiteSearchDialog';
import { clearClientPrivacyData } from '../utils/clientPrivacy';
import { isAdminPreviewMode } from '../utils/adminPreview';
import { useFeatureFlags } from '../contexts/FeatureFlagContext';

interface HeaderProps {
  tripIdFilter?: string;
}

const Header: React.FC<HeaderProps> = ({ tripIdFilter }) => {
  const navigate = useNavigate();
  const [showAdmin, setShowAdmin] = React.useState(false);
  const [currentUser, setCurrentUser] = React.useState<User | null>(auth.currentUser);
  const [searchOpen, setSearchOpen] = React.useState(false);
  const [profileMenuAnchor, setProfileMenuAnchor] = React.useState<null | HTMLElement>(null);

  const handleHomeNavigation = () => {
    navigate('/');
  };
  const previewMode = isAdminPreviewMode();
  const { isEnabled } = useFeatureFlags();

  const openProfileMenu = (event: React.MouseEvent<HTMLElement>) => setProfileMenuAnchor(event.currentTarget);
  const closeProfileMenu = () => setProfileMenuAnchor(null);
  const openProfileSection = (section?: string) => {
    closeProfileMenu();
    navigate(section ? `/profile?section=${section}` : '/profile');
  };
  const handleSignOut = async () => {
    closeProfileMenu();
    await signOut(auth);
    await clearClientPrivacyData();
    navigate('/login', { replace: true });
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
          {previewMode && <Typography variant="caption" color="warning.main" sx={{ fontWeight: 600, display: { xs: 'none', sm: 'block' } }}>Read-only preview</Typography>}
          {currentUser && isEnabled('search') && (
            <Tooltip title="Search all my trips">
              <IconButton aria-label="Search all my trips" color="inherit" onClick={() => setSearchOpen(true)} size="small" sx={{ width: { xs: 38, md: 40 }, height: { xs: 38, md: 40 } }}>
                <SearchIcon />
              </IconButton>
            </Tooltip>
          )}
          {currentUser && isEnabled('notifications') && <NotificationCenter tripIdFilter={tripIdFilter} />}
          {showAdmin && currentUser && (
            <Tooltip title="Admin">
              <IconButton color="inherit" onClick={() => navigate('/admin')} size="small" sx={{ width: { xs: 38, md: 40 }, height: { xs: 38, md: 40 } }}>
                <AdminIcon />
              </IconButton>
            </Tooltip>
          )}
          {currentUser ? <Tooltip title="Account menu">
            <IconButton color="inherit" onClick={openProfileMenu} onMouseEnter={openProfileMenu} aria-label="Open account menu" aria-controls={profileMenuAnchor ? 'profile-menu' : undefined} aria-haspopup="true" size="small" sx={{ width: { xs: 38, md: 40 }, height: { xs: 38, md: 40 } }}>
              <Avatar src={currentUser?.photoURL || undefined} sx={{ width: 30, height: 30, bgcolor: 'secondary.main' }}>
                {currentUser?.displayName?.[0]?.toUpperCase() || currentUser?.email?.[0]?.toUpperCase() || <AccountIcon fontSize="small" />}
              </Avatar>
            </IconButton>
          </Tooltip> : <Button variant="contained" size="small" onClick={() => navigate('/login')}>Sign in</Button>}
          {currentUser && <Menu id="profile-menu" anchorEl={profileMenuAnchor} open={Boolean(profileMenuAnchor)} onClose={closeProfileMenu} MenuListProps={{ onMouseLeave: closeProfileMenu }}>
            <MenuItem onClick={() => openProfileSection('account')}><ListItemIcon><PersonIcon fontSize="small" /></ListItemIcon>Account</MenuItem>
            <MenuItem onClick={() => openProfileSection('notifications')}><ListItemIcon><NotificationsIcon fontSize="small" /></ListItemIcon>Notifications</MenuItem>
            <MenuItem onClick={() => openProfileSection('settlement-payment-details')}><ListItemIcon><AccountBalanceIcon fontSize="small" /></ListItemIcon>Settlement payment details</MenuItem>
            <MenuItem onClick={() => openProfileSection('account-and-privacy')}><ListItemIcon><SecurityIcon fontSize="small" /></ListItemIcon>Account and privacy</MenuItem>
            <MenuItem onClick={() => { closeProfileMenu(); navigate('/support'); }}><ListItemIcon><HelpIcon fontSize="small" /></ListItemIcon>Help Center</MenuItem>
            <Divider />
            <MenuItem onClick={() => void handleSignOut()}><ListItemIcon><LogoutIcon fontSize="small" /></ListItemIcon>Sign out</MenuItem>
          </Menu>}

          <Stack direction="row" spacing={0.25} sx={{ display: { xs: 'flex', md: 'none' } }}>
            <Tooltip title="Home">
              <IconButton color="inherit" onClick={handleHomeNavigation} size="small" sx={{ width: 38, height: 38 }}>
                <HomeIcon />
              </IconButton>
            </Tooltip>
          </Stack>
        </Stack>
      </Toolbar>
      {previewMode && <Box sx={{ px: 2, py: 0.75, bgcolor: 'warning.light', color: 'warning.contrastText', display: 'flex', justifyContent: 'center', gap: 1, alignItems: 'center' }}><Typography variant="body2" fontWeight={700}>Viewing as another user. Changes are disabled.</Typography><Button size="small" color="inherit" variant="outlined" onClick={() => navigate('/')}>Exit preview</Button></Box>}
      {isEnabled('search') && <SiteSearchDialog open={searchOpen} onClose={() => setSearchOpen(false)} />}
    </AppBar>
  );
};

export default Header;
