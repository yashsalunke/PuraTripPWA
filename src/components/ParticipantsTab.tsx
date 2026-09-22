import React, { useState } from 'react';
import { Typography, Card, CardContent, Avatar, Chip, IconButton, Grow, Box, Button, Stack, Tooltip, TextField, Alert, Autocomplete, createFilterOptions } from '@mui/material';
import { People as PeopleIcon, Delete as DeleteIcon, ExitToApp as LeaveIcon, PersonAdd as PersonAddIcon, Share as ShareIcon } from '@mui/icons-material';
import { auth } from '../firebase/config';
import { formatUserNameEmail } from '../utils/userDisplay';

interface Trip {
  id: string;
  name: string;
  users: string[];
  createdBy: string;
}

interface UserProfile {
  email: string;
  name: string;
  photoURL?: string;
}

interface ParticipantsTabProps {
  trip: Trip;
  users: Record<string, UserProfile>;
  lookupUserEmails: string[];
  getUserName: (email: string) => string;
  onAddParticipant: (contact: string) => Promise<string | void>;
  onInviteMember: () => void;
  onRemoveParticipant: (email: string) => void;
  onLeaveTrip: () => void;
}

const ParticipantsTab: React.FC<ParticipantsTabProps> = ({
  trip,
  users,
  lookupUserEmails,
  getUserName,
  onAddParticipant,
  onInviteMember,
  onRemoveParticipant,
  onLeaveTrip,
}) => {
  const [contacts, setContacts] = useState<string[]>([]);
  const [contactInput, setContactInput] = useState('');
  const [adding, setAdding] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const isCreator = auth.currentUser?.email === trip.createdBy;
  const canAddParticipants = isCreator || Boolean(auth.currentUser?.email && trip.users.includes(auth.currentUser.email));
  const existingMembers = new Set(trip.users.map((email) => email.toLowerCase()));
  const availableUsers = lookupUserEmails
    .filter((email) => users[email])
    .filter((email) => !existingMembers.has(email.toLowerCase()))
    .sort((first, second) => getUserName(first).localeCompare(getUserName(second)) || first.localeCompare(second));

  const handleAdd = async () => {
    if (adding) return;
    setError('');
    setMessage('');

    const contactsToAdd = [...contacts, ...(contactInput.trim() ? [contactInput.trim()] : [])].filter((value, index, list) => value && list.indexOf(value) === index);
    if (!contactsToAdd.length) {
      setError('Enter an email address or mobile number.');
      return;
    }

    try {
      setAdding(true);
      const addedEmails: string[] = [];
      for (const contact of contactsToAdd) {
        const addedEmail = await onAddParticipant(contact);
        if (addedEmail) addedEmails.push(addedEmail);
      }
      if (addedEmails.length) {
        setMessage(`${addedEmails.length} participant${addedEmails.length === 1 ? '' : 's'} added to this trip.`);
        setContacts([]);
        setContactInput('');
      }
    } catch (err) {
      setError((err as Error).message || 'Could not add this participant.');
    } finally {
      setAdding(false);
    }
  };

  return (
    <Box>
      <Box sx={{ mb: { xs: 2, md: 3 } }}>
        <Typography variant="overline" color="primary" sx={{ fontWeight: 800 }}>
          People
        </Typography>
        <Typography variant="h5" sx={{ display: 'flex', alignItems: 'center', gap: 1, fontSize: { xs: '1.35rem', sm: '1.5rem' } }}>
          <PeopleIcon color="primary" />
          Trip Participants ({trip.users.length})
        </Typography>
      </Box>
      {canAddParticipants && (
        <Card sx={{ mb: { xs: 2, md: 3 } }}>
          <CardContent sx={{ p: { xs: 2, md: 2.5 } }}>
            <Stack spacing={1.5}>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}>
                <Typography variant="h6" sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <PersonAddIcon color="primary" />
                  Add Participant
                </Typography>
                <Button variant="outlined" size="small" startIcon={<ShareIcon />} onClick={onInviteMember}>
                  Invite member
                </Button>
              </Box>
              {error && <Alert severity="error">{error}</Alert>}
              {message && <Alert severity="success">{message}</Alert>}
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
                <Autocomplete
                  fullWidth
                  freeSolo
                  openOnFocus
                  autoHighlight
                  disabled={adding}
                  options={availableUsers}
                  multiple
                  value={contacts}
                  inputValue={contactInput}
                  filterOptions={createFilterOptions<string>({
                    stringify: (email) => formatUserNameEmail(email, getUserName),
                  })}
                  onInputChange={(_event, value) => {
                    setContactInput(value);
                    if (error) setError('');
                    if (message) setMessage('');
                  }}
                  onChange={(_event, value) => setContacts(value.filter((item): item is string => typeof item === 'string'))}
                  renderOption={(props, email) => {
                    const { key, ...optionProps } = props;
                    const name = getUserName(email);
                    return (
                      <li key={key} {...optionProps}>
                        <Box sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                          <Typography variant="body2" sx={{ fontWeight: 600 }}>{name}</Typography>
                          {name !== email && <Typography variant="caption" color="text.secondary">{email}</Typography>}
                        </Box>
                      </li>
                    );
                  }}
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      label="Name, email or mobile number"
                      helperText="Search users or enter an email or linked mobile number."
                    />
                  )}
                />
                <Button variant="contained" startIcon={<PersonAddIcon />} onClick={handleAdd} disabled={adding} sx={{ minWidth: 132, height: 56 }}>
                  {adding ? 'Adding...' : 'Add'}
                </Button>
              </Stack>
            </Stack>
          </CardContent>
        </Card>
      )}
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(3, 1fr)' }, gap: { xs: 1.5, md: 2 } }}>
        {trip.users.map((email, index) => (
          <Grow in={true} style={{ transformOrigin: '0 0 0' }} timeout={300 + index * 100} key={email}>
            <Card sx={{ transition: 'transform 160ms ease, box-shadow 160ms ease', '&:hover': { transform: { sm: 'translateY(-2px)' } } }}>
              <CardContent sx={{ p: { xs: 2, md: 2.5 }, display: 'flex', flexDirection: { xs: 'column', sm: 'row' }, alignItems: { xs: 'stretch', sm: 'center' }, justifyContent: 'space-between', gap: { xs: 1.5, md: 2 } }}>
                <Box sx={{ display: 'flex', alignItems: 'center', minWidth: 0, flex: 1 }}>
                  <Avatar src={users[email]?.photoURL} sx={{ mr: 1.5, bgcolor: 'secondary.main', width: { xs: 42, sm: 48 }, height: { xs: 42, sm: 48 } }}>{getUserName(email)[0].toUpperCase()}</Avatar>
                  <Box sx={{ minWidth: 0 }}>
                    <Typography variant="h6" sx={{ fontSize: { xs: '1rem', sm: '1.25rem' }, fontWeight: 600, wordBreak: 'break-word' }}>{getUserName(email)}</Typography>
                    <Typography variant="body2" color="text.secondary" sx={{ wordBreak: 'break-all' }}>{email}</Typography>
                  </Box>
                </Box>
                <Stack direction="row" alignItems="center" justifyContent={{ xs: 'space-between', sm: 'flex-end' }} spacing={1} sx={{ pl: { xs: 5.5, sm: 0 } }}>
                  {email === trip.createdBy ? (
                    <Chip label="Creator" size="small" color="primary" variant="outlined" />
                  ) : null}
                  {auth.currentUser?.email === trip.createdBy && email !== trip.createdBy && (
                    <Tooltip title="Remove participant">
                      <IconButton size="small" color="error" onClick={() => onRemoveParticipant(email)}>
                        <DeleteIcon />
                      </IconButton>
                    </Tooltip>
                  )}
                  {auth.currentUser?.email === email && email !== trip.createdBy && (
                    <Button
                      size="small"
                      variant="outlined"
                      color="error"
                      startIcon={<LeaveIcon />}
                      onClick={onLeaveTrip}
                      sx={{ ml: { sm: 1 } }}
                    >
                      Leave Trip
                    </Button>
                  )}
                </Stack>
              </CardContent>
            </Card>
          </Grow>
        ))}
      </Box>
    </Box>
  );
};

export default ParticipantsTab;
