// App owns the global provider stack and route table. Feature state belongs to
// the page or component that consumes it.
import { BrowserRouter as Router, Routes, Route, useLocation } from 'react-router-dom';
import { lazy, Suspense, useEffect, useState } from 'react';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { useMediaQuery, Box } from '@mui/material';
import CssBaseline from '@mui/material/CssBaseline';
import { ToastContainer } from 'react-toastify';
import { Helmet } from 'react-helmet-async';
import 'react-toastify/dist/ReactToastify.css';
import ProtectedRoute from './components/ProtectedRoute';
import NotificationService from './components/NotificationService';
import OfflineStatus from './components/OfflineStatus';
import PwaInstallPrompt from './components/PwaInstallPrompt';
import PwaUpdatePrompt from './components/PwaUpdatePrompt';
import WhatsNewDialog from './components/WhatsNewDialog';
import AnnouncementService from './components/AnnouncementService';
import Footer from './components/Footer';
import UploadProgressPanel from './components/UploadProgressPanel';
import PageLoadingSkeleton from './components/PageLoadingSkeleton';
import { DataCacheProvider } from './contexts/DataCacheContext';
import { getSeoMetadata } from './utils/seo';
import { auth } from './firebase/config';
import { onAuthStateChanged } from 'firebase/auth';
import { logAnalyticsEvent, logNativeAnalyticsEvent } from './utils/analytics';
import { PrivacyProvider, usePrivacy } from './contexts/PrivacyContext';
import PrivacyChoices from './pages/PrivacyChoices';
import AppErrorBoundary from './components/AppErrorBoundary';
import AppTour from './components/AppTour';
import AuthenticatedAdSection from './components/AuthenticatedAdSection';
import { getErrorDetails, reportOperationalEvent } from './utils/operationalEvents';
import { measureInitialLoad } from './utils/performance';
import { FeatureFlagGate, FeatureFlagProvider } from './contexts/FeatureFlagContext';

// Lazy load pages for code splitting
const Login = lazy(() => import('./pages/Login'));
const Home = lazy(() => import('./pages/Home'));
const CreateTrip = lazy(() => import('./pages/CreateTrip'));
const TripDetails = lazy(() => import('./pages/TripDetails'));
const TripAnalytics = lazy(() => import('./pages/TripAnalytics'));
const Invite = lazy(() => import('./pages/Invite'));
const Profile = lazy(() => import('./pages/Profile'));
const Admin = lazy(() => import('./pages/Admin'));
const Support = lazy(() => import('./pages/Support'));
const PrivacyPolicy = lazy(() => import('./pages/PrivacyPolicy'));
const TermsOfService = lazy(() => import('./pages/TermsOfService'));
const NotFound = lazy(() => import('./pages/NotFound'));

// Loading fallback component
const LoadingFallback = () => <PageLoadingSkeleton />;

const PostLoginOverlays = () => {
  const { allowed } = usePrivacy();
  const location = useLocation();
  const [readyPath, setReadyPath] = useState('');
  useEffect(() => {
    const timer = window.setTimeout(() => setReadyPath(location.pathname), 1500);
    return () => window.clearTimeout(timer);
  }, [location.pathname]);
  if (!allowed || readyPath !== location.pathname || location.pathname === '/login' || location.pathname === '/privacy-choices') return null;
  return <><WhatsNewDialog /><AnnouncementService /><AppTour /></>;
};

