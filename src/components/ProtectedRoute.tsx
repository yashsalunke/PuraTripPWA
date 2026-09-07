// src/components/ProtectedRoute.tsx
import React, { useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { Box, Typography } from '@mui/material';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth } from '../firebase/config';
import { ensureUserProfileDocument } from '../utils/profile';
import PrivacyConsent from './PrivacyConsent';

interface ProtectedRouteProps {
  children: React.ReactNode;
}

const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ children }) => {
  const location = useLocation();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [hasConsented, setHasConsented] = useState<boolean | null>(null);
  const [consentCheckTrigger, setConsentCheckTrigger] = useState(0);

  const checkConsentStatus = async (currentUser: User) => {
    const userData = await ensureUserProfileDocument(currentUser);
    setHasConsented(Boolean(userData.privacyConsent));
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);

      if (currentUser) {
        await checkConsentStatus(currentUser);
      } else {
        setHasConsented(null);
      }

      setLoading(false);
    });

    return () => unsubscribe();
  }, [consentCheckTrigger]);

  const handleConsentGiven = () => {
    setConsentCheckTrigger(prev => prev + 1);
  };

  if (loading) {
    return (
      <Box
        sx={{
          height: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          bgcolor: 'background.default'
        }}
      >
        <Typography>Loading...</Typography>
      </Box>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: `${location.pathname}${location.search}${location.hash}` }} replace />;
  }

  // Show loading while checking consent status
  if (hasConsented === null) {
    return (
      <Box
        sx={{
          height: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          bgcolor: 'background.default'
        }}
      >
        <Typography>Loading...</Typography>
      </Box>
    );
  }

  if (hasConsented === false) {
    return <PrivacyConsent onConsentGiven={handleConsentGiven} />;
  }

  return <>{children}</>;
};

export default ProtectedRoute;
