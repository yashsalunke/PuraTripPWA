import React, { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Avatar,
  Box,
  Button,
  Card,
  CardContent,
  CircularProgress,
  Container,
  Divider,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import {
  ArrowBack as ArrowBackIcon,
  CheckCircle as CheckCircleIcon,
  CloudUpload as CloudUploadIcon,
  Logout as LogoutIcon,
  PhoneIphone as PhoneIcon,
  Save as SaveIcon,
} from '@mui/icons-material';
import { PhoneAuthProvider, RecaptchaVerifier, onAuthStateChanged, signOut, updatePhoneNumber, updateProfile, type User } from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { useNavigate } from 'react-router-dom';
import { auth, db, storage } from '../firebase/config';
import Header from '../components/Header';
import { normalizePhoneNumber } from '../utils/profile';

const Profile: React.FC = () => {
  const navigate = useNavigate();
  const recaptchaContainerRef = useRef<HTMLDivElement | null>(null);
  const recaptchaVerifierRef = useRef<RecaptchaVerifier | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [sendingCode, setSendingCode] = useState(false);
  const [verifyingCode, setVerifyingCode] = useState(false);
  const [name, setName] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [verifiedMobileNumber, setVerifiedMobileNumber] = useState('');
  const [photoURL, setPhotoURL] = useState('');
  const [otp, setOtp] = useState('');
  const [verificationId, setVerificationId] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (!currentUser) {
        navigate('/login', { replace: true });
        return;
      }

      setUser(currentUser);
      setName(currentUser.displayName || currentUser.email || '');
      setPhotoURL(currentUser.photoURL || '');

      const userDoc = await getDoc(doc(db, 'users', currentUser.uid));
      if (userDoc.exists()) {
        const data = userDoc.data();
        setName(data.name || currentUser.displayName || currentUser.email || '');
        setMobileNumber(data.mobileNumber || data.phoneNumber || '');
        setVerifiedMobileNumber(data.phoneLinked ? data.phoneNumber || '' : '');
        setPhotoURL(data.photoURL || currentUser.photoURL || '');
      } else {
        setMobileNumber(currentUser.phoneNumber || '');
        setVerifiedMobileNumber(currentUser.phoneNumber || '');
      }

      setLoading(false);
    });

    return () => {
      unsubscribe();
      recaptchaVerifierRef.current?.clear();
      recaptchaVerifierRef.current = null;
    };
  }, [navigate]);

  const getRecaptchaVerifier = () => {
    if (!recaptchaContainerRef.current) {
      throw new Error('Phone verification is not ready yet. Please try again.');
    }

    if (!recaptchaVerifierRef.current) {
      recaptchaVerifierRef.current = new RecaptchaVerifier(auth, recaptchaContainerRef.current, {
        size: 'invisible',
      });
    }

    return recaptchaVerifierRef.current;
  };

  const handleSendCode = async () => {
    if (!user) return;

    const normalizedPhone = normalizePhoneNumber(mobileNumber);
    setError('');
    setMessage('');

    if (!normalizedPhone || normalizedPhone.length < 11) {
      setError('Enter a valid mobile number with country code, or a 10 digit Indian mobile number.');
      return;
    }

    if (normalizedPhone === verifiedMobileNumber) {
      setMessage('This mobile number is already verified.');
      return;
    }

    try {
      setSendingCode(true);
      const verifier = getRecaptchaVerifier();
      const provider = new PhoneAuthProvider(auth);
      const id = await provider.verifyPhoneNumber(normalizedPhone, verifier);
      setVerificationId(id);
      setMobileNumber(normalizedPhone);
      setMessage('Verification code sent. Enter the OTP to link this mobile number.');
    } catch (err) {
      const code = (err as { code?: string }).code;
      if (code === 'auth/credential-already-in-use') {
        setError('This mobile number is already linked to another PuraTrip account.');
      } else {
        setError((err as Error).message || 'Could not send verification code. Please try again.');
      }
      recaptchaVerifierRef.current?.clear();
      recaptchaVerifierRef.current = null;
    } finally {
      setSendingCode(false);
    }
  };

  const handleVerifyCode = async () => {
    if (!user || !verificationId) return;

    setError('');
    setMessage('');

    if (!otp.trim()) {
      setError('Enter the verification code sent to your mobile number.');
      return;
    }

    try {
      setVerifyingCode(true);
      const credential = PhoneAuthProvider.credential(verificationId, otp.trim());
      await updatePhoneNumber(user, credential);
      const linkedPhone = user.phoneNumber || normalizePhoneNumber(mobileNumber);
      await setDoc(doc(db, 'users', user.uid), {
        uid: user.uid,
        email: user.email,
        name: name.trim() || user.displayName || user.email,
        mobileNumber: linkedPhone,
        phoneNumber: linkedPhone,
        phoneLinked: true,
        photoURL,
        updatedAt: serverTimestamp(),
      }, { merge: true });
      setVerifiedMobileNumber(linkedPhone);
      setMobileNumber(linkedPhone);
      setVerificationId('');
      setOtp('');
      setMessage('Mobile number verified and linked successfully.');
    } catch (err) {
      setError((err as Error).message || 'Invalid verification code. Please try again.');
    } finally {
      setVerifyingCode(false);
    }
  };

  const handlePhotoChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || !user) return;

    setError('');
    setMessage('');

    if (!file.type.startsWith('image/')) {
      setError('Please choose an image file for your profile photo.');
      return;
    }

    try {
      setSaving(true);
      const extension = file.name.split('.').pop() || 'jpg';
      const photoRef = ref(storage, `users/${user.uid}/profile-photo.${extension}`);
      await uploadBytes(photoRef, file);
      const url = await getDownloadURL(photoRef);
      setPhotoURL(url);
      await updateProfile(user, { photoURL: url });
      await setDoc(doc(db, 'users', user.uid), {
        uid: user.uid,
        email: user.email,
        photoURL: url,
        updatedAt: serverTimestamp(),
      }, { merge: true });
      setMessage('Profile photo updated.');
    } catch (err) {
      setError((err as Error).message || 'Could not upload profile photo.');
    } finally {
      setSaving(false);
      event.target.value = '';
    }
  };

  const handleSaveProfile = async () => {
    if (!user) return;

    setError('');
    setMessage('');

    if (!name.trim()) {
      setError('Name is required.');
      return;
    }

    if (normalizePhoneNumber(mobileNumber) !== verifiedMobileNumber) {
      setError('Please verify your mobile number before saving it.');
      return;
    }

    try {
      setSaving(true);
      await updateProfile(user, { displayName: name.trim(), photoURL: photoURL || user.photoURL });
      await setDoc(doc(db, 'users', user.uid), {
        uid: user.uid,
        email: user.email,
        name: name.trim(),
        mobileNumber: verifiedMobileNumber,
        phoneNumber: verifiedMobileNumber,
        phoneLinked: Boolean(verifiedMobileNumber),
        photoURL: photoURL || user.photoURL || '',
        updatedAt: serverTimestamp(),
      }, { merge: true });
      setMessage('Profile saved.');
    } catch (err) {
      setError((err as Error).message || 'Could not save profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut(auth);
      navigate('/login', { replace: true });
    } catch (err) {
      setError((err as Error).message || 'Could not sign out. Please try again.');
    }
  };

  if (loading) {
    return (
      <Box sx={{ minHeight: '100vh', display: 'grid', placeItems: 'center' }}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box sx={{ minHeight: '100%', bgcolor: 'background.default' }}>
      <Header />
      <Container maxWidth="md" sx={{ py: { xs: 3, md: 5 } }}>
        <Button startIcon={<ArrowBackIcon />} color="inherit" onClick={() => navigate(-1)} sx={{ mb: 2 }}>
          Back
        </Button>

        <Card>
          <CardContent sx={{ p: { xs: 3, md: 4 } }}>
            <Typography variant="overline" color="primary" sx={{ fontWeight: 800 }}>
              Account
            </Typography>
            <Typography variant="h4" component="h1" sx={{ mb: 3 }}>
              Profile
            </Typography>

            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={3} alignItems={{ xs: 'flex-start', sm: 'center' }} sx={{ mb: 3 }}>
              <Avatar src={photoURL} sx={{ width: 96, height: 96, bgcolor: 'secondary.main', fontSize: 36 }}>
                {(name || user?.email || 'U')[0].toUpperCase()}
              </Avatar>
              <Stack spacing={1}>
                <Button component="label" variant="outlined" startIcon={<CloudUploadIcon />} disabled={saving}>
                  Upload Photo
                  <input hidden accept="image/*" type="file" onChange={handlePhotoChange} />
                </Button>
                <Typography variant="body2" color="text.secondary">
                  JPG, PNG, or WebP works best.
                </Typography>
              </Stack>
            </Stack>

            <Stack spacing={2.5}>
              {error && <Alert severity="error">{error}</Alert>}
              {message && <Alert severity="success">{message}</Alert>}

              <TextField
                label="Name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                fullWidth
                required
              />
              <TextField label="Email" value={user?.email || ''} fullWidth disabled />

              <Divider />

              <Box>
                <Typography variant="h6" sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <PhoneIcon color="primary" />
                  Verified Mobile Number
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                  Mobile numbers must be verified by OTP before they can be used to find and add trip members.
                </Typography>

                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
                  <TextField
                    label="Mobile number"
                    value={mobileNumber}
                    onChange={(event) => {
                      setMobileNumber(event.target.value);
                      setVerificationId('');
                      setOtp('');
                    }}
                    fullWidth
                    inputProps={{ inputMode: 'tel' }}
                    helperText={verifiedMobileNumber ? `Linked: ${verifiedMobileNumber}` : 'Example: +919876543210'}
                  />
                  <Button variant="outlined" onClick={handleSendCode} disabled={sendingCode || saving} sx={{ minWidth: 132, height: 56 }}>
                    {sendingCode ? <CircularProgress size={20} /> : 'Send OTP'}
                  </Button>
                </Stack>
              </Box>

              {verificationId && (
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
                  <TextField
                    label="Verification code"
                    value={otp}
                    onChange={(event) => setOtp(event.target.value)}
                    fullWidth
                    inputProps={{ inputMode: 'numeric' }}
                  />
                  <Button variant="contained" onClick={handleVerifyCode} disabled={verifyingCode} sx={{ minWidth: 132, height: 56 }}>
                    {verifyingCode ? <CircularProgress size={20} color="inherit" /> : 'Verify'}
                  </Button>
                </Stack>
              )}

              {verifiedMobileNumber && (
                <Alert icon={<CheckCircleIcon fontSize="inherit" />} severity="success">
                  Your mobile number is verified and linked.
                </Alert>
              )}

              <Button variant="contained" size="large" startIcon={<SaveIcon />} onClick={handleSaveProfile} disabled={saving}>
                {saving ? 'Saving...' : 'Save Profile'}
              </Button>

              <Divider />

              <Box>
                <Typography variant="h6" sx={{ mb: 0.5 }}>
                  Account Actions
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                  Sign out from this device when you are done using PuraTrip.
                </Typography>
                <Button variant="outlined" color="error" startIcon={<LogoutIcon />} onClick={handleSignOut}>
                  Sign Out
                </Button>
              </Box>
            </Stack>
          </CardContent>
        </Card>
      </Container>
      <div ref={recaptchaContainerRef} />
    </Box>
  );
};

export default Profile;
