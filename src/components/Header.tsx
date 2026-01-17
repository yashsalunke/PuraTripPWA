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
      console.error('Error signing out:', error);
    }
  };

  const handleHomeNavigation = () => {
    navigate('/');
  };

  return (
    <AppBar position="static" sx={{ background: 'linear-gradient(45deg, #2196F3 30%, #21CBF3 90%)', width: '100vw', left: 0, right: 0 }}>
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
          <Button color="inherit" onClick={handleSignOut}>
            Sign Out
          </Button>
        </Box>
      </Toolbar>
    </AppBar>
  );
};

export default Header;