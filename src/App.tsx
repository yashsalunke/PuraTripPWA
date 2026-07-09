import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { lazy, Suspense } from 'react';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { useMediaQuery, Box, CircularProgress } from '@mui/material';
import CssBaseline from '@mui/material/CssBaseline';
import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import ProtectedRoute from './components/ProtectedRoute';
import NotificationService from './components/NotificationService';
import InstallPrompt from './components/InstallPrompt';
import Footer from './components/Footer';
import { DataCacheProvider } from './contexts/DataCacheContext';

// Lazy load pages for code splitting
const Login = lazy(() => import('./pages/Login'));
const Home = lazy(() => import('./pages/Home'));
const CreateTrip = lazy(() => import('./pages/CreateTrip'));
const TripDetails = lazy(() => import('./pages/TripDetails'));
const Invite = lazy(() => import('./pages/Invite'));
const Support = lazy(() => import('./pages/Support'));
const PrivacyPolicy = lazy(() => import('./pages/PrivacyPolicy'));
const TermsOfService = lazy(() => import('./pages/TermsOfService'));

// Loading fallback component
const LoadingFallback = () => (
  <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '100vh' }}>
    <CircularProgress />
  </Box>
);

const getTheme = (mode: 'light' | 'dark') => createTheme({
  palette: {
    mode,
    primary: {
      main: '#2563EB',
      light: '#60A5FA',
      dark: '#1D4ED8',
    },
    secondary: {
      main: mode === 'dark' ? '#FBBF24' : '#0F766E',
      light: mode === 'dark' ? '#FDE68A' : '#5EEAD4',
      dark: mode === 'dark' ? '#D97706' : '#0F5F59',
    },
    background: {
      default: mode === 'dark' ? '#0F172A' : '#F4F7FB',
      paper: mode === 'dark' ? '#111827' : '#FFFFFF',
    },
    text: {
      primary: mode === 'dark' ? '#E5E7EB' : '#172033',
      secondary: mode === 'dark' ? '#A7B0C0' : '#64748B',
    },
    divider: mode === 'dark' ? 'rgba(255, 255, 255, 0.10)' : '#E2E8F0',
  },
  typography: {
    fontFamily: '"Inter", "Roboto", "Helvetica", "Arial", sans-serif',
    button: {
      textTransform: 'none',
      fontWeight: 700,
    },
    h4: {
      fontWeight: 700,
    },
    h5: {
      fontWeight: 700,
    },
    h6: {
      fontWeight: 700,
    },
  },
  shape: {
    borderRadius: 8,
  },
  components: {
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
          border: mode === 'dark' ? '1px solid rgba(255,255,255,0.08)' : '1px solid #E2E8F0',
          boxShadow: mode === 'dark'
            ? '0 18px 40px rgba(0, 0, 0, 0.35)'
            : '0 18px 40px rgba(15, 23, 42, 0.08)',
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
          fontWeight: 700,
        },
      },
    },
    MuiTab: {
      styleOverrides: {
        root: {
          minHeight: 52,
          fontWeight: 700,
        },
      },
    },
  },
});

function App() {
  const prefersDarkMode = useMediaQuery('(prefers-color-scheme: dark)');
  const theme = getTheme(prefersDarkMode ? 'dark' : 'light');

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <NotificationService />
      <InstallPrompt />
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
      <DataCacheProvider>
      {/*<UploadProgressPanel />*/}
      <Box sx={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', bgcolor: 'background.default' }}>
        <Box sx={{ flexGrow: 1 }}>
          <Router>
            <Suspense fallback={<LoadingFallback />}>
              <Routes>
                <Route path="/login" element={<Login />} />
                <Route path="/invite/:tripId" element={<Invite />} />
                <Route path="/support" element={<Support />} />
                <Route path="/privacy-policy" element={<PrivacyPolicy />} />
                <Route path="/terms-of-service" element={<TermsOfService />} />
                <Route path="/" element={<ProtectedRoute><Home /></ProtectedRoute>} />
                <Route path="/create-trip" element={<ProtectedRoute><CreateTrip /></ProtectedRoute>} />
                <Route path="/trip/:tripId" element={<ProtectedRoute><TripDetails /></ProtectedRoute>} />
              </Routes>
            </Suspense>
          </Router>
        </Box>
        <Footer />
        </Box>
        </DataCacheProvider>
    </ThemeProvider>
  );
}

export default App;
