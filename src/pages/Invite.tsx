// src/pages/Invite.tsx
import React, { useEffect, useState } from 'react';
import { Container, Typography, Button, Box, Paper, CircularProgress, Avatar, Alert, Chip, Stack } from '@mui/material';
import { GroupAdd as GroupAddIcon, TravelExplore as TravelIcon, CheckCircle as CheckIcon } from '@mui/icons-material';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { doc, getDoc, updateDoc, arrayUnion } from 'firebase/firestore';
import { createNotification } from '../utils/notificationManager';
import { db, auth } from '../firebase/config';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { formatAuthUserNameEmail } from '../utils/userDisplay';
import PageLoadingSkeleton from '../components/PageLoadingSkeleton';
import { httpsCallable } from 'firebase/functions';
import { functions } from '../firebase/config';
import { usePrivacy } from '../contexts/PrivacyContext';


interface Trip {
  id: string;
  name: string;
  users: string[];
  createdBy: string;
  photoCount: number;
  expenseCount: number;
  totalAmount: number;
  isActive: boolean;
  startDate?: string;
  endDate?: string;
  organiserName?: string;
}

const Invite: React.FC = () => {
  const { profile } = usePrivacy();
  const { tripId } = useParams<{ tripId: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const [user, setUser] = useState<User | null>(null);
  const [trip, setTrip] = useState<Trip | null>(null);
  const [loading, setLoading] = useState(true);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!tripId || !user) return;

    const fetchTrip = async () => {
      try {
        const preview = await httpsCallable<{ tripId: string }, { trip: Trip }>(functions, 'getTripInvitePreview')({ tripId });
        {
          const data = preview.data.trip;
          if (data.isActive === false) setError('This trip is no longer accepting members. Ask the organiser to reopen it or send another invite.');
          else setTrip(data);
        }
      } catch (error) {
        console.error('[PuraTrip Invite] Invite read failed', error);
        const code = (error as { code?: string }).code;
        setError(code === 'permission-denied'
          ? 'This invite cannot be read. The trip may be closed or the deployed Firestore rules may be outdated.'
          : 'We could not load this invite. Check your connection and try again.');
      }
    };

    fetchTrip();
  }, [tripId, user]);

  useEffect(() => {
    if (!user || !trip || error) return;

    const joinTrip = async () => {
      setJoining(true);
      try {
        const effectiveEmail = user.email || profile?.email;
        if (!effectiveEmail) { setError('Your account needs an email address before you can join this trip.'); setJoining(false); return; }
        if (!trip.users.some((email) => email.toLowerCase() === effectiveEmail.toLowerCase())) {
          await updateDoc(doc(db, 'trips', trip.id), {
            users: arrayUnion(effectiveEmail)
          });

        // Notify existing trip members that a new user joined
        try {
          const joinedUser = formatAuthUserNameEmail(user);
          const joinedTrip = await getDoc(doc(db, 'trips', trip.id));
          for (const memberEmail of joinedTrip.data()?.users || []) {
            if (memberEmail !== effectiveEmail) {
              await createNotification(
                memberEmail,
                trip.id,
                'user_joined_trip',
                'New Member Joined',
                `${joinedUser} joined ${trip.name}`
              );
            }
          }
        } catch (err) {
          console.error('Failed to create join notifications', err);
        }
        }
        setTimeout(() => navigate(`/trip/${trip.id}`), 900);
      } catch (error) {
        console.error('[PuraTrip Invite] Join failed', error);
        const code = (error as { code?: string }).code;
        setError(code === 'permission-denied'
          ? 'You are signed in, but this trip cannot be joined. The trip may be closed or deployed Firestore rules may be outdated.'
          : 'We could not join this trip. Please try again.');
        setJoining(false);
      }
    };

    joinTrip();
  }, [user, trip, navigate, profile?.email]);

  if (loading) {
    return (
      <PageLoadingSkeleton />
    );
  }

  const preview = trip && (
    <Stack spacing={1} sx={{ mb: 3, textAlign: 'left' }}>
      <Typography variant="h5" sx={{ fontWeight: 800 }}>{trip.name}</Typography>
      <Typography color="text.secondary">Organised by {trip.organiserName || trip.createdBy || 'your trip organiser'}</Typography>
      {(trip.startDate || trip.endDate) && <Chip size="small" label={`${trip.startDate || 'Start date'}${trip.endDate ? ` → ${trip.endDate}` : ''}`} sx={{ alignSelf: 'flex-start' }} />}
      <Typography variant="body2" color="text.secondary">You’ll be able to view plans, coordinate with the group, record shared expenses, and access trip files.</Typography>
    </Stack>
  );

  if (error && !trip) {
    return <Container maxWidth="sm" sx={{ py: 8 }}><Paper sx={{ p: 4, textAlign: 'center' }}><Avatar sx={{ mx: 'auto', mb: 2, bgcolor: 'error.main' }}><GroupAddIcon /></Avatar><Typography variant="h5" gutterBottom>Invite unavailable</Typography><Alert severity="error" sx={{ mb: 2, textAlign: 'left' }}>{error}</Alert><Button variant="contained" onClick={() => navigate(user ? '/' : '/login')}>{user ? 'Go to my trips' : 'Go to sign in'}</Button></Paper></Container>;
  }

  if (!user) {
    return (
      <Box
        sx={{
          height: '100%',
          bgcolor: 'background.default',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          p: 2,
        }}
      >
        <Container maxWidth="sm">
          <Paper
            elevation={10}
            sx={{
              p: 4,
              borderRadius: 3,
              textAlign: 'center',
              bgcolor: 'background.paper',
              color: 'text.primary',
              border: 1,
              borderColor: 'divider',
            }}
          >
            <Avatar sx={{ mx: 'auto', mb: 2, bgcolor: 'warning.main', width: 80, height: 80 }}>
              <GroupAddIcon sx={{ fontSize: 40 }} />
            </Avatar>
            <Typography variant="h5" gutterBottom sx={{ fontWeight: 'bold' }}>
              Trip Invitation
            </Typography>
            {preview}
            <Typography variant="body1" gutterBottom sx={{ mb: 3 }}>Sign in to accept this invitation.</Typography>
            <Button
              variant="contained"
              color="warning"
              size="large"
              onClick={() => navigate('/login', { state: { from: location.pathname } })}
              sx={{
                py: 1.5,
                px: 4,
                fontSize: '1.1rem',
              }}
            >
              Sign In to Join
            </Button>
          </Paper>
        </Container>
      </Box>
    );
  }

  return (
    <Box
      sx={{
        height: '100%',
        bgcolor: 'background.default',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        p: 2,
      }}
    >
      <Container maxWidth="sm">
        <Paper
          elevation={10}
          sx={{
            p: 4,
            borderRadius: 3,
            textAlign: 'center',
            bgcolor: 'background.paper',
            color: 'text.primary',
            border: 1,
            borderColor: 'divider',
          }}
        >
          <Avatar sx={{ mx: 'auto', mb: 2, bgcolor: 'success.main', width: 80, height: 80 }}>
            {joining ? <CheckIcon sx={{ fontSize: 40 }} /> : <TravelIcon sx={{ fontSize: 40 }} />}
          </Avatar>
          <Typography variant="h5" gutterBottom sx={{ fontWeight: 'bold' }}>
            {joining ? 'Welcome to the Trip!' : 'Joining Trip...'}
          </Typography>
          {!joining && preview}
          {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
          <Typography variant="body1" gutterBottom sx={{ mb: 3 }}>
            {joining ? `You've successfully joined "${trip?.name}". Redirecting...` : 'Please wait while we add you to the trip.'}
          </Typography>
          {joining && <CircularProgress size={40} sx={{ mt: 2 }} />}
        </Paper>
      </Container>
      
    </Box>
  );
};

export default Invite;
