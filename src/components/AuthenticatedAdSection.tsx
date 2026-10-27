import { useEffect, useState } from 'react';
import { Box } from '@mui/material';
import { onAuthStateChanged } from 'firebase/auth';
import { useLocation } from 'react-router-dom';
import { auth } from '../firebase/config';
import { AD_SLOTS } from '../config/ads';
import AdSenseAd from './AdSenseAd';
import { usePrivacy } from '../contexts/PrivacyContext';

const AuthenticatedAdSection = () => {
  const { allowed, preferences } = usePrivacy();
  const location = useLocation();
  const [isSignedIn, setIsSignedIn] = useState(false);

  useEffect(() => onAuthStateChanged(auth, (user) => setIsSignedIn(Boolean(user))), []);

  const isHome = location.pathname === '/';
  const isAnalytics = /^\/trip\/[^/]+\/analytics$/.test(location.pathname);
  const adSlot = isHome ? AD_SLOTS.authenticatedHome : isAnalytics ? AD_SLOTS.authenticatedAnalytics : '';

  if (!allowed || !preferences.advertising || import.meta.env.VITE_ADSENSE_CONSENT_READY !== 'true' || !isSignedIn || !adSlot) return null;

  return (
    <Box
      component="aside"
      aria-label="Advertisement"
      sx={{
        position: 'fixed',
        zIndex: (theme) => theme.zIndex.appBar - 1,
        right: { xs: 0, md: 16 },
        bottom: { xs: 0, md: 16 },
        left: { xs: 0, md: 'auto' },
        width: { xs: '100%', md: 320 },
        minHeight: { xs: 64, md: 100 },
        px: { xs: 1, md: 0 },
        py: 0.5,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        bgcolor: 'background.paper',
        border: '1px solid',
        borderColor: 'divider',
        boxShadow: 3,
        '& ins': { maxWidth: '100%' },
      }}
    >
      <AdSenseAd adSlot={adSlot} />
    </Box>
  );
};

export default AuthenticatedAdSection;
