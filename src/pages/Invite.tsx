// src/pages/Invite.tsx
import React, { useEffect, useState } from 'react';
import { Container, Typography, Button, Box, Paper, CircularProgress, Avatar } from '@mui/material';
import { GroupAdd as GroupAddIcon, TravelExplore as TravelIcon, CheckCircle as CheckIcon } from '@mui/icons-material';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { doc, getDoc, updateDoc, arrayUnion } from 'firebase/firestore';
import { createNotification } from '../utils/notificationManager';
import { db, auth } from '../firebase/config';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { formatAuthUserNameEmail } from '../utils/userDisplay';


interface Trip {
  id: string;
  name: string;
  users: string[];
  createdBy: string;
  photoCount: number;
  expenseCount: number;
  totalAmount: number;
  isActive: boolean;
}

const Invite: React.FC = () => {
  const { tripId } = useParams<{ tripId: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const [user, setUser] = useState<User | null>(null);
  const [trip, setTrip] = useState<Trip | null>(null);
  const [loading, setLoading] = useState(true);
  const [joining, setJoining] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!tripId) return;

    const fetchTrip = async () => {
      const tripDoc = await getDoc(doc(db, 'trips', tripId));
      if (tripDoc.exists()) {
        setTrip({ id: tripDoc.id, ...tripDoc.data() } as Trip);
      }
    };

    fetchTrip();
  }, [tripId]);

  useEffect(() => {
    if (!user || !trip) return;

    const joinTrip = async () => {
      setJoining(true);
      if (user.email && !trip.users.includes(user.email)) {
        await updateDoc(doc(db, 'trips', trip.id), {
          users: arrayUnion(user.email!)
        });

        // Notify existing trip members that a new user joined
        try {
          const joinedUser = formatAuthUserNameEmail(user);
          for (const memberEmail of trip.users || []) {
            if (memberEmail !== user.email) {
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
      setTimeout(() => navigate(`/trip/${trip.id}`), 1500); // Small delay for UX
    };

    joinTrip();
  }, [user, trip, navigate]);

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh' }}>
        <CircularProgress size={60} />
      </Box>
    );
  }

  if (!user) {
    return (
      <Box
        sx={{
          height: '100%',
          background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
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
              background: 'rgba(255, 255, 255, 0.95)',
              backdropFilter: 'blur(10px)',
            }}
          >
            <Avatar sx={{ mx: 'auto', mb: 2, bgcolor: 'warning.main', width: 80, height: 80 }}>
              <GroupAddIcon sx={{ fontSize: 40 }} />
            </Avatar>
            <Typography variant="h5" gutterBottom sx={{ fontWeight: 'bold' }}>
              Trip Invitation
            </Typography>
            <Typography variant="body1" gutterBottom sx={{ mb: 3 }}>
              You've been invited to join a trip! Sign in to accept the invitation.
            </Typography>
            <Button
              variant="contained"
              size="large"
              onClick={() => navigate('/login', { state: { from: location.pathname } })}
              sx={{
                py: 1.5,
                px: 4,
                fontSize: '1.1rem',
                background: 'linear-gradient(45deg, #FF9800 30%, #FFB74D 90%)',
                '&:hover': {
                  background: 'linear-gradient(45deg, #F57C00 30%, #FF9800 90%)',
                },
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
        background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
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
            background: 'rgba(255, 255, 255, 0.95)',
            backdropFilter: 'blur(10px)',
          }}
        >
          <Avatar sx={{ mx: 'auto', mb: 2, bgcolor: 'success.main', width: 80, height: 80 }}>
            {joining ? <CheckIcon sx={{ fontSize: 40 }} /> : <TravelIcon sx={{ fontSize: 40 }} />}
          </Avatar>
          <Typography variant="h5" gutterBottom sx={{ fontWeight: 'bold' }}>
            {joining ? 'Welcome to the Trip!' : 'Joining Trip...'}
          </Typography>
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
