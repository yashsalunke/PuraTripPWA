// src/pages/Login.tsx
import React, { useState, useEffect, useRef } from 'react';
import { Button, Typography, Box, Card, CardContent, Avatar, CircularProgress, Stack, TextField, Alert, Divider } from '@mui/material';
import { Google as GoogleIcon, TravelExplore as TravelIcon, ReceiptLong as ExpenseIcon, Groups as GroupsIcon, PhoneIphone as PhoneIcon } from '@mui/icons-material';
import { GoogleAuthProvider, signInWithRedirect, signInWithPopup, getRedirectResult, onAuthStateChanged, RecaptchaVerifier, signInWithPhoneNumber, type ConfirmationResult, type User } from 'firebase/auth';
import { doc, increment, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../firebase/config';
import { auth } from '../firebase/config';
import { useNavigate, useLocation } from 'react-router-dom';
import { ensureUserProfileDocument, findUserByPhoneNumber, normalizePhoneNumber } from '../utils/profile';

interface LocationState {
  from?: string;
}

const Login: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as LocationState)?.from || '/';
  const recaptchaContainerRef = useRef<HTMLDivElement | null>(null);
  const recaptchaVerifierRef = useRef<RecaptchaVerifier | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [phoneNumber, setPhoneNumber] = useState('');
  const [otp, setOtp] = useState('');
  const [confirmation, setConfirmation] = useState<ConfirmationResult | null>(null);
  const [phoneLoading, setPhoneLoading] = useState(false);
  const [phoneMessage, setPhoneMessage] = useState('');
  const [phoneError, setPhoneError] = useState('');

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

    const unsubscribe = onAuthStateChanged(auth, async (user: User | null) => {
      if (user?.uid) {
        try { await setDoc(doc(db, 'users', user.uid), { lastLoginAt: serverTimestamp(), loginCount: increment(1) }, { merge: true }); } catch (error) { console.warn('Could not record login activity', error); }
      }
      if (!mounted) return;

      if (user) {
        try {
          await ensureUserProfileDocument(user);
        } catch (error) {
          console.error('Could not ensure user profile document:', error);
        }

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
      recaptchaVerifierRef.current?.clear();
      recaptchaVerifierRef.current = null;
    };
  }, [navigate, from]);

  const getRecaptchaVerifier = () => {
    if (!recaptchaContainerRef.current) {
      throw new Error('Phone login is not ready yet. Please try again.');
    }

    if (!recaptchaVerifierRef.current) {
      recaptchaVerifierRef.current = new RecaptchaVerifier(auth, recaptchaContainerRef.current, {
        size: 'invisible',
      });
    }

    return recaptchaVerifierRef.current;
  };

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

  const handleSendPhoneOtp = async () => {
    setPhoneError('');
    setPhoneMessage('');

    const normalizedPhone = normalizePhoneNumber(phoneNumber);

    if (!normalizedPhone || normalizedPhone.length < 11) {
      setPhoneError('Enter a valid mobile number with country code, or a 10 digit Indian mobile number.');
      return;
    }

    try {
      setPhoneLoading(true);
      const linkedUser = await findUserByPhoneNumber(normalizedPhone);

      if (!linkedUser) {
        setPhoneError('This mobile number is not linked to any PuraTrip account. Please sign in with Google first and link your mobile number from Profile.');
        return;
      }

      const result = await signInWithPhoneNumber(auth, normalizedPhone, getRecaptchaVerifier());
      setConfirmation(result);
      setPhoneNumber(normalizedPhone);
      setPhoneMessage('OTP sent. Enter the verification code to continue.');
    } catch (error) {
      setPhoneError((error as Error).message || 'Could not send OTP. Please try again.');
      recaptchaVerifierRef.current?.clear();
      recaptchaVerifierRef.current = null;
    } finally {
      setPhoneLoading(false);
    }
  };

  const handleVerifyPhoneOtp = async () => {
    if (!confirmation) return;

    setPhoneError('');
    setPhoneMessage('');

    if (!otp.trim()) {
      setPhoneError('Enter the OTP sent to your mobile number.');
      return;
    }

    try {
      setPhoneLoading(true);
      await confirmation.confirm(otp.trim());
      setPhoneMessage('Phone verified. Redirecting...');
    } catch (error) {
      setPhoneError((error as Error).message || 'Invalid OTP. Please try again.');
    } finally {
      setPhoneLoading(false);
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

              <Divider sx={{ my: 3 }}>or</Divider>

              <Stack spacing={1.5}>
                <Typography variant="h6" sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <PhoneIcon color="primary" />
                  Returning user?
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  If you already linked and verified your mobile number, you can log in with OTP.
                  New users should sign in with Google first and link mobile number from Profile.
                </Typography>

                {phoneError && <Alert severity="error">{phoneError}</Alert>}
                {phoneMessage && <Alert severity="success">{phoneMessage}</Alert>}

                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
                  <TextField
                    fullWidth
                    label="Linked mobile number"
                    value={phoneNumber}
                    onChange={(event) => {
                      setPhoneNumber(event.target.value);
                      setConfirmation(null);
                      setOtp('');
                      if (phoneError) setPhoneError('');
                      if (phoneMessage) setPhoneMessage('');
                    }}
                    inputProps={{ inputMode: 'tel' }}
                    helperText="Example: +919876543210"
                  />
                  <Button variant="outlined" onClick={handleSendPhoneOtp} disabled={phoneLoading} sx={{ minWidth: 120, height: 56 }}>
                    {phoneLoading && !confirmation ? <CircularProgress size={20} /> : 'Send OTP'}
                  </Button>
                </Stack>

                {confirmation && (
                  <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
                    <TextField
                      fullWidth
                      label="OTP"
                      value={otp}
                      onChange={(event) => setOtp(event.target.value)}
                      inputProps={{ inputMode: 'numeric' }}
                    />
                    <Button variant="contained" onClick={handleVerifyPhoneOtp} disabled={phoneLoading} sx={{ minWidth: 120, height: 56 }}>
                      {phoneLoading ? <CircularProgress size={20} color="inherit" /> : 'Verify'}
                    </Button>
                  </Stack>
                )}
              </Stack>
            </Box>
          </Box>
        </CardContent>
      </Card>
      <div ref={recaptchaContainerRef} />
    </Box>
  );
};

export default Login;
