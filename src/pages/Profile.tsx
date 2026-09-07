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
  FormControlLabel,
  Switch,
} from '@mui/material';
import {
  ArrowBack as ArrowBackIcon,
  CheckCircle as CheckCircleIcon,
  CloudUpload as CloudUploadIcon,
  Logout as LogoutIcon,
  PhoneIphone as PhoneIcon,
  AccountBalance as AccountBalanceIcon,
  Save as SaveIcon,
} from '@mui/icons-material';
import { PhoneAuthProvider, RecaptchaVerifier, onAuthStateChanged, signOut, updatePhoneNumber, updateProfile, type User } from 'firebase/auth';
import { collection, doc, getDocs, query, serverTimestamp, setDoc, where } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { useNavigate } from 'react-router-dom';
import { auth, db, functions, storage } from '../firebase/config';
import Header from '../components/Header';
import { ensureUserProfileDocument, normalizePhoneNumber } from '../utils/profile';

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
  const [upiId, setUpiId] = useState('');
  const [bankName, setBankName] = useState('');
  const [accountHolderName, setAccountHolderName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [ifscCode, setIfscCode] = useState('');
  const [notificationPreferences, setNotificationPreferences] = useState({ chat: true, expenses: true, payments: true, media: true, planner: true });
  const [accountActionBusy, setAccountActionBusy] = useState(false);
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

      const data = await ensureUserProfileDocument(currentUser);
      setName(data.name || currentUser.displayName || currentUser.email || '');
      setMobileNumber(data.mobileNumber || data.phoneNumber || currentUser.phoneNumber || '');
      setVerifiedMobileNumber(data.phoneLinked ? data.phoneNumber || '' : '');
      setUpiId(String(data.upiId || ''));
      setBankName(String(data.bankName || ''));
      setAccountHolderName(String(data.accountHolderName || ''));
      setAccountNumber(String(data.accountNumber || ''));
      setIfscCode(String(data.ifscCode || ''));
      setNotificationPreferences({ chat: data.notificationPreferences?.chat !== false, expenses: data.notificationPreferences?.expenses !== false, payments: data.notificationPreferences?.payments !== false, media: data.notificationPreferences?.media !== false, planner: data.notificationPreferences?.planner !== false });
      setPhotoURL(data.photoURL || currentUser.photoURL || '');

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
        upiId: upiId.trim(),
        bankName: bankName.trim(),
        accountHolderName: accountHolderName.trim(),
        accountNumber: accountNumber.trim(),
        ifscCode: ifscCode.trim().toUpperCase(),
        notificationPreferences,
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

  const handleExportData = async () => {
    if (!user?.email) return;
    try {
      setAccountActionBusy(true);
      const [profileSnapshot, tripsSnapshot] = await Promise.all([
        getDocs(query(collection(db, 'users'), where('uid', '==', user.uid))),
        getDocs(query(collection(db, 'trips'), where('users', 'array-contains', user.email))),
      ]);
      const payload = {
        exportedAt: new Date().toISOString(),
        profile: profileSnapshot.docs[0]?.data() || {},
        trips: tripsSnapshot.docs.map((item) => ({ id: item.id, ...item.data() })),
      };
      const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }));
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `puratrip-data-${new Date().toISOString().slice(0, 10)}.json`;
      anchor.click();
      URL.revokeObjectURL(url);
      setMessage('Your profile and trip membership data was exported.');
    } catch (err) {
      setError((err as Error).message || 'Could not export your data.');
    } finally {
      setAccountActionBusy(false);
    }
  };

  const handleRevokeSessions = async () => {
    if (!window.confirm('Sign out all other PuraTrip sessions?')) return;
    try {
      setAccountActionBusy(true);
      await httpsCallable(functions, 'revokeMySessions')({});
      await signOut(auth);
      navigate('/login', { replace: true });
    } catch (err) {
      setError((err as Error).message || 'Could not revoke sessions.');
      setAccountActionBusy(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (!window.confirm('Delete your account and remove your membership from trips? This cannot be undone.')) return;
    try {
      setAccountActionBusy(true);
      await httpsCallable(functions, 'deleteMyAccount')({});
      await signOut(auth);
      navigate('/login', { replace: true });
    } catch (err) {
      setError((err as Error).message || 'Could not delete your account.');
      setAccountActionBusy(false);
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

              <Divider />

              <Box>
                <Typography variant="h6" sx={{ mb: 0.5 }}>Notification preferences</Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>Choose which trip activity appears in your in-app, push, and email notifications.</Typography>
                <Stack direction={{ xs: 'column', sm: 'row' }} flexWrap="wrap">
                  {(['chat', 'expenses', 'payments', 'media', 'planner'] as const).map((key) => <FormControlLabel key={key} control={<Switch checked={notificationPreferences[key]} onChange={(event) => setNotificationPreferences((current) => ({ ...current, [key]: event.target.checked }))} />} label={key[0].toUpperCase() + key.slice(1)} />)}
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

              <Divider />

              <Box>
                <Typography variant="h6" sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <AccountBalanceIcon color="primary" /> Settlement Payment Details
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                  Add the details trip members can use when paying you. These are shared with people in your trips.
                </Typography>
                <Stack spacing={1.5}>
                  <TextField label="UPI ID" value={upiId} onChange={(event) => setUpiId(event.target.value)} placeholder="name@upi" fullWidth />
                  <TextField label="Account holder name" value={accountHolderName} onChange={(event) => setAccountHolderName(event.target.value)} fullWidth />
                  <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
                    <TextField label="Bank name" value={bankName} onChange={(event) => setBankName(event.target.value)} fullWidth />
                    <TextField label="IFSC code" value={ifscCode} onChange={(event) => setIfscCode(event.target.value.toUpperCase())} fullWidth />
                  </Stack>
                  <TextField label="Account number" value={accountNumber} onChange={(event) => setAccountNumber(event.target.value)} fullWidth inputProps={{ inputMode: 'numeric' }} />
                </Stack>
              </Box>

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
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ mt: 1.5 }}>
                  <Button variant="outlined" onClick={() => void handleExportData()} disabled={accountActionBusy}>Export My Data</Button>
                  <Button variant="outlined" onClick={() => void handleRevokeSessions()} disabled={accountActionBusy}>Revoke Other Sessions</Button>
                  <Button variant="text" color="error" onClick={() => void handleDeleteAccount()} disabled={accountActionBusy}>Delete Account</Button>
                </Stack>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>Device management currently shows this browser session; revoking sessions signs out other active sessions.</Typography>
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