const getTheme = (mode: 'light' | 'dark') => {
  const isDark = mode === 'dark';

  return createTheme({
    palette: {
      mode,
      primary: {
        main: isDark ? '#7BA7FF' : '#2457D6',
        light: isDark ? '#A9C4FF' : '#5E8BFF',
        dark: isDark ? '#3F6DD8' : '#173EA4',
        contrastText: isDark ? '#07111F' : '#FFFFFF',
      },
      secondary: {
        main: isDark ? '#5ED6C6' : '#087D73',
        light: isDark ? '#94E8DC' : '#41B6A8',
        dark: isDark ? '#238E82' : '#055E56',
        contrastText: isDark ? '#031816' : '#FFFFFF',
      },
      success: {
        main: isDark ? '#63D471' : '#2E7D32',
        light: isDark ? '#9BE6A3' : '#81C784',
        dark: isDark ? '#2D9A3C' : '#1B5E20',
        contrastText: isDark ? '#07150A' : '#FFFFFF',
      },
      error: {
        main: isDark ? '#FF8A8A' : '#C62828',
        light: isDark ? '#FFB3B3' : '#EF5350',
        dark: isDark ? '#D84E4E' : '#8E1B1B',
        contrastText: isDark ? '#1F0707' : '#FFFFFF',
      },
      warning: {
        main: isDark ? '#FFD166' : '#B26A00',
        light: isDark ? '#FFE2A3' : '#FFB74D',
        dark: isDark ? '#C98A17' : '#7A4600',
        contrastText: isDark ? '#1A1203' : '#FFFFFF',
      },
      info: {
        main: isDark ? '#67D7F0' : '#0277BD',
        light: isDark ? '#A7EAF7' : '#4FC3F7',
        dark: isDark ? '#249BB3' : '#015384',
        contrastText: isDark ? '#03151A' : '#FFFFFF',
      },
      background: {
        default: isDark ? '#10151D' : '#F7F9FC',
        paper: isDark ? '#171D27' : '#FFFFFF',
      },
      text: {
        primary: isDark ? '#F2F5F9' : '#182230',
        secondary: isDark ? '#B8C2D0' : '#5B677A',
        disabled: isDark ? '#7E8999' : '#8993A3',
      },
      action: {
        active: isDark ? '#DDE6F3' : '#3C4656',
        hover: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(24, 34, 48, 0.06)',
        selected: isDark ? 'rgba(123, 167, 255, 0.18)' : 'rgba(36, 87, 214, 0.10)',
        disabled: isDark ? 'rgba(242, 245, 249, 0.34)' : 'rgba(24, 34, 48, 0.32)',
        disabledBackground: isDark ? 'rgba(242, 245, 249, 0.12)' : 'rgba(24, 34, 48, 0.12)',
      },
      divider: isDark ? 'rgba(221, 230, 243, 0.14)' : '#D8E0EA',
    },
  typography: {
    fontFamily: '"Inter", "Roboto", "Helvetica", "Arial", sans-serif',
    button: {
      textTransform: 'none',
      fontWeight: 600,
    },
    h4: {
      fontWeight: 600,
    },
    h5: {
      fontWeight: 600,
    },
    h6: {
      fontWeight: 600,
    },
    overline: {
      fontWeight: 600,
      letterSpacing: 0,
      textTransform: 'none',
    },
  },
  shape: {
    borderRadius: 8,
  },
    components: {
      MuiCssBaseline: {
        styleOverrides: {
          body: {
            backgroundColor: isDark ? '#10151D' : '#F7F9FC',
            color: isDark ? '#F2F5F9' : '#182230',
          },
        },
      },
      MuiButton: {
        defaultProps: {
          disableElevation: true,
        },
        styleOverrides: {
          root: {
            fontWeight: 600,
            borderRadius: 8,
          },
        },
      },
      MuiCard: {
        styleOverrides: {
          root: {
            backgroundImage: 'none',
            border: isDark ? '1px solid rgba(221, 230, 243, 0.14)' : '1px solid #D8E0EA',
            boxShadow: isDark ? 'none' : '0 6px 20px rgba(24, 34, 48, 0.06)',
          },
        },
      },
      MuiPaper: {
        styleOverrides: {
          root: {
            backgroundImage: 'none',
          },
        },
      },
      MuiTextField: {
        defaultProps: {
          variant: 'outlined',
        },
      },
      MuiChip: {
        styleOverrides: {
          root: {
            fontWeight: 600,
          },
        },
      },
      MuiTab: {
        styleOverrides: {
          root: {
            minHeight: 52,
            fontWeight: 600,
          },
        },
      },
    },
  });
};

const SeoManager = () => {
  const location = useLocation();
  const metadata = getSeoMetadata(location.pathname);
  return <Helmet>
    <title>{metadata.title}</title>
    <meta name="description" content={metadata.description} />
    <meta name="keywords" content={metadata.keywords} />
    <meta name="robots" content={metadata.robots} />
    <meta name="author" content="PuraTrip" />
    <meta name="theme-color" content="#2457D6" />
    <meta name="application-name" content="PuraTrip" />
    <meta name="apple-mobile-web-app-title" content="PuraTrip" />
    <meta name="apple-mobile-web-app-capable" content="yes" />
    <meta name="mobile-web-app-capable" content="yes" />
    <meta property="og:title" content={metadata.title} />
    <meta property="og:description" content={metadata.description} />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="PuraTrip" />
    <meta property="og:image" content={metadata.imageUrl} />
    <meta property="og:url" content={metadata.canonicalUrl} />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content={metadata.title} />
    <meta name="twitter:description" content={metadata.description} />
    <meta name="twitter:image" content={metadata.imageUrl} />
    <link rel="canonical" href={metadata.canonicalUrl} />
    {metadata.structuredData && <script type="application/ld+json">{JSON.stringify(metadata.structuredData)}</script>}
  </Helmet>;
};

