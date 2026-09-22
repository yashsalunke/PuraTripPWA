import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Box, Button, IconButton, Stack } from '@mui/material';
import AddToHomeScreenIcon from '@mui/icons-material/AddToHomeScreen';
import LaunchIcon from '@mui/icons-material/Launch';
import CloseIcon from '@mui/icons-material/Close';

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
};

const DISMISSED_KEY = 'puratrip-pwa-prompt-dismissed';
const INSTALLED_KEY = 'puratrip-pwa-installed';
const ANDROID_TWA_PACKAGE = 'app.web.puratrip.twa';

const isStandaloneDisplay = () => {
  const navigatorWithStandalone = navigator as Navigator & { standalone?: boolean };
  return window.matchMedia('(display-mode: standalone)').matches || navigatorWithStandalone.standalone === true;
};

const isAndroid = () => /Android/i.test(navigator.userAgent);

const buildAndroidIntentUrl = () => {
  const fallbackUrl = encodeURIComponent(window.location.href);
  return `intent://${window.location.host}${window.location.pathname}${window.location.search}${window.location.hash}#Intent;scheme=https;package=${ANDROID_TWA_PACKAGE};S.browser_fallback_url=${fallbackUrl};end`;
};

const PwaInstallPrompt: React.FC = () => {
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [standalone, setStandalone] = useState(isStandaloneDisplay);
  const [dismissed, setDismissed] = useState(() => window.localStorage.getItem(DISMISSED_KEY) === 'true');
  const [installed, setInstalled] = useState(() => window.localStorage.getItem(INSTALLED_KEY) === 'true');
  const [showOpenHint, setShowOpenHint] = useState(false);

  useEffect(() => {
    const displayMode = window.matchMedia('(display-mode: standalone)');
    const updateStandalone = () => setStandalone(isStandaloneDisplay());
    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
      setInstalled(false);
      window.localStorage.removeItem(INSTALLED_KEY);
    };
    const handleAppInstalled = () => {
      setInstallPrompt(null);
      setInstalled(true);
      setDismissed(false);
      window.localStorage.setItem(INSTALLED_KEY, 'true');
      window.localStorage.removeItem(DISMISSED_KEY);
    };

    displayMode.addEventListener('change', updateStandalone);
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      displayMode.removeEventListener('change', updateStandalone);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const mode = useMemo(() => {
    if (standalone || dismissed) return null;
    if (installPrompt) return 'install';
    if (installed) return 'open';
    return null;
  }, [dismissed, installPrompt, installed, standalone]);

  const handleInstall = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    setInstallPrompt(null);
    if (choice.outcome === 'accepted') {
      setInstalled(true);
      window.localStorage.setItem(INSTALLED_KEY, 'true');
    }
  };

  const handleOpenApp = () => {
    if (isAndroid()) {
      window.location.href = buildAndroidIntentUrl();
      return;
    }
    setShowOpenHint(true);
  };

  const handleDismiss = () => {
    setDismissed(true);
    window.localStorage.setItem(DISMISSED_KEY, 'true');
  };

  if (!mode) return null;

  return (
    <Box sx={{ position: 'fixed', left: 12, right: 12, bottom: 'var(--app-fixed-bottom)', zIndex: 1700 }}>
      <Alert
        severity="info"
        variant="filled"
        icon={mode === 'install' ? <AddToHomeScreenIcon /> : <LaunchIcon />}
        action={
          <Stack direction="row" spacing={0.5} alignItems="center">
            <Button
              color="inherit"
              size="small"
              startIcon={mode === 'install' ? <AddToHomeScreenIcon /> : <LaunchIcon />}
              onClick={mode === 'install' ? handleInstall : handleOpenApp}
              sx={{ whiteSpace: 'nowrap' }}
            >
              {mode === 'install' ? 'Install' : 'Open app'}
            </Button>
            <IconButton color="inherit" size="small" aria-label="Dismiss PWA prompt" onClick={handleDismiss}>
              <CloseIcon fontSize="small" />
            </IconButton>
          </Stack>
        }
        sx={{ alignItems: 'center' }}
      >
        {mode === 'install' ? 'Install PuraTrip' : showOpenHint ? 'Use the installed PuraTrip icon.' : 'PuraTrip is installed.'}
      </Alert>
    </Box>
  );
};

export default PwaInstallPrompt;
