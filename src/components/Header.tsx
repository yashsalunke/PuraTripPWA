// src/components/Header.tsx
import React from 'react';
import { AppBar, Toolbar, Typography, Button, Box, Link, Avatar } from '@mui/material';
import { GetApp as GetAppIcon, Add as AddIcon } from '@mui/icons-material';
import { signOut } from 'firebase/auth';
import { auth } from '../firebase/config';
import { useNavigate } from 'react-router-dom';

const Header: React.FC = () => {
  const navigate = useNavigate();

  const handleSignOut = async () => {
    try {
      await signOut(auth);
      navigate('/login');
    } catch (error) {
      // Error signing out
      console.error('Error signing out:', error);
    }
  };

  const handleHomeNavigation = () => {
    navigate('/');
  };

  return (
    <AppBar 
      position="static" 
      sx={{ 
        background: 'linear-gradient(45deg, #E3F2FD 30%, #BBDEFB 90%)',
        color: '#1565C0',
        width: '100vw', 
        left: 0, 
        right: 0 
      }}
    >
      {/* First row: Logo and site name */}
      <Toolbar sx={{ justifyContent: 'center', minHeight: { xs: '56px', md: '64px' }, display: { xs: 'flex', md: 'none' } }}>
        <Box 
          sx={{ 
            display: 'flex', 
            alignItems: 'center', 
            cursor: 'pointer',
            '&:hover': { opacity: 0.8 }
          }}
          onClick={handleHomeNavigation}
        >
          <Avatar 
            src="/ic_launcher.webp" 
            sx={{ width: 32, height: 32, mr: 1.5 }}
            onClick={handleHomeNavigation}
          />
          <Typography variant="h6" sx={{ fontWeight: 'bold', fontSize: { xs: '1.1rem', md: '1.25rem' } }}>
            PuraTrip
          </Typography>
        </Box>
      </Toolbar>

      {/* Second row: Action buttons (only on mobile) */}
      <Box sx={{ 
        display: { xs: 'flex', md: 'none' }, 
        justifyContent: 'center', 
        alignItems: 'center', 
        gap: 1, 
        py: 1,
        px: 2,
        borderTop: '1px solid rgba(255, 255, 255, 0.1)'
      }}>
        <Button 
          color="inherit" 
          size="small"
          startIcon={<AddIcon />}
          onClick={() => navigate('/create-trip')}
          sx={{ 
            fontSize: '0.8rem',
            px: 1.5,
            py: 0.5,
            minHeight: '32px'
          }}
        >
          Add Trip
        </Button>
        <Button 
          color="inherit" 
          size="small"
          onClick={() => navigate('/support')}
          sx={{ 
            fontSize: '0.8rem',
            px: 1.5,
            py: 0.5,
            minHeight: '32px'
          }}
        >
          Support
        </Button>
        <Link
          href="https://play.google.com/store/apps/details?id=com.ysdigi.puratrip"
          target="_blank"
          rel="noopener noreferrer"
          sx={{
            color: 'inherit',
            textDecoration: 'none',
            display: 'flex',
            alignItems: 'center',
            fontSize: '0.8rem',
            px: 1.5,
            py: 0.5,
            borderRadius: 1,
            '&:hover': {
              backgroundColor: 'rgba(255, 255, 255, 0.1)',
              textDecoration: 'none',
            },
          }}
        >
          <GetAppIcon sx={{ mr: 0.5, fontSize: '0.9rem' }} />
          Get App
        </Link>
        <Button 
          color="inherit" 
          size="small"
          onClick={handleSignOut}
          sx={{ 
            fontSize: '0.8rem',
            px: 1.5,
            py: 0.5,
            minHeight: '32px'
          }}
        >
          Sign Out
        </Button>
      </Box>

      {/* Desktop layout: Single row with all elements */}
      <Box sx={{ display: { xs: 'none', md: 'block' } }}>
        <Toolbar>
          <Box 
            sx={{ 
              display: 'flex', 
              alignItems: 'center', 
              flexGrow: 1, 
              cursor: 'pointer',
              '&:hover': { opacity: 0.8 }
            }}
            onClick={handleHomeNavigation}
          >
            <Avatar 
              src="/ic_launcher.webp" 
              sx={{ width: 40, height: 40, mr: 2 }}
              onClick={handleHomeNavigation}
            />
            <Typography variant="h6" sx={{ fontWeight: 'bold' }}>
              PuraTrip
            </Typography>
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Button 
              color="inherit" 
              startIcon={<AddIcon />}
              onClick={() => navigate('/create-trip')}
              sx={{ mr: 1 }}
            >
              Add Trip
            </Button>
            <Link
              href="https://play.google.com/store/apps/details?id=com.ysdigi.puratrip"
              target="_blank"
              rel="noopener noreferrer"
              sx={{
                color: 'inherit',
                textDecoration: 'none',
                display: 'flex',
                alignItems: 'center',
                fontSize: '0.875rem',
                '&:hover': {
                  textDecoration: 'underline',
                },
              }}
            >
              <GetAppIcon sx={{ mr: 0.5, fontSize: '1rem' }} />
              Get App
            </Link>
            <Button
              color="inherit"
              onClick={() => navigate('/support')}
              sx={{ mr: 1 }}
            >
              Support
            </Button>
            <Button color="inherit" onClick={handleSignOut}>
              Sign Out
            </Button>
          </Box>
        </Toolbar>
      </Box>
    </AppBar>
  );
};

export default Header;