import React from 'react';
import { Typography, Card, CardContent, Avatar, Chip, IconButton, Grow, Box, Button, Stack, Tooltip } from '@mui/material';
import { People as PeopleIcon, Delete as DeleteIcon, ExitToApp as LeaveIcon } from '@mui/icons-material';
import { auth } from '../firebase/config';

interface Trip {
  id: string;
  name: string;
  users: string[];
  createdBy: string;
}

interface ParticipantsTabProps {
  trip: Trip;
  getUserName: (email: string) => string;
  onRemoveParticipant: (email: string) => void;
  onLeaveTrip: () => void;
}

const ParticipantsTab: React.FC<ParticipantsTabProps> = ({
  trip,
  getUserName,
  onRemoveParticipant,
  onLeaveTrip,
}) => {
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
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(3, 1fr)' }, gap: { xs: 1.5, md: 2 } }}>
        {trip.users.map((email, index) => (
          <Grow in={true} style={{ transformOrigin: '0 0 0' }} timeout={300 + index * 100} key={email}>
            <Card sx={{ transition: 'transform 160ms ease, box-shadow 160ms ease', '&:hover': { transform: { sm: 'translateY(-2px)' } } }}>
              <CardContent sx={{ p: { xs: 2, md: 2.5 }, display: 'flex', flexDirection: { xs: 'column', sm: 'row' }, alignItems: { xs: 'stretch', sm: 'center' }, justifyContent: 'space-between', gap: { xs: 1.5, md: 2 } }}>
                <Box sx={{ display: 'flex', alignItems: 'center', minWidth: 0, flex: 1 }}>
                  <Avatar sx={{ mr: 1.5, bgcolor: 'secondary.main', width: { xs: 42, sm: 48 }, height: { xs: 42, sm: 48 } }}>{getUserName(email)[0].toUpperCase()}</Avatar>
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