const AnalyticsTracker = () => {
  const location = useLocation();
  const { allowed, preferences } = usePrivacy();

  useEffect(() => {
    if (!allowed || !preferences.analytics) return;
    const route = location.pathname.replace(/\/(trip|invite)\/[^/]+/, '/$1/:id');
    logAnalyticsEvent('site_visit', route, { referrer: document.referrer ? new URL(document.referrer).hostname : '' });
    logNativeAnalyticsEvent('page_view', { page_path: route, page_location: `${window.location.origin}${route}`, page_title: 'PuraTrip', page_referrer: '' });
  }, [location.pathname, allowed, preferences.analytics]);

  useEffect(() => {
    if (!allowed || !preferences.analytics) return;
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (!user) return;
      const loginKey = `puratrip-analytics-login-${user.uid}-${user.metadata.lastSignInTime || ''}`;
      if (sessionStorage.getItem(loginKey)) return;
      sessionStorage.setItem(loginKey, '1');
      logAnalyticsEvent('login', window.location.pathname, { provider: user.providerData[0]?.providerId || 'unknown' });
      logNativeAnalyticsEvent('login', { method: user.providerData[0]?.providerId || 'unknown' });
    });
    let lastActivity = 0;
    const recordActivity = () => {
      const now = Date.now();
      if (now - lastActivity < 60_000) return;
      lastActivity = now;
      logAnalyticsEvent('activity', window.location.pathname, { action: 'interaction' });
      logNativeAnalyticsEvent('user_engagement', { engagement_time_msec: 1 });
    };
    window.addEventListener('click', recordActivity, { passive: true });
    window.addEventListener('keydown', recordActivity, { passive: true });
    return () => {
      unsubscribe();
      window.removeEventListener('click', recordActivity);
      window.removeEventListener('keydown', recordActivity);
    };
  }, [allowed, preferences.analytics]);

  return null;
};

const OperationalErrorTracker = () => {
  useEffect(() => {
    const onError = (event: ErrorEvent) => {
      const details = getErrorDetails(event.error || event.message);
      reportOperationalEvent('window_error', details.message, {
        metadata: { stack: details.stack, filename: event.filename || '', line: event.lineno, column: event.colno },
      });
    };
    const onUnhandledRejection = (event: PromiseRejectionEvent) => {
      const details = getErrorDetails(event.reason);
      reportOperationalEvent('unhandled_promise_rejection', details.message, {
        metadata: { stack: details.stack },
      });
    };
    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onUnhandledRejection);
    return () => {
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onUnhandledRejection);
    };
  }, []);
  return null;
};

function App() {
  const prefersDarkMode = useMediaQuery('(prefers-color-scheme: dark)');
  const theme = getTheme(prefersDarkMode ? 'dark' : 'light');
  useEffect(() => { measureInitialLoad(); }, []);

  return (
    <PrivacyProvider><ThemeProvider theme={theme}>
      <CssBaseline />
      <OperationalErrorTracker />
      <NotificationService />
      <OfflineStatus />
          <PwaInstallPrompt />
          <PwaUpdatePrompt />
      <ToastContainer
        position="top-right"
        autoClose={5000}
        hideProgressBar={false}
        newestOnTop
        closeOnClick
        rtl={false}
        pauseOnFocusLoss
        draggable
        pauseOnHover
        theme={prefersDarkMode ? 'dark' : 'light'}
      />
      {/* Upload-specific toasts: bottom stacked, small width */}
      <ToastContainer
        containerId="upload"
        position="bottom-center"
        autoClose={false}
        hideProgressBar={false}
        newestOnTop={false}
        closeOnClick
        rtl={false}
        pauseOnFocusLoss
        draggable
        pauseOnHover
        limit={3}
        toastClassName="upload-toast"
        theme={prefersDarkMode ? 'dark' : 'light'}
      />
      <AppErrorBoundary>
      <FeatureFlagProvider>
      <DataCacheProvider>
      <UploadProgressPanel />
      <Router>
        <PostLoginOverlays />
        <Box sx={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', bgcolor: 'background.default' }}>
          <Box sx={{ flexGrow: 1 }}>
            <SeoManager />
            <AnalyticsTracker />
            <Suspense fallback={<LoadingFallback />}>
              <Routes>
                <Route path="/login" element={<Login />} />
                <Route path="/invite/:tripId" element={<FeatureFlagGate flag="invites"><ProtectedRoute allowSignedOut><Invite /></ProtectedRoute></FeatureFlagGate>} />
                <Route path="/support" element={<Support />} />
                <Route path="/privacy-policy" element={<PrivacyPolicy />} />
                <Route path="/privacy-choices" element={<PrivacyChoices />} />
                <Route path="/terms-of-service" element={<TermsOfService />} />
                <Route path="/" element={<ProtectedRoute allowSignedOut><Home /></ProtectedRoute>} />
                <Route path="/profile" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
                <Route path="/admin" element={<ProtectedRoute><Admin /></ProtectedRoute>} />
                <Route path="/create-trip" element={<FeatureFlagGate flag="createTrip"><ProtectedRoute><CreateTrip /></ProtectedRoute></FeatureFlagGate>} />
                <Route path="/trip/:tripId" element={<ProtectedRoute><TripDetails /></ProtectedRoute>} />
                <Route path="/trip/:tripId/analytics" element={<FeatureFlagGate flag="analytics"><ProtectedRoute><TripAnalytics /></ProtectedRoute></FeatureFlagGate>} />
                <Route path="*" element={<NotFound />} />
              </Routes>
            </Suspense>
            <AuthenticatedAdSection />
          </Box>
          <Footer />
        </Box>
      </Router>
        </DataCacheProvider>
        </FeatureFlagProvider>
      </AppErrorBoundary>
    </ThemeProvider></PrivacyProvider>
  );
}

export default App;
