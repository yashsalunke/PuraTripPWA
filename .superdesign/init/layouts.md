# Shared layouts

## Application shell

- Path: `src/App.tsx`
- Wraps routes in MUI ThemeProvider, privacy/data/feature providers, suspense,
  footer, PWA overlays, authenticated ads, and error handling.
- Home itself owns its public header; authenticated Home renders `Header`.

## Header

- Path: `src/components/Header.tsx`
- Sticky bordered app bar with logo, search, notifications, admin access, and
  the account menu. It is 60px on mobile and 72px on desktop.

```tsx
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

interface HeaderProps { tripIdFilter?: string; }

const Header: React.FC<HeaderProps> = ({ tripIdFilter }) => {
  const navigate = useNavigate();
  const [showAdmin, setShowAdmin] = React.useState(false);
  const [currentUser, setCurrentUser] = React.useState<User | null>(auth.currentUser);
  const [searchOpen, setSearchOpen] = React.useState(false);
  const [profileMenuAnchor, setProfileMenuAnchor] = React.useState<null | HTMLElement>(null);
  const previewMode = isAdminPreviewMode();
  const { isEnabled } = useFeatureFlags();
  const closeProfileMenu = () => setProfileMenuAnchor(null);
  const openProfileSection = (section?: string) => { closeProfileMenu(); navigate(section ? `/profile?section=${section}` : '/profile'); };
  React.useEffect(() => onAuthStateChanged(auth, async (user) => { setCurrentUser(user); setShowAdmin(user ? await isAdminEmail(user.email).catch(() => false) : false); }), []);
  return (
    <AppBar position="sticky" elevation={0} sx={{ bgcolor: 'background.paper', color: 'text.primary', borderBottom: 1, borderColor: 'divider' }}>
      <Toolbar sx={{ minHeight: { xs: 60, md: 72 }, px: { xs: 1.5, md: 4 }, gap: { xs: 1, md: 2 } }}>
        <Box sx={{ display: 'flex', alignItems: 'center', flexGrow: 1, minWidth: 0, cursor: 'pointer' }} onClick={() => navigate('/')}>
          <Avatar src="/ic_launcher.webp" sx={{ width: { xs: 36, md: 40 }, height: { xs: 36, md: 40 }, mr: { xs: 1, md: 1.5 } }} />
          <Box sx={{ minWidth: 0 }}><Typography variant="h6" sx={{ lineHeight: 1.1, fontSize: { xs: '1.05rem', sm: '1.25rem' } }}>PuraTrip</Typography><Typography variant="caption" color="text.secondary" sx={{ display: { xs: 'none', sm: 'block' } }}>Trips, expenses, chat, and media</Typography></Box>
        </Box>
        <Stack direction="row" spacing={1} alignItems="center">
          {previewMode && <Typography variant="caption" color="warning.main" sx={{ fontWeight: 600, display: { xs: 'none', sm: 'block' } }}>Read-only preview</Typography>}
          {currentUser && isEnabled('search') && <Tooltip title="Search all my trips"><IconButton aria-label="Search all my trips" onClick={() => setSearchOpen(true)}><SearchIcon /></IconButton></Tooltip>}
          {currentUser && isEnabled('notifications') && <NotificationCenter tripIdFilter={tripIdFilter} />}
          {showAdmin && <Tooltip title="Admin"><IconButton onClick={() => navigate('/admin')}><AdminIcon /></IconButton></Tooltip>}
          {currentUser ? <Tooltip title="Account menu"><IconButton onClick={(event) => setProfileMenuAnchor(event.currentTarget)}><Avatar src={currentUser.photoURL || undefined} sx={{ width: 30, height: 30 }}>{currentUser.displayName?.[0] || <AccountIcon />}</Avatar></IconButton></Tooltip> : <Button variant="contained" onClick={() => navigate('/login')}>Sign in</Button>}
          <Menu anchorEl={profileMenuAnchor} open={Boolean(profileMenuAnchor)} onClose={closeProfileMenu}>
            <MenuItem onClick={() => openProfileSection('account')}><ListItemIcon><PersonIcon /></ListItemIcon>Account</MenuItem>
            <MenuItem onClick={() => openProfileSection('notifications')}><ListItemIcon><NotificationsIcon /></ListItemIcon>Notifications</MenuItem>
            <MenuItem onClick={() => openProfileSection('settlement-payment-details')}><ListItemIcon><AccountBalanceIcon /></ListItemIcon>Settlement payment details</MenuItem>
            <MenuItem onClick={() => openProfileSection('account-and-privacy')}><ListItemIcon><SecurityIcon /></ListItemIcon>Account and privacy</MenuItem>
            <MenuItem onClick={() => navigate('/support')}><ListItemIcon><HelpIcon /></ListItemIcon>Help Center</MenuItem><Divider />
            <MenuItem onClick={async () => { await signOut(auth); await clearClientPrivacyData(); navigate('/login', { replace: true }); }}><ListItemIcon><LogoutIcon /></ListItemIcon>Sign out</MenuItem>
          </Menu>
          <Tooltip title="Home"><IconButton onClick={() => navigate('/')} sx={{ display: { md: 'none' } }}><HomeIcon /></IconButton></Tooltip>
        </Stack>
      </Toolbar>
      {isEnabled('search') && <SiteSearchDialog open={searchOpen} onClose={() => setSearchOpen(false)} />}
    </AppBar>
  );
};
export default Header;
```

## Footer

- Path: `src/components/Footer.tsx`

```tsx
import { Box, Button, Stack, Typography } from '@mui/material';
import { useNavigate } from 'react-router-dom';
import { APP_VERSION } from '../config/appVersion';
export default function Footer() {
  const navigate = useNavigate();
  return <Box component="footer" sx={{ bgcolor: 'background.paper', borderTop: 1, borderColor: 'divider', px: { xs: 1.5, sm: 3 }, py: { xs: 1, sm: 1.25 } }}>
    <Stack direction="row" spacing={1} justifyContent="center" alignItems="center" sx={{ flexWrap: 'wrap' }}>
      <Typography variant="body2" color="text.secondary">© 2026 YS DIGI</Typography>
      <Button size="small" onClick={() => navigate('/support')}>Support</Button><Button size="small" onClick={() => navigate('/privacy-policy')}>Privacy Policy</Button><Button size="small" onClick={() => navigate('/privacy-choices')}>Privacy choices</Button><Button size="small" onClick={() => navigate('/terms-of-service')}>Terms of Service</Button>
    </Stack><Typography variant="caption" color="text.secondary" sx={{ display: 'block', textAlign: 'center' }}>Version {APP_VERSION}</Typography>
  </Box>;
}
```
