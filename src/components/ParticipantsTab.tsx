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
      <Box sx={{ mb: 3 }}>
        <Typography variant="overline" color="primary" sx={{ fontWeight: 800 }}>
          People
        </Typography>
        <Typography variant="h5" sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <PeopleIcon color="primary" />
          Trip Participants ({trip.users.length})
        </Typography>
      </Box>
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(3, 1fr)' }, gap: 2 }}>
        {trip.users.map((email, index) => (
          <Grow in={true} style={{ transformOrigin: '0 0 0' }} timeout={300 + index * 100} key={email}>
            <Card sx={{ transition: 'transform 160ms ease, box-shadow 160ms ease', '&:hover': { transform: 'translateY(-2px)' } }}>
              <CardContent sx={{ p: 2.5, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', minWidth: 0, flex: 1 }}>
                  <Avatar sx={{ mr: 2, bgcolor: 'secondary.main', width: 48, height: 48 }}>{getUserName(email)[0].toUpperCase()}</Avatar>
                  <Box sx={{ minWidth: 0 }}>
                    <Typography variant="h6" sx={{ fontWeight: 500, wordBreak: 'break-word' }}>{getUserName(email)}</Typography>
                    <Typography variant="body2" color="text.secondary" sx={{ wordBreak: 'break-all' }}>{email}</Typography>
                  </Box>
                </Box>
                <Stack direction="row" alignItems="center" spacing={1}>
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
                      sx={{ ml: 1 }}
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
