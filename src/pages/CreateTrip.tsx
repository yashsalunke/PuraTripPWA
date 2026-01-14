// src/pages/CreateTrip.tsx
import React, { useState, useEffect } from 'react';
import { Container, Typography, TextField, Button, Box, Chip, Paper, Avatar } from '@mui/material';
import { Add as AddIcon, Delete as DeleteIcon, GroupAdd as GroupAddIcon, TripOrigin as TripIcon } from '@mui/icons-material';
import { collection, addDoc, onSnapshot } from 'firebase/firestore';
import { db, auth } from '../firebase/config';
import { useNavigate } from 'react-router-dom';
import Header from '../components/Header';

interface User {
  email: string;
  name: string;
}

const CreateTrip: React.FC = () => {
  const [tripName, setTripName] = useState('');
  const [userEmails, setUserEmails] = useState<string[]>([]);
  const [newEmail, setNewEmail] = useState('');
  const [users, setUsers] = useState<Record<string, User>>({});
  const navigate = useNavigate();

  const getUserName = (email: string) => users[email]?.name || email;

  useEffect(() => {
    const unsubscribe = onSnapshot(collection(db, 'users'), (snapshot) => {
      const usersData: Record<string, User> = {};
      snapshot.forEach((doc) => {
        const userData = doc.data();
        if (userData.email) {
          usersData[userData.email] = { email: userData.email, name: userData.name || userData.email };
        }
      });
      setUsers(usersData);
    });
    return unsubscribe;
  }, []);

  const handleAddEmail = () => {
    if (newEmail && !userEmails.includes(newEmail) && newEmail.includes('@')) {
      setUserEmails([...userEmails, newEmail]);
      setNewEmail('');
    }
  };

  const handleRemoveEmail = (email: string) => {
    setUserEmails(userEmails.filter(e => e !== email));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tripName || userEmails.length === 0) return;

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
      });
      navigate('/');
    } catch (error) {
      console.error('Error creating trip:', error);
    }
  };

  return (
    <Box sx={{ flexGrow: 1, backgroundColor: '#f5f5f5', minHeight: '100vh' }}>
      <Header />
      <Container maxWidth="md" sx={{ py: 4 }}>
        <Paper elevation={3} sx={{ p: 4, borderRadius: 2 }}>
          <Box display="flex" alignItems="center" mb={3}>
            <Avatar sx={{ mr: 2, bgcolor: 'primary.main' }}>
              <TripIcon />
            </Avatar>
            <Typography variant="h4" component="h1" sx={{ fontWeight: 'bold' }}>
              Create New Trip
            </Typography>
          </Box>
          <Box component="form" onSubmit={handleSubmit}>
            <TextField
              fullWidth
              label="Trip Name"
              value={tripName}
              onChange={(e) => setTripName(e.target.value)}
              margin="normal"
              required
              variant="outlined"
              sx={{ mb: 3 }}
            />
            <Typography variant="h6" gutterBottom sx={{ display: 'flex', alignItems: 'center' }}>
              <GroupAddIcon sx={{ mr: 1 }} />
              Invite Members
            </Typography>
            <Box sx={{ display: 'flex', gap: 1, mb: 2 }}>
              <TextField
                fullWidth
                label="Email Address"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                variant="outlined"
                type="email"
              />
              <Button
                variant="contained"
                onClick={handleAddEmail}
                startIcon={<AddIcon />}
                sx={{ minWidth: 'auto' }}
              >
                Add
              </Button>
            </Box>
            <Box sx={{ mb: 3 }}>
              {userEmails.map((email) => (
                <Chip
                  key={email}
                  label={getUserName(email)}
                  onDelete={() => handleRemoveEmail(email)}
                  deleteIcon={<DeleteIcon />}
                  sx={{ mr: 1, mb: 1, bgcolor: 'primary.light', color: 'white' }}
                />
              ))}
            </Box>
            <Button
              type="submit"
              variant="contained"
              color="primary"
              fullWidth
              size="large"
              sx={{
                background: 'linear-gradient(45deg, #2196F3 30%, #21CBF3 90%)',
                '&:hover': {
                  background: 'linear-gradient(45deg, #1976D2 30%, #1CB5E0 90%)',
                },
              }}
            >
              Create Trip
            </Button>
          </Box>
        </Paper>
      </Container>
    </Box>
  );
};

export default CreateTrip;