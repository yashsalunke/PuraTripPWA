// src/pages/Login.tsx
import React, { useState, useEffect, useRef } from 'react';
import { Button, Typography, Box, Card, CardContent, Avatar, CircularProgress, Stack, TextField, Alert, Divider, Link, Checkbox, FormControlLabel } from '@mui/material';
import { Google as GoogleIcon, TravelExplore as TravelIcon, ReceiptLong as ExpenseIcon, Groups as GroupsIcon, PhoneIphone as PhoneIcon } from '@mui/icons-material';
import { GoogleAuthProvider, signInWithPopup, onAuthStateChanged, RecaptchaVerifier, signInWithPhoneNumber, signOut, type ConfirmationResult, type User } from 'firebase/auth';
import { doc, getDoc, increment, serverTimestamp, setDoc } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { db } from '../firebase/config';
import { auth, functions } from '../firebase/config';
import { useNavigate, useLocation } from 'react-router-dom';
import { ensureUserProfileDocument, looksLikePhoneNumber, normalizePhoneNumber } from '../utils/profile';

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
  const [adultConfirmed, setAdultConfirmed] = useState(false);
  const [googleError, setGoogleError] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [otp, setOtp] = useState('');
  const [confirmation, setConfirmation] = useState<ConfirmationResult | null>(null);
  const [phoneLoading, setPhoneLoading] = useState(false);
  const [phoneMessage, setPhoneMessage] = useState('');
  const [phoneError, setPhoneError] = useState('');
  const [phoneTouched, setPhoneTouched] = useState(false);

  useEffect(() => {
    let mounted = true;
    const unsubscribe = onAuthStateChanged(auth, async (user: User | null) => {
      if (user?.uid) {
        try { await setDoc(doc(db, 'users', user.uid), { lastLoginAt: serverTimestamp(), loginCount: increment(1) }, { merge: true }); } catch (error) { console.error('Could not record login activity', error); }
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
    if (!adultConfirmed) { setGoogleError('You must be 18 or older to use PuraTrip.'); return; }
    if (isLoading) return;
    setIsLoading(true);
    const provider = new GoogleAuthProvider();
    try {
      setGoogleError('');
      await signInWithPopup(auth, provider);
    } catch (error) {
      const code = (error as { code?: string }).code;
      console.error('Google popup authentication failed:', error);
      setGoogleError(code === 'auth/network-request-failed'
        ? 'Google login could not reach Firebase. Check your connection and try again.'
        : 'Google login could not start. Please try again.');
      setIsLoading(false);
    }
  };

  const handleSendPhoneOtp = async () => {
    if (!adultConfirmed) { setPhoneError('You must be 18 or older to use PuraTrip.'); return; }
    setPhoneError('');
    setPhoneMessage('');

    const normalizedPhone = normalizePhoneNumber(phoneNumber);

    setPhoneTouched(true);
    if (!looksLikePhoneNumber(phoneNumber) || !normalizedPhone) {
      setPhoneError('Enter a valid 10-digit Indian mobile number, for example +91 9876543210.');
      return;
    }

    try {
      setPhoneLoading(true);
      setPhoneMessage('Checking your linked mobile number...');
      const checkPhone = httpsCallable<{ phoneNumber: string }, { exists: boolean }>(functions, 'checkPhoneLoginEligibility');
      const eligibility = await Promise.race([
        checkPhone({ phoneNumber: normalizedPhone }),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error('Phone lookup timed out. Please try again.')), 12000)),
      ]);
      if (!eligibility.data.exists) {
        setPhoneError('This mobile number is not linked to a PuraTrip account. Sign in with Google first and link it from Profile.');
        return;
      }

      const result = await signInWithPhoneNumber(auth, normalizedPhone, getRecaptchaVerifier());
      setConfirmation(result);
      setPhoneNumber(normalizedPhone);
      setPhoneMessage('OTP sent. Enter the verification code to continue.');
    } catch (error) {
      console.error('Phone login eligibility/OTP error:', error);
      const code = (error as { code?: string }).code;
      const messages: Record<string, string> = {
        'functions/resource-exhausted': 'Too many checks. Please wait a few minutes and try again.',
        'functions/invalid-argument': 'Enter a valid mobile number with country code.',
        'functions/unavailable': 'Phone login is temporarily unavailable. Please try again later.',
        'auth/invalid-phone-number': 'Enter a valid mobile number with country code.',
        'auth/too-many-requests': 'Firebase temporarily blocked SMS requests for this number/device. Wait before trying again, or use a Firebase Console test phone number while testing. Signing out does not reset this limit.',
        'auth/quota-exceeded': 'OTP service is temporarily unavailable. Please try again later.',
        'auth/operation-not-allowed': 'Phone login is not enabled for this app. Please contact support.',
      };
      setPhoneError(messages[code || ''] || (error instanceof Error ? error.message : 'Could not send OTP. Please check the number and try again.'));
      setPhoneMessage('');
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
      const credential = await confirmation.confirm(otp.trim());
      const profileSnapshot = await getDoc(doc(db, 'users', credential.user.uid));
      const profile = profileSnapshot.data() as { phoneNumber?: string; mobileNumber?: string; phoneLinked?: boolean } | undefined;
      const linkedPhone = credential.user.phoneNumber;
      const profileMatchesPhone = profile?.phoneNumber === linkedPhone || profile?.mobileNumber === linkedPhone;
      if (!profileSnapshot.exists() || !profileMatchesPhone || profile?.phoneLinked !== true) {
        await signOut(auth);
        setConfirmation(null);
        setPhoneError('This mobile number is not linked to a PuraTrip account. Sign in with Google first and link it from Profile.');
        return;
      }
      setPhoneMessage('Phone verified. Redirecting...');
    } catch (error) {
      const code = (error as { code?: string }).code;
      const messages: Record<string, string> = {
        'auth/invalid-verification-code': 'The OTP is incorrect. Check it and try again.',
        'auth/code-expired': 'This OTP has expired. Request a new one.',
      };
      setPhoneError(messages[code || ''] || 'Invalid OTP. Please try again.');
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
                    <Link component="button" onClick={() => navigate('/')} underline="hover" color="inherit" sx={{ font: 'inherit', fontWeight: 'inherit' }}>PuraTrip</Link>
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
              <FormControlLabel control={<Checkbox checked={adultConfirmed} onChange={(event) => setAdultConfirmed(event.target.checked)} />} label="I am 18 or older. PuraTrip is for adults only." />
              {googleError && <Alert severity="error" sx={{ mt: 2 }}>{googleError}</Alert>}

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
                      setPhoneTouched(true);
                      setConfirmation(null);
                      setOtp('');
                      if (phoneError) setPhoneError('');
                      if (phoneMessage) setPhoneMessage('');
                    }}
                    inputProps={{ inputMode: 'tel', autoComplete: 'tel' }}
                    error={phoneTouched && Boolean(phoneNumber) && !looksLikePhoneNumber(phoneNumber)}
                    helperText={phoneTouched && Boolean(phoneNumber) && !looksLikePhoneNumber(phoneNumber) ? 'Use a valid 10-digit Indian mobile number, e.g. +91 9876543210.' : 'Example: +919876543210'}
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
