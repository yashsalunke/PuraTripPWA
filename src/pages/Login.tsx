// src/pages/Login.tsx
import React from 'react';
import { Button, Typography, Box, Paper, Avatar } from '@mui/material';
import { Google as GoogleIcon } from '@mui/icons-material';
import { GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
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

  const handleGoogleSignIn = async () => {
    const provider = new GoogleAuthProvider();
    try {
      await signInWithPopup(auth, provider);
      navigate(from, { replace: true });
    } catch (error) {
      // Error signing in with Google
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
                startIcon={<GoogleIcon />}
                onClick={handleGoogleSignIn}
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
                Sign in with Google
              </Button>
              <Box sx={{ mt: 3, pt: 2, borderTop: '1px solid #e0e0e0', width: '100%' }}>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                  Get the full experience
                </Typography>
                <Button
                  variant="outlined"
                  size="small"
                  href="https://play.google.com/store/apps/details?id=com.ysdigi.puratrip"
                  target="_blank"
                  rel="noopener noreferrer"
                  sx={{
                    borderColor: 'primary.main',
                    color: 'primary.main',
                    '&:hover': {
                      borderColor: 'primary.dark',
                      backgroundColor: 'primary.light',
                      color: 'primary.dark',
                    },
                  }}
                >
                  Download on Google Play
                </Button>
              </Box>
            </Box>
          </Box>
        </Paper>
      </Box>
    </Box>
  );
};

export default Login;