// src/pages/Login.tsx
import React, { useState, useEffect, useRef } from 'react';
import { Button, Typography, Box, Card, CardContent, Avatar, CircularProgress, Stack, TextField, Alert, Divider, Link, Collapse } from '@mui/material';
import { Google as GoogleIcon, TravelExplore as TravelIcon, ReceiptLong as ExpenseIcon, Groups as GroupsIcon, PhoneIphone as PhoneIcon, ExpandMore as ExpandMoreIcon } from '@mui/icons-material';
import { alpha } from '@mui/material/styles';
import { GoogleAuthProvider, signInWithPopup, onAuthStateChanged, RecaptchaVerifier, signInWithPhoneNumber, signOut, type ConfirmationResult, type User } from 'firebase/auth';
import { doc, getDoc, increment, serverTimestamp, setDoc } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { db } from '../firebase/config';
import { auth, functions } from '../firebase/config';
import { useNavigate, useLocation } from 'react-router-dom';
import { ensureUserProfileDocument, looksLikePhoneNumber, normalizePhoneNumber } from '../utils/profile';

import BirthDateField from '../components/BirthDateField';
import { useAgeGate } from '../hooks/useAgeGate';
import { usePrivacy } from '../contexts/PrivacyContext';
import { PLAY_STORE_URL } from '../config/android';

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
  const { birthDate, setBirthDate, blocked, checkAge } = useAgeGate();
  const { setPendingBirthDate } = usePrivacy();
  const [googleError, setGoogleError] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [otp, setOtp] = useState('');
  const [confirmation, setConfirmation] = useState<ConfirmationResult | null>(null);
  const [phoneLoading, setPhoneLoading] = useState(false);
  const [phoneMessage, setPhoneMessage] = useState('');
  const [phoneError, setPhoneError] = useState('');
  const [phoneTouched, setPhoneTouched] = useState(false);
  const [phoneOpen, setPhoneOpen] = useState(false);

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
    if (isLoading || phoneLoading || !checkAge()) return;
    setPendingBirthDate(birthDate);
    setIsLoading(true);
    const provider = new GoogleAuthProvider();
    try {
      setGoogleError('');
      await signInWithPopup(auth, provider);
    } catch (error) {
      const code = (error as { code?: string }).code;
      setPendingBirthDate('');
      console.error('Google popup authentication failed:', error);
      setGoogleError(code === 'auth/network-request-failed'
        ? 'Google login could not reach Firebase. Check your connection and try again.'
        : 'Google login could not start. Please try again.');
      setIsLoading(false);
    }
  };

  const handleSendPhoneOtp = async () => {
    if (isLoading || phoneLoading || !checkAge()) return;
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
    if (!confirmation || isLoading || phoneLoading || !checkAge()) return;

    setPhoneError('');
    setPhoneMessage('');

    if (!otp.trim()) {
      setPhoneError('Enter the OTP sent to your mobile number.');
      return;
    }

    try {
      setPhoneLoading(true);
      setPendingBirthDate(birthDate);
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
      setPendingBirthDate('');
      const messages: Record<string, string> = {
        'auth/invalid-verification-code': 'The OTP is incorrect. Check it and try again.',
        'auth/code-expired': 'This OTP has expired. Request a new one.',
      };
      setPhoneError(messages[code || ''] || 'Invalid OTP. Please try again.');
    } finally {
      setPhoneLoading(false);
    }
  };

  const proofItems = [
    { icon: <TravelIcon fontSize="small" />, title: 'Shared itinerary', text: 'Coordinate travel, stays, and activities' },
    { icon: <ExpenseIcon fontSize="small" />, title: 'Split expenses', text: 'Track shared costs and settle clearly' },
    { icon: <GroupsIcon fontSize="small" />, title: 'Group memories', text: 'Keep photos, documents, and chat together' },
  ];

  return (
    <Box sx={{ minHeight: '100vh', bgcolor: 'background.default', display: 'grid', placeItems: 'center', p: { xs: 1.5, sm: 2.5 } }}>
      <Card sx={{ width: '100%', maxWidth: 1040, borderRadius: { xs: 2, md: 3 }, overflow: 'hidden' }}>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 1fr) minmax(420px, 1fr)' } }}>
          <Box sx={{ p: { xs: 3, sm: 4, md: 6 }, bgcolor: (theme) => alpha(theme.palette.primary.main, theme.palette.mode === 'dark' ? 0.06 : 0.025), borderRight: { md: 1 }, borderBottom: { xs: 1, md: 0 }, borderColor: 'divider' }}>
            <Stack direction="row" spacing={1.5} alignItems="center">
              <Avatar src="/ic_launcher.webp" alt="PuraTrip logo" variant="rounded" sx={{ width: 44, height: 44, border: 1, borderColor: 'divider' }} />
              <Box><Typography variant="h6"><Link component="button" onClick={() => navigate('/')} underline="hover" color="inherit" sx={{ font: 'inherit', fontWeight: 'inherit' }}>PuraTrip</Link></Typography><Typography variant="body2" color="text.secondary">Group travel workspace</Typography></Box>
            </Stack>
            <Box sx={{ mt: { xs: 4, md: 8 }, maxWidth: 420 }}>
              <Typography variant="h3" component="h1" sx={{ fontSize: { xs: '2rem', md: '2.5rem' }, lineHeight: 1.12 }}>Plan together from one place</Typography>
              <Typography color="text.secondary" sx={{ mt: 2, lineHeight: 1.7 }}>Return to your group’s itinerary, shared expenses, updates, and memories.</Typography>
              <Box sx={{ mt: 4, position: 'relative' }}>
                <Box aria-hidden sx={{ position: 'absolute', left: 17, top: 18, bottom: 18, borderLeft: 1, borderColor: 'divider' }} />
                <Stack spacing={2.5}>
                  {proofItems.map((item) => <Stack key={item.title} direction="row" spacing={2} sx={{ position: 'relative' }}><Avatar sx={{ width: 36, height: 36, bgcolor: 'background.paper', color: 'primary.main', border: 1, borderColor: 'divider', zIndex: 1 }}>{item.icon}</Avatar><Box><Typography variant="body2" sx={{ fontWeight: 600 }}>{item.title}</Typography><Typography variant="body2" color="text.secondary">{item.text}</Typography></Box></Stack>)}
                </Stack>
              </Box>
            </Box>
          </Box>

          <CardContent sx={{ p: { xs: 2.5, sm: 4, md: 5 }, '&:last-child': { pb: { xs: 2.5, sm: 4, md: 5 } }, alignSelf: 'center' }}>
            <Box sx={{ maxWidth: 420, mx: 'auto' }}>
              <Typography variant="h5">Sign in</Typography>
              {!blocked && <Typography variant="body2" color="text.secondary" sx={{ mt: 0.75, mb: 3 }}>Enter your date of birth, then choose Google or a linked mobile number.</Typography>}

              <Box component="section" aria-labelledby="eligibility-title" sx={{ p: 2, borderRadius: 2, border: 2, borderColor: 'primary.main', bgcolor: (theme) => alpha(theme.palette.primary.main, theme.palette.mode === 'dark' ? 0.1 : 0.045) }}>
                <Typography id="eligibility-title" sx={{ fontWeight: 600 }}>{blocked ? 'Eligibility' : '1. Confirm eligibility'}</Typography>
                <Box sx={{ mt: 2 }}>
                  <BirthDateField value={birthDate} onChange={setBirthDate} blocked={blocked} disabled={isLoading || phoneLoading} />
                </Box>
              </Box>

              {!blocked && <Box component="section" aria-labelledby="signin-method-title" sx={{ mt: 3, p: 2, borderRadius: 2, border: 1, borderColor: 'divider', bgcolor: 'background.default' }}>
                <Typography id="signin-method-title" sx={{ fontWeight: 600, mb: 2 }}>2. Choose how to sign in</Typography>
                <Button variant="contained" size="large" fullWidth startIcon={isLoading ? <CircularProgress size={20} color="inherit" /> : <GoogleIcon />} onClick={handleGoogleSignIn} disabled={!birthDate || isLoading || phoneLoading}>
                  {isLoading ? 'Signing in...' : 'Continue with Google'}
                </Button>
                {googleError && <Alert severity="error" sx={{ mt: 2 }}>{googleError}</Alert>}

                <Divider sx={{ my: 2.5 }}>Returning user</Divider>
                <Button fullWidth variant="text" startIcon={<PhoneIcon />} endIcon={<ExpandMoreIcon sx={{ transform: phoneOpen ? 'rotate(180deg)' : 'none', transition: 'transform 160ms ease' }} />} onClick={() => setPhoneOpen((open) => !open)} disabled={!birthDate || isLoading || phoneLoading} aria-expanded={phoneOpen} aria-controls="phone-login-panel" sx={{ justifyContent: 'space-between', px: 1.5 }}>
                  Log in with mobile number
                </Button>
                <Collapse in={phoneOpen} timeout="auto">
                  <Stack id="phone-login-panel" spacing={1.5} sx={{ pt: 2 }}>
                    <Typography variant="body2" color="text.secondary">For accounts with a linked and verified mobile number. New users must use Google first.</Typography>
                    {phoneError && <Alert severity="error">{phoneError}</Alert>}
                    {phoneMessage && <Alert severity="success">{phoneMessage}</Alert>}
                    <TextField fullWidth label="Linked mobile number" value={phoneNumber} onChange={(event) => { setPhoneNumber(event.target.value); setPhoneTouched(true); setConfirmation(null); setOtp(''); if (phoneError) setPhoneError(''); if (phoneMessage) setPhoneMessage(''); }} inputProps={{ inputMode: 'tel', autoComplete: 'tel' }} error={phoneTouched && Boolean(phoneNumber) && !looksLikePhoneNumber(phoneNumber)} helperText={phoneTouched && Boolean(phoneNumber) && !looksLikePhoneNumber(phoneNumber) ? 'Use a valid 10-digit Indian mobile number, e.g. +91 9876543210.' : 'Example: +919876543210'} />
                    <Button variant="outlined" onClick={handleSendPhoneOtp} disabled={!birthDate || isLoading || phoneLoading} sx={{ minHeight: 44 }}>{phoneLoading && !confirmation ? <CircularProgress size={20} /> : 'Send OTP'}</Button>
                    {confirmation && <><TextField fullWidth label="OTP" value={otp} onChange={(event) => setOtp(event.target.value)} inputProps={{ inputMode: 'numeric', autoComplete: 'one-time-code' }} /><Button variant="contained" onClick={handleVerifyPhoneOtp} disabled={!birthDate || isLoading || phoneLoading} sx={{ minHeight: 44 }}>{phoneLoading ? <CircularProgress size={20} color="inherit" /> : 'Verify and sign in'}</Button></>}
                  </Stack>
                </Collapse>
              </Box>}
              <Stack direction="row" justifyContent="center" flexWrap="wrap" sx={{ mt: 2 }}>
                {blocked ? <Button href="/privacy-choices">Privacy choices</Button>
                  : <Button href={PLAY_STORE_URL} target="_blank" rel="noopener noreferrer" startIcon={<PhoneIcon />}>Get PuraTrip on Google Play</Button>}
                <Button href="/support">Support</Button>
              </Stack>
            </Box>
          </CardContent>
        </Box>
      </Card>
      <div ref={recaptchaContainerRef} />
    </Box>
  );
};

export default Login;
