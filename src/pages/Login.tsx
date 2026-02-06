// src/pages/Login.tsx
import React, { useState, useEffect } from 'react';
import { Button, Typography, Box, Paper, Avatar, CircularProgress } from '@mui/material';
import { Google as GoogleIcon } from '@mui/icons-material';
import { GoogleAuthProvider, signInWithRedirect, signInWithPopup, getRedirectResult, onAuthStateChanged, type User } from 'firebase/auth';
import { auth } from '../firebase/config';
import { useNavigate, useLocation } from 'react-router-dom';
import { useTheme } from '@mui/material/styles';


interface LocationState {
  from?: string;
}

const Login: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const theme = useTheme();
  const from = (location.state as LocationState)?.from || '/';
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    let redirectHandled = false;
    let mounted = true;

    // Handle redirect result when user comes back from Google authentication
    const handleRedirectResult = async () => {
      if (redirectHandled || !mounted) return;

      try {
        const result = await getRedirectResult(auth);
        if (result && result.user && !redirectHandled) {
          redirectHandled = true;
        }
      } catch (error) {
        console.error('Redirect authentication error:', error);
      }
    };

    // Listen for authentication state changes
    const unsubscribe = onAuthStateChanged(auth, (user: User | null) => {
      if (!mounted) return;

      if (user) {
        // Small delay to ensure state is updated
        setTimeout(() => {
          if (mounted) {
            navigate(from, { replace: true });
          }
        }, 100);
      }
    });

    handleRedirectResult();

    return () => {
      mounted = false;
      unsubscribe();
    };
  }, [navigate, from]);

  const handleGoogleSignIn = async () => {
    setIsLoading(true);
    const provider = new GoogleAuthProvider();
    try {
      // Try popup authentication first (more reliable for local development)
      await signInWithPopup(auth, provider);
    } catch (error) {
      console.error('Popup authentication failed:', error);
      // Fallback to redirect if popup fails (e.g., due to popup blockers)
      const errorObj = error as { code?: string };
      if (errorObj.code === 'auth/popup-blocked' || errorObj.code === 'auth/popup-closed-by-user') {
        try {
          await signInWithRedirect(auth, provider);
        } catch (redirectError) {
          console.error('Redirect authentication also failed:', redirectError);
          setIsLoading(false);
        }
      } else {
        setIsLoading(false);
      }
    }
  };

  return (
    <Box
      sx={{
        height: '100%',
        width: '100vw',
        background: theme.palette.mode === 'dark'
          ? 'linear-gradient(135deg, #1a1a2e 0%, #16213e 50%, #0f3460 100%)'
          : 'linear-gradient(135deg, #667eea 0%, #764ba2 50%, #f093fb 100%)',
        display: 'flex',
        flexDirection: 'column',
        py: { xs: 2, sm: 4, md: 6 },
      }}
    >
      <Box
        sx={{
          width: '100%',
          px: 0,
          flexGrow: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Paper
          elevation={10}
          sx={{
            borderRadius: 3,
            background: theme.palette.mode === 'dark'
              ? 'rgba(30, 30, 30, 0.95)'
              : 'rgba(255, 255, 255, 0.95)',
            backdropFilter: 'blur(10px)',
            width: '100%',
            minHeight: '100vh',
          }}
        >
          <Box
            sx={{
              display: 'flex',
              flexDirection: { xs: 'column', md: 'row' },
              alignItems: 'center',
              gap: 4,
              p: 4,
              minHeight: '100vh',
            }}
          >
            <Box
              sx={{
                flex: 1,
                textAlign: 'center',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Avatar
                src="/ic_launcher.webp"
                sx={{
                  mb: 2,
                  width: 80,
                  height: 80,
                }}
              />
              <Typography
                variant="h3"
                component="h1"
                gutterBottom
                sx={{
                  fontWeight: 'bold',
                  background: 'linear-gradient(45deg, #2196F3 30%, #21CBF3 90%)',
                  WebkitBackgroundClip: 'text',
                  WebkitTextFillColor: 'transparent',
                }}
              >
                PuraTrip
              </Typography>
              <Typography variant="h6" color="text.secondary" gutterBottom>
                Your ultimate trip companion
              </Typography>
            </Box>
            <Box
              sx={{
                flex: 1,
                textAlign: 'center',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
              }}
            >
              <Typography variant="body1" gutterBottom sx={{ mb: 3 }}>
                Sign in with Google to start planning your adventures
              </Typography>
              <Button
                variant="contained"
                size="large"
                startIcon={isLoading ? <CircularProgress size={20} color="inherit" /> : <GoogleIcon />}
                onClick={handleGoogleSignIn}
                disabled={isLoading}
                sx={{
                  py: 1.5,
                  px: 4,
                  fontSize: '1.1rem',
                  background: 'linear-gradient(45deg, #2196F3 30%, #21CBF3 90%)',
                  '&:hover': {
                    background: 'linear-gradient(45deg, #1976D2 30%, #1CB5E0 90%)',
                  },
                  borderRadius: 2,
                }}
              >
                {isLoading ? 'Redirecting...' : 'Sign in with Google'}
              </Button>
            </Box>
          </Box>
        </Paper>
      </Box>
    </Box>
  );
};

export default Login;