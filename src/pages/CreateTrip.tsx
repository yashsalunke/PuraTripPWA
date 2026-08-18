// src/pages/CreateTrip.tsx
import React, { useState, useEffect } from 'react';
import { Container, Typography, TextField, Button, Box, Chip, Card, CardContent, Avatar, Stack } from '@mui/material';
import { Add as AddIcon, Delete as DeleteIcon, GroupAdd as GroupAddIcon, TripOrigin as TripIcon, ArrowBack as ArrowBackIcon } from '@mui/icons-material';
import { collection, addDoc, onSnapshot, serverTimestamp } from 'firebase/firestore';
import { db, auth } from '../firebase/config';
import { useNavigate } from 'react-router-dom';
import Header from '../components/Header';
import { findUserByPhoneNumber, looksLikePhoneNumber } from '../utils/profile';

interface User {
  email: string;
  name: string;
  phoneNumber?: string;
  phoneLinked?: boolean;
}

const CreateTrip: React.FC = () => {
  const [tripName, setTripName] = useState('');
  const [userEmails, setUserEmails] = useState<string[]>([]);
  const [newContact, setNewContact] = useState('');
  const [users, setUsers] = useState<Record<string, User>>({});
  const [tripNameError, setTripNameError] = useState('');
  const [emailError, setEmailError] = useState('');
  const navigate = useNavigate();

  const getUserName = (email: string) => users[email]?.name || email;

  const validateEmail = (email: string): boolean => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  };

  const validateTripName = (name: string): boolean => {
    return name.trim().length >= 2;
  };

  useEffect(() => {
    const unsubscribe = onSnapshot(collection(db, 'users'), (snapshot) => {
      const usersData: Record<string, User> = {};
      snapshot.forEach((doc) => {
        const userData = doc.data();
        if (userData.email) {
          usersData[userData.email] = {
            email: userData.email,
            name: userData.name || userData.email,
            phoneNumber: userData.phoneNumber,
            phoneLinked: userData.phoneLinked,
          };
        }
      });
      setUsers(usersData);
    });
    return unsubscribe;
  }, []);

  const handleAddContact = async () => {
    setEmailError('');

    const contact = newContact.trim();

    if (!contact) {
      setEmailError('Email address or mobile number is required');
      return;
    }

    let emailToAdd = contact;

    if (looksLikePhoneNumber(contact) && !validateEmail(contact)) {
      const linkedUser = await findUserByPhoneNumber(contact);

      if (!linkedUser?.email) {
        setEmailError('This number is not linked to any account.');
        return;
      }

      emailToAdd = linkedUser.email;
    } else if (!validateEmail(contact)) {
      setEmailError('Please enter a valid email address or linked mobile number');
      return;
    }

    if (userEmails.includes(emailToAdd)) {
      setEmailError('This user is already added');
      return;
    }

    setUserEmails([...userEmails, emailToAdd]);
    setNewContact('');
  };

  const handleRemoveEmail = (email: string) => {
    setUserEmails(userEmails.filter(e => e !== email));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTripNameError('');
    setEmailError('');

    if (!validateTripName(tripName)) {
      setTripNameError('Trip name must be at least 2 characters long');
      return;
    }

    const user = auth.currentUser;
    if (!user) return;

    const users = [user.email!, ...userEmails];

    try {
      await addDoc(collection(db, 'trips'), {
        name: tripName,
        users,
        createdBy: user.email,
        photoCount: 0,
        expenseCount: 0,
        totalAmount: 0,
        isActive: true,
        createdAtMillis: Date.now(),
        createdAt: serverTimestamp(),
      });
      navigate('/');
    } catch (error) {
      console.error('Error creating trip: ', error);
    }
  };

  return (
    <Box sx={{ minHeight: '100%', bgcolor: 'background.default' }}>
      <Header />
      <Container maxWidth="md" sx={{ py: { xs: 3, md: 5 } }}>
        <Button startIcon={<ArrowBackIcon />} color="inherit" onClick={() => navigate('/')} sx={{ mb: 2 }}>
          Back to trips
        </Button>

        <Card>
          <CardContent sx={{ p: { xs: 3, md: 4 } }}>
            <Stack direction="row" spacing={2} alignItems="center" sx={{ mb: 3 }}>
              <Avatar sx={{ bgcolor: 'primary.main', width: 56, height: 56 }}>
                <TripIcon />
              </Avatar>
              <Box>
                <Typography variant="overline" color="primary" sx={{ fontWeight: 800 }}>
                  New Trip
                </Typography>
                <Typography variant="h4" component="h1">
                  Create a Trip
                </Typography>
              </Box>
            </Stack>

            <Box component="form" onSubmit={handleSubmit}>
              <TextField
                fullWidth
                label="Trip name"
                value={tripName}
                onChange={(e) => {
                  setTripName(e.target.value);
                  if (tripNameError) setTripNameError('');
                }}
                margin="normal"
                required
                error={!!tripNameError}
                helperText={tripNameError || 'Give your group a clear name, like Goa Weekend or Europe 2026.'}
              />

              <Box sx={{ mt: 3, mb: 2 }}>
                <Typography variant="h6" sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <GroupAddIcon color="primary" />
                  Invite Members
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  Optional for now. You can also share an invite link after the trip is created.
                </Typography>
              </Box>

              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ mb: 2 }}>
                <TextField
                  fullWidth
                  label="Email address or mobile number"
                  value={newContact}
                  onChange={(e) => {
                    setNewContact(e.target.value);
                    if (emailError) setEmailError('');
                  }}
                  error={!!emailError}
                  helperText={emailError || 'Mobile numbers must belong to a verified PuraTrip account.'}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      handleAddContact();
                    }
                  }}
                />
                <Button variant="outlined" onClick={handleAddContact} startIcon={<AddIcon />} sx={{ minWidth: 112, height: 56 }}>
                  Add
                </Button>
              </Stack>

              {userEmails.length > 0 && (
                <Stack direction="row" flexWrap="wrap" gap={1} sx={{ mb: 3 }}>
                  {userEmails.map((email) => (
                    <Chip
                      key={email}
                      label={`${getUserName(email)} (${email})`}
                      onDelete={() => handleRemoveEmail(email)}
                      deleteIcon={<DeleteIcon />}
                      color="primary"
                      variant="outlined"
                    />
                  ))}
                </Stack>
              )}

              <Button type="submit" variant="contained" fullWidth size="large">
                Create Trip
              </Button>
            </Box>
          </CardContent>
        </Card>
      </Container>
    </Box>
  );
};

export default CreateTrip;
