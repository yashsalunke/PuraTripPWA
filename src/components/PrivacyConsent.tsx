import React, { useState, useEffect } from 'react';
import {
  Box,
  CardContent,
  Typography,
  Checkbox,
  FormControlLabel,
  Button,
  Paper,
  Divider,
  List,
  ListItem,
  ListItemIcon,
  ListItemText
} from '@mui/material';
import {
  PrivacyTip as PrivacyIcon,
  Info as InfoIcon,
  Security as SecurityIcon,
  Share as ShareIcon,
  Notifications as NotificationsIcon
} from '@mui/icons-material';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db, auth } from '../firebase/config';
import { useNavigate } from 'react-router-dom';
import { onAuthStateChanged, type User } from 'firebase/auth';

interface PrivacyConsentProps {
  onConsentGiven?: () => void;
}

const PrivacyConsent: React.FC<PrivacyConsentProps> = ({ onConsentGiven }) => {
  const [user, setUser] = useState<User | null>(null);
  const [hasConsented, setHasConsented] = useState<boolean | null>(null);
  const [isChecked, setIsChecked] = useState(false);
  const [analyticsConsent, setAnalyticsConsent] = useState(false);
  const [notificationsConsent, setNotificationsConsent] = useState(false);
  const [marketingConsent, setMarketingConsent] = useState(false);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (currentUser) {
        setUser(currentUser);

        // Check if user has already consented
        const userDocRef = doc(db, 'users', currentUser.uid);
        const userDoc = await getDoc(userDocRef);

        if (userDoc.exists()) {
          const userData = userDoc.data();
          setHasConsented(userData.privacyConsent || false);
        } else {
          // New user, hasn't consented yet
          setHasConsented(false);
        }
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const handleAccept = async () => {
    if (!user || !isChecked) return;

    try {
      const userDocRef = doc(db, 'users', user.uid);
      await setDoc(userDocRef, {
        uid: user.uid,
        privacyConsent: true,
        consentPreferences: { analytics: analyticsConsent, notifications: notificationsConsent, marketing: marketingConsent },
        privacyConsentDate: new Date(),
        email: user.email,
        name: user.displayName || user.email,
        photoURL: user.photoURL || '',
        mobileNumber: user.phoneNumber || '',
        phoneNumber: user.phoneNumber || '',
        phoneLinked: Boolean(user.phoneNumber),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }, { merge: true });
      if (analyticsConsent) localStorage.setItem('puratrip-analytics-consent', 'true');
      else localStorage.removeItem('puratrip-analytics-consent');

      setHasConsented(true);
      onConsentGiven?.();
      navigate('/profile');
    } catch (error) {
      console.error('Error updating privacy consent:', error);
    }
  };

  const handleDecline = () => {
    // Sign out the user if they decline
    auth.signOut();
    navigate('/login');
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

  if (hasConsented) {
    return null; // User has already consented, let ProtectedRoute render children
  }

  return (
    <Box
      sx={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        bgcolor: 'background.default',
        p: 2
      }}
    >
      <Paper
        elevation={8}
        sx={{
          maxWidth: 600,
          width: '100%',
          borderRadius: 3,
          overflow: 'hidden'
        }}
      >
        <Box
          sx={{
            bgcolor: 'primary.main',
            color: 'primary.contrastText',
            p: 3,
            textAlign: 'center'
          }}
        >
          <PrivacyIcon sx={{ fontSize: 48, mb: 2 }} />
          <Typography variant="h4" component="h1" gutterBottom>
            Privacy & Terms Agreement
          </Typography>
          <Typography variant="body1">
            Before you start using PuraTrip, please review and accept our privacy policy and terms of service.
          </Typography>
        </Box>

        <CardContent sx={{ p: 4 }}>
          <Typography variant="h6" gutterBottom color="primary">
            📋 What We Collect & How We Use It
          </Typography>

          <List dense sx={{ mb: 3 }}>
            <ListItem>
              <ListItemIcon>
                <InfoIcon color="primary" />
              </ListItemIcon>
              <ListItemText
                primary="Personal Information"
                secondary="Your name, email address, and Google account information for authentication and account management."
              />
            </ListItem>
            <ListItem>
              <ListItemIcon>
                <ShareIcon color="primary" />
              </ListItemIcon>
              <ListItemText
                primary="Trip Data"
                secondary="Trip details, expenses, photos, and participant information you create or share."
              />
            </ListItem>
            <ListItem>
              <ListItemIcon>
                <NotificationsIcon color="primary" />
              </ListItemIcon>
              <ListItemText
                primary="Device Information"
                secondary="Device type, browser information, and push notification tokens for app functionality."
              />
            </ListItem>
            <ListItem>
              <ListItemIcon>
                <SecurityIcon color="primary" />
              </ListItemIcon>
              <ListItemText
                primary="Usage Data"
                secondary="How you interact with the app to improve our services and user experience."
              />
            </ListItem>
          </List>

          <Divider sx={{ my: 3 }} />

          <Typography variant="h6" gutterBottom color="primary">
            🔒 How We Protect Your Data
          </Typography>

          <Typography variant="body2" paragraph>
            • All data is encrypted in transit and at rest using industry-standard security measures.<br/>
            • We use Firebase (Google's secure infrastructure) for data storage and authentication.<br/>
            • Your personal information is never sold to third parties.<br/>
            • You can delete your account and all associated data at any time.
          </Typography>

          <Divider sx={{ my: 3 }} />

          <Typography variant="h6" gutterBottom color="primary">
            📧 Contact & Support
          </Typography>

          <Typography variant="body2" paragraph>
            Questions about your privacy? Contact us at{' '}
            <strong>puratripapp@gmail.com</strong>
          </Typography>

          <Box
            sx={{
              mt: 4,
              p: 3,
              bgcolor: 'background.paper',
              color: 'text.primary',
              border: 1,
              borderColor: 'divider',
              borderRadius: 2,
              '& .MuiFormControlLabel-label': { color: 'text.primary' },
            }}
          >
            <FormControlLabel
              control={
                <Checkbox
                  checked={isChecked}
                  onChange={(e) => setIsChecked(e.target.checked)}
                  color="primary"
                />
              }
              label={
                <Typography variant="body2">
                  I have read and agree to the{' '}
                  <Button
                    variant="text"
                    size="small"
                    sx={{ p: 0, minWidth: 'auto', textTransform: 'none' }}
                    onClick={() => window.open('/privacy-policy', '_blank')}
                  >
                    Privacy Policy
                  </Button>
                  {' '}and{' '}
                  <Button
                    variant="text"
                    size="small"
                    sx={{ p: 0, minWidth: 'auto', textTransform: 'none' }}
                    onClick={() => window.open('/terms-of-service', '_blank')}
                  >
                    Terms of Service
                  </Button>
                </Typography>
              }
            />
            <FormControlLabel sx={{ color: 'text.primary' }} control={<Checkbox checked={analyticsConsent} onChange={(e) => setAnalyticsConsent(e.target.checked)} />} label="Allow anonymous product analytics (optional)" />
            <FormControlLabel sx={{ color: 'text.primary' }} control={<Checkbox checked={notificationsConsent} onChange={(e) => setNotificationsConsent(e.target.checked)} />} label="Allow push/email notifications (optional)" />
            <FormControlLabel sx={{ color: 'text.primary' }} control={<Checkbox checked={marketingConsent} onChange={(e) => setMarketingConsent(e.target.checked)} />} label="Allow marketing and advertising personalization (optional)" />
          </Box>

          <Box sx={{ mt: 4, display: 'flex', gap: 2, justifyContent: 'center' }}>
            <Button
              variant="outlined"
              color="secondary"
              onClick={handleDecline}
              sx={{ minWidth: 120 }}
            >
              Decline
            </Button>
            <Button
              variant="contained"
              color="primary"
              onClick={handleAccept}
              disabled={!isChecked}
              sx={{ minWidth: 120 }}
            >
              Accept & Continue
            </Button>
          </Box>

          <Typography variant="caption" color="text.secondary" sx={{ mt: 2, display: 'block', textAlign: 'center' }}>
            By accepting, you acknowledge that you have read and understood our privacy practices.
          </Typography>
        </CardContent>
      </Paper>
    </Box>
  );
};

export default PrivacyConsent;
