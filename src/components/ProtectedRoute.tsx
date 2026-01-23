// src/components/ProtectedRoute.tsx
import React, { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { Box, Typography } from '@mui/material';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '../firebase/config';
import PrivacyConsent from './PrivacyConsent';

interface ProtectedRouteProps {
  children: React.ReactNode;
}

const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [hasConsented, setHasConsented] = useState<boolean | null>(null);
  const [consentCheckTrigger, setConsentCheckTrigger] = useState(0);

  const checkConsentStatus = async (currentUser: User) => {
    const userDocRef = doc(db, 'users', currentUser.uid);
    const userDoc = await getDoc(userDocRef);

    if (userDoc.exists()) {
      const userData = userDoc.data();
      const consented = userData.privacyConsent || false;
      setHasConsented(consented);
    } else {
      // New user, hasn't consented yet
      setHasConsented(false);
    }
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
    return <Navigate to="/login" />;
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