import React, { useState, useEffect } from 'react';
import { Box, Button, Card, CardContent, Typography, IconButton } from '@mui/material';
import { GetApp as GetAppIcon, Close as CloseIcon } from '@mui/icons-material';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface ExtendedNavigator extends Navigator {
  getInstalledRelatedApps?: () => Promise<unknown[]>;
}

interface ExtendedWindow extends Window {
  MSStream?: unknown;
}

const InstallPrompt: React.FC = () => {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showPrompt, setShowPrompt] = useState(false);
  
  // Check if running on iOS
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !(window as ExtendedWindow).MSStream;

  useEffect(() => {

    // Handle beforeinstallprompt event (Android and some desktop browsers)
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      setShowPrompt(true);
    };

    // Handle app installed event
    const handleAppInstalled = () => {
      setDeferredPrompt(null);
      setShowPrompt(false);
      console.log('App installed successfully');
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    // Check if app is already installed (different approach for Android)
    if (window.navigator && 'getInstalledRelatedApps' in window.navigator) {
      const nav = window.navigator as ExtendedNavigator;
      nav.getInstalledRelatedApps?.().then((apps: unknown[]) => {
        if (Array.isArray(apps) && apps.length > 0) {
          setShowPrompt(false);
        }
      });
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;

    try {
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      
      if (outcome === 'accepted') {
        console.log('User accepted the install prompt');
      }
      
      setDeferredPrompt(null);
      setShowPrompt(false);
    } catch (error) {
      console.error('Install prompt error:', error);
    }
  };

  const handleDismiss = () => {
    setShowPrompt(false);
  };

  // Show iOS installation instructions
  if (isIOS) {
    return (
      <Box
        sx={{
          position: 'fixed',
          bottom: 20,
          right: 20,
          zIndex: 1000,
          maxWidth: 350,
        }}
      >
        <Card sx={{ boxShadow: 3 }}>
          <CardContent>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <Box sx={{ pr: 2 }}>
                <Typography variant="subtitle2" sx={{ fontWeight: 'bold', mb: 1 }}>
                  Install PuraTrip
                </Typography>
                <Typography variant="caption" sx={{ display: 'block', mb: 1 }}>
                  Tap the Share button, then "Add to Home Screen" to install as an app.
                </Typography>
              </Box>
              <IconButton size="small" onClick={handleDismiss} sx={{ mt: -1 }}>
                <CloseIcon fontSize="small" />
              </IconButton>
            </Box>
          </CardContent>
        </Card>
      </Box>
    );
  }

  // Show Android/Desktop installation prompt
  if (showPrompt && deferredPrompt) {
    return (
      <Box
        sx={{
          position: 'fixed',
          bottom: 20,
          right: 20,
          zIndex: 1000,
          maxWidth: 350,
        }}
      >
        <Card sx={{ boxShadow: 3 }}>
          <CardContent>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 2 }}>
              <Box>
                <Typography variant="subtitle2" sx={{ fontWeight: 'bold' }}>
                  Install PuraTrip
                </Typography>
                <Typography variant="caption" sx={{ display: 'block', color: 'text.secondary' }}>
                  Get the app experience on your device
                </Typography>
              </Box>
              <IconButton size="small" onClick={handleDismiss} sx={{ mt: -1 }}>
                <CloseIcon fontSize="small" />
              </IconButton>
            </Box>
            <Button
              variant="contained"
              color="primary"
              size="small"
              fullWidth
              startIcon={<GetAppIcon />}
              onClick={handleInstallClick}
            >
              Install
            </Button>
          </CardContent>
        </Card>
      </Box>
    );
  }

  return null;
};

export default InstallPrompt;
