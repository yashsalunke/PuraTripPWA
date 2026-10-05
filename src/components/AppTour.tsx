import React from 'react';
import { Avatar, Box, Button, Card, Chip, Dialog, DialogActions, DialogContent, DialogTitle, MobileStepper, Stack, Typography } from '@mui/material';
import { HelpOutline } from '@mui/icons-material';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from '../firebase/config';

// Fixed one-time rollout key for this release. Do not bump automatically on future releases.
const TOUR_VERSION = 'puratrip-tour-2026-10-05';
const mockupSx = { borderRadius: 2, p: 1.5, bgcolor: '#111821', color: '#F2F5F9', border: '1px solid #344154', textAlign: 'left' };
const TourVisual: React.FC<{ step: number }> = ({ step }) => {
  if (step === 0) return <Box sx={{ ...mockupSx, background: 'linear-gradient(145deg,#172B49,#123F4A)' }}><Stack direction="row" alignItems="center" spacing={1}><Avatar sx={{ bgcolor: '#7BA7FF', color: '#07111F' }}>PT</Avatar><Box><Typography fontWeight={800}>PuraTrip</Typography><Typography variant="caption">Everything for the journey</Typography></Box></Stack><Typography sx={{ mt: 2, fontSize: '1.25rem', fontWeight: 800 }}>Your trips, together.</Typography><Typography variant="body2" sx={{ mt: .5, color: '#C7D5E8' }}>Plan, settle, share, and stay in sync.</Typography></Box>;
  if (step === 1) return <Box sx={mockupSx}><Typography variant="caption" color="#7BA7FF" fontWeight={800}>DASHBOARD</Typography><Typography variant="h6" fontWeight={800}>Your Trips</Typography><Stack direction="row" spacing={1} sx={{ mt: 1 }}><Card sx={{ flex: 1, p: 1, bgcolor: '#1A2230', color: 'inherit' }}><Typography fontWeight={700}>Goa Weekend</Typography><Typography variant="caption">5 members</Typography><Chip size="small" label="Open trip" sx={{ mt: 1, height: 22 }} /></Card><Card sx={{ flex: 1, p: 1, bgcolor: '#1A2230', color: 'inherit' }}><Typography fontWeight={700}>Kyoto Plan</Typography><Typography variant="caption">3 members</Typography><Chip size="small" label="Settled" sx={{ mt: 1, height: 22 }} /></Card></Stack></Box>;
  if (step === 2) return <Box sx={mockupSx}><Stack direction="row" spacing={1} sx={{ mb: 1 }}><Chip size="small" label="Dashboard" color="primary" /><Chip size="small" label="Finances" variant="outlined" /><Chip size="small" label="Plan" variant="outlined" /></Stack><Typography fontWeight={800}>Plan the trip together</Typography><Stack spacing={.75} sx={{ mt: 1 }}><Typography variant="body2">▣ Itinerary · places and times</Typography><Typography variant="body2">✓ Checklist · shared responsibilities</Typography><Typography variant="body2">▤ Documents · tickets and bookings</Typography><Typography variant="body2">☷ Decisions · vote as a group</Typography></Stack></Box>;
  if (step === 3) return <Box sx={{ ...mockupSx, background: 'linear-gradient(145deg,#163049,#145363)' }}><Typography variant="caption" fontWeight={800}>FINANCE SUMMARY</Typography><Typography variant="h6" fontWeight={800}>You get ₹420</Typography><Typography variant="body2">Receive from: Taylor ₹180, Jordan ₹240</Typography><Stack direction="row" spacing={1} sx={{ mt: 1 }}><Chip size="small" label="Add expense" sx={{ bgcolor: '#7BA7FF', color: '#07111F' }} /><Chip size="small" label="Open finances" sx={{ bgcolor: '#5ED6C6', color: '#031816' }} /></Stack></Box>;
  return <Box sx={mockupSx}><Stack direction="row" spacing={1} alignItems="center"><Avatar sx={{ bgcolor: '#5ED6C6', color: '#031816' }}>A</Avatar><Box><Typography fontWeight={800}>Alex Morgan</Typography><Typography variant="caption">alex@example.com</Typography></Box></Stack><DividerLine /><Typography variant="body2">Help Center</Typography><Typography variant="body2" sx={{ mt: 1 }}>Account and privacy</Typography><Typography variant="body2" sx={{ mt: 1 }}>Notifications</Typography></Box>;
};
const DividerLine = () => <Box sx={{ borderTop: '1px solid #344154', my: 1.25 }} />;
const steps = [
  { title: 'Welcome to PuraTrip', text: 'Keep your group plans, money, memories, and updates together in one trip workspace.' },
  { title: 'Start with a trip', text: 'Create a trip or join one from an invite. Add the people travelling with you so everyone sees the same workspace.' },
  { title: 'Plan together', text: 'Use Plan and More inside a trip for itinerary, checklist, documents, media, chat, locations, and group decisions.' },
  { title: 'Track shared money', text: 'Add expenses, choose who shared them, record payments, and use Finances to see exactly who owes or receives money.' },
  { title: 'You are in control', text: 'Update your account from the profile menu. Need an answer later? Open Help Center from the account menu or the footer.' },
];

interface AppTourProps { forceOpen?: boolean; onClose?: () => void; }

const AppTour: React.FC<AppTourProps> = ({ forceOpen = false, onClose }) => {
  const [open, setOpen] = React.useState(forceOpen);
  const [step, setStep] = React.useState(0);
  const [userKey, setUserKey] = React.useState('');

  React.useEffect(() => onAuthStateChanged(auth, (user) => {
    const key = user?.uid || '';
    setUserKey(key);
    if (key && window.localStorage.getItem(`puratrip-tour-${key}`) !== TOUR_VERSION) setOpen(true);
  }), []);

  React.useEffect(() => { if (forceOpen) { setStep(0); setOpen(true); } }, [forceOpen]);

  const close = () => {
    if (userKey) window.localStorage.setItem(`puratrip-tour-${userKey}`, TOUR_VERSION);
    setOpen(false);
    onClose?.();
  };

  const current = steps[step];
  return <Dialog open={open} onClose={close} fullWidth maxWidth="xs" aria-labelledby="app-tour-title">
    <DialogTitle id="app-tour-title">{current.title}</DialogTitle>
    <DialogContent sx={{ textAlign: 'center', pt: 1 }}>
      <TourVisual step={step} />
      <Typography sx={{ mt: 2 }}>{current.text}</Typography>
      <MobileStepper variant="dots" steps={steps.length} position="static" activeStep={step} sx={{ justifyContent: 'center', bgcolor: 'transparent', mt: 1 }} nextButton={null} backButton={null} />
    </DialogContent>
    <DialogActions sx={{ px: 3, pb: 2, justifyContent: 'space-between' }}>
      <Button onClick={close} color="inherit">Skip</Button>
      {step < steps.length - 1 ? <Button variant="contained" onClick={() => setStep((value) => value + 1)}>Next</Button> : <Button variant="contained" onClick={close} startIcon={<HelpOutline />}>Finish</Button>}
    </DialogActions>
  </Dialog>;
};

export default AppTour;
