// src/pages/Login.tsx
import React, { useState, useEffect } from 'react';
import { Button, Typography, Box, Card, CardContent, Avatar, CircularProgress, Stack } from '@mui/material';
import { Google as GoogleIcon, TravelExplore as TravelIcon, ReceiptLong as ExpenseIcon, Groups as GroupsIcon } from '@mui/icons-material';
import { GoogleAuthProvider, signInWithRedirect, signInWithPopup, getRedirectResult, onAuthStateChanged, type User } from 'firebase/auth';
import { auth } from '../firebase/config';
import { useNavigate, useLocation } from 'react-router-dom';

interface LocationState {
  from?: string;
}

const Login: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as LocationState)?.from || '/';
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    let redirectHandled = false;
    let mounted = true;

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

    const unsubscribe = onAuthStateChanged(auth, (user: User | null) => {
      if (!mounted) return;

      if (user) {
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
      await signInWithPopup(auth, provider);
    } catch (error) {
      console.error('Popup authentication failed:', error);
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
        minHeight: '100vh',
        bgcolor: 'background.default',
        display: 'grid',
        placeItems: 'center',
        p: 2,
      }}
    >
      <Card sx={{ width: '100%', maxWidth: 960 }}>
        <CardContent sx={{ p: { xs: 3, md: 5 } }}>
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 0.9fr' }, gap: { xs: 4, md: 6 }, alignItems: 'center' }}>
            <Box>
              <Stack direction="row" spacing={2} alignItems="center" sx={{ mb: 3 }}>
                <Avatar src="/ic_launcher.webp" sx={{ width: 56, height: 56 }} />
                <Box>
                  <Typography variant="h4" component="h1">
                    PuraTrip
                  </Typography>
                  <Typography color="text.secondary">Trip planning for the whole group</Typography>
                </Box>
              </Stack>

              <Typography variant="h5" sx={{ mb: 2 }}>
                Sign in to manage your trips, expenses, media, and chat.
              </Typography>
              <Typography color="text.secondary" sx={{ mb: 3 }}>
                One place for group plans, shared costs, photos, payments, and notifications.
              </Typography>

              <Stack spacing={1.5}>
                {[
                  { icon: <TravelIcon />, text: 'Plan trip details and invite people' },
                  { icon: <ExpenseIcon />, text: 'Track expenses and settle payments' },
                  { icon: <GroupsIcon />, text: 'Chat, mention members, and share media' },
                ].map((item) => (
                  <Stack key={item.text} direction="row" spacing={1.5} alignItems="center">
                    <Avatar sx={{ width: 34, height: 34, bgcolor: 'primary.main' }}>{item.icon}</Avatar>
                    <Typography>{item.text}</Typography>
                  </Stack>
                ))}
              </Stack>
            </Box>

            <Box sx={{ bgcolor: 'background.default', border: 1, borderColor: 'divider', borderRadius: 2, p: { xs: 3, md: 4 } }}>
              <Typography variant="h6" sx={{ mb: 1 }}>
                Continue securely
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
                Use your Google account to access your trips.
              </Typography>
              <Button
                variant="contained"
                size="large"
                fullWidth
                startIcon={isLoading ? <CircularProgress size={20} color="inherit" /> : <GoogleIcon />}
                onClick={handleGoogleSignIn}
                disabled={isLoading}
              >
                {isLoading ? 'Redirecting...' : 'Sign in with Google'}
              </Button>
            </Box>
          </Box>
        </CardContent>
      </Card>
    </Box>
  );
};

export default Login;
