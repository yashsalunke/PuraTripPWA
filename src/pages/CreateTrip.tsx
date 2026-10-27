// src/pages/CreateTrip.tsx
import React, { useEffect, useState } from 'react';
import { Container, Typography, TextField, Button, Box, Chip, Card, CardContent, Avatar, Stack, Autocomplete, createFilterOptions } from '@mui/material';
import { Add as AddIcon, Delete as DeleteIcon, GroupAdd as GroupAddIcon, TripOrigin as TripIcon, ArrowBack as ArrowBackIcon } from '@mui/icons-material';
import { collection, doc, getDocs, query, serverTimestamp, setDoc, where } from 'firebase/firestore';
import { db, auth } from '../firebase/config';
import { onAuthStateChanged } from 'firebase/auth';
import { useNavigate } from 'react-router-dom';
import Header from '../components/Header';
import { findUserByPhoneNumber, looksLikePhoneNumber } from '../utils/profile';
import { formatUserNameEmail } from '../utils/userDisplay';
import { runWriteOnce } from '../utils/writeGate';
import { getMemberProfiles } from '../utils/memberProfiles';
import { usePrivacy } from '../contexts/PrivacyContext';

const CreateTrip: React.FC = () => {
  const [tripName, setTripName] = useState('');
  const [userEmails, setUserEmails] = useState<string[]>([]);
  const [newContacts, setNewContacts] = useState<string[]>([]);
  const [contactInput, setContactInput] = useState('');
  const [tripNameError, setTripNameError] = useState('');
  const [emailError, setEmailError] = useState('');
  const [availableUsers, setAvailableUsers] = useState<string[]>([]);
  const [userNames, setUserNames] = useState<Record<string, string>>({});
  const navigate = useNavigate();
  const { profile } = usePrivacy();

  const getUserName = (email: string) => userNames[email.toLowerCase()] || email;

  useEffect(() => {
    return onAuthStateChanged(auth, (user) => {
      const email = user?.email || profile?.email;
      if (!email) return;
      Promise.all([
        getDocs(query(collection(db, 'trips'), where('users', 'array-contains', email))),
        getDocs(query(collection(db, 'trips'), where('users', 'array-contains', email.toLowerCase()))),
      ])
        .then(async ([tripsSnapshot, lowercaseTripsSnapshot]) => {
          const sharedEmails = new Set<string>();
          [...tripsSnapshot.docs, ...lowercaseTripsSnapshot.docs].forEach((trip) => (trip.data().users || []).forEach((member: unknown) => {
            if (typeof member === 'string' && member.toLowerCase() !== email.toLowerCase()) sharedEmails.add(member.toLowerCase());
          }));
          setAvailableUsers(Array.from(sharedEmails));
          if (!sharedEmails.size) return;
          const profiles = await getMemberProfiles(undefined, Array.from(sharedEmails));
          const names: Record<string, string> = {};
          Object.values(profiles).forEach((data) => {
            const profileEmail = String(data.email || '').trim().toLowerCase();
            const name = String(data.name || '').trim();
            if (profileEmail && name) names[profileEmail] = name;
          });
          setUserNames(names);
        })
        .catch((error) => console.error('[PuraTrip Users] Could not load suggestions', error));
    });
  }, [profile?.email]);

  const validateEmail = (email: string): boolean => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  };

  const validateTripName = (name: string): boolean => {
    return name.trim().length >= 2;
  };

  const handleAddContact = async () => {
    setEmailError('');

    const contacts = [...newContacts, ...(contactInput.trim() ? [contactInput.trim()] : [])].filter((value, index, list) => value && list.indexOf(value) === index);

    if (!contacts.length) {
      setEmailError('Email address or mobile number is required');
      return;
    }

    const resolvedEmails: string[] = [];
    for (const contact of contacts) {
      let emailToAdd = contact;

      if (looksLikePhoneNumber(contact) && !validateEmail(contact)) {
        const linkedUser = await findUserByPhoneNumber(contact);

        if (!linkedUser?.email) {
          setEmailError(`This number is not linked to any account: ${contact}`);
          return;
        }

        emailToAdd = linkedUser.email;
      } else if (!validateEmail(contact)) {
        setEmailError(`Please enter a valid email address or linked mobile number: ${contact}`);
        return;
      }
      if ([auth.currentUser?.email, ...userEmails, ...resolvedEmails].filter(Boolean).some((email) => email?.toLowerCase() === emailToAdd.toLowerCase())) {
        setEmailError(`${emailToAdd} is already added.`);
        return;
      }
      resolvedEmails.push(emailToAdd);
    }
    setUserEmails([...userEmails, ...resolvedEmails]);
    setNewContacts([]);
    setContactInput('');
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

    const email = user.email || profile?.email;
    if (!email) { setEmailError('Link an email before creating a trip.'); return; }
    const users = [email, ...userEmails];

    try {
      await runWriteOnce(`create-trip:${user.uid}`, async () => setDoc(doc(db, 'trips', crypto.randomUUID()), {
        name: tripName,
        users,
        createdBy: email,
        photoCount: 0,
        expenseCount: 0,
        totalAmount: 0,
        isActive: true,
        createdAtMillis: Date.now(),
        createdAt: serverTimestamp(),
      }));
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
                <Autocomplete
                  multiple
                  freeSolo
                  fullWidth
                  openOnFocus
                  options={availableUsers}
                  value={newContacts}
                  inputValue={contactInput}
                  getOptionLabel={(email) => getUserName(email)}
                  filterOptions={createFilterOptions<string>({ stringify: (email) => formatUserNameEmail(email, getUserName) })}
                  onInputChange={(_event, value) => {
                    setContactInput(value);
                    if (emailError) setEmailError('');
                  }}
                  onChange={(_event, value) => setNewContacts(value.filter((item): item is string => typeof item === 'string'))}
                  renderOption={(props, email) => {
                    const { key, ...optionProps } = props;
                    return <li key={key} {...optionProps}><Box sx={{ minWidth: 0 }}><Typography variant="body2" sx={{ fontWeight: 600 }}>{getUserName(email)}</Typography>{getUserName(email) !== email && <Typography variant="caption" color="text.secondary">{email}</Typography>}</Box></li>;
                  }}
                  renderInput={(params) => <TextField {...params} label="Names, emails or mobile numbers" error={!!emailError} helperText={emailError || 'Select multiple users or enter multiple contacts.'} />}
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
