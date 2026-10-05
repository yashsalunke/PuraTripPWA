import React from 'react';
import {
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Container,
  Divider,
  List,
  ListItem,
  ListItemIcon,
  ListItemText,
  Stack,
  Typography,
} from '@mui/material';
import {
  AccountCircle as AccountIcon,
  CloudUpload as UploadIcon,
  ContactMail as ContactMailIcon,
  Email as EmailIcon,
  Groups as GroupsIcon,
  HelpOutline as HelpIcon,
  InstallMobile as InstallIcon,
  Notifications as NotificationsIcon,
  PhoneIphone as PhoneIcon,
  ReceiptLong as ExpenseIcon,
  TravelExplore as TravelIcon,
  Web as WebIcon,
  ExpandMore as ExpandMoreIcon,
} from '@mui/icons-material';
import { Accordion, AccordionDetails, AccordionSummary } from '@mui/material';
import Header from '../components/Header';
import AppTour from '../components/AppTour';
import PageBottomAd from '../components/PageBottomAd';
import { AD_SLOTS } from '../config/ads';

const supportEmail = 'puratripapp@gmail.com';
const appUrl = 'https://puratrip.web.app/';

const helpTopics = [
  {
    icon: <AccountIcon color="primary" />,
    title: 'Account and login',
    description: 'Sign in securely with Google. Existing users who linked a verified mobile number can also use OTP login.',
  },
  {
    icon: <PhoneIcon color="primary" />,
    title: 'Mobile number linking',
    description: 'Verify your phone number from Profile so others can add you to trips using your linked mobile number.',
  },
  {
    icon: <TravelIcon color="primary" />,
    title: 'Trips and invites',
    description: 'Create a trip, invite members, join using invite links, and keep the group workspace organized.',
  },
  {
    icon: <ExpenseIcon color="primary" />,
    title: 'Expenses and settlements',
    description: 'Add shared expenses, split costs across selected members, record payments, and review balances.',
  },
  {
    icon: <UploadIcon color="primary" />,
    title: 'Media uploads',
    description: 'Upload trip photos, videos, and files so memories stay connected to the trip.',
  },
  {
    icon: <NotificationsIcon color="primary" />,
    title: 'Notifications',
    description: 'Receive updates for trip activity, expenses, payments, chat, media uploads, and member changes.',
  },
];

const requestChecklist = [
  'Your PuraTrip account email address',
  'A clear description of the issue or question',
  'Trip name or invite link, if the issue is related to a specific trip',
  'Device type, operating system, and browser',
  'Screenshots or screen recording if something looks wrong',
  'Steps to reproduce the issue',
];

const howTo = [
  ['How do I create or join a trip?', 'From Home, choose Create a trip to start a workspace. To join an existing trip, open the invite link shared by a trip member and sign in.'],
  ['How do I add an expense?', 'Open a trip, choose Finances, then Add expense. Enter what was paid, who paid, and who shared it. Finances will show your personal balance and suggested payments.'],
  ['How do I record a payment?', 'Open Finances and choose Add payment. Select the person paid, enter the amount and method, then save it so the group balance stays current.'],
  ['Where are trip tools on mobile?', 'Inside a trip, Dashboard and Finances are always available at the bottom. Plan and More open grouped tools; choose a child item to navigate.'],
  ['How do I change my name or phone number?', 'Open the account menu, choose Account, then update your profile. Verify a mobile number if other people should be able to add you by phone.'],
  ['How do I install PuraTrip?', 'Use your browser’s Add to Home screen or Install app option when it appears. PuraTrip works as a Progressive Web App on modern browsers.'],
];

const Support: React.FC = () => {
  const [tourOpen, setTourOpen] = React.useState(false);
  const handleEmailClick = () => {
    window.location.href = `mailto:${supportEmail}?subject=PuraTrip Support Request`;
  };

  return (
    <Box sx={{ minHeight: '100vh', bgcolor: 'background.default' }}>
      <Header />
      <Container maxWidth="lg" sx={{ py: { xs: 3, md: 5 }, px: { xs: 1.5, sm: 3 } }}>
        <Box sx={{ textAlign: 'center', mb: { xs: 3, md: 4 } }}>
          <Typography variant="overline" color="primary" sx={{ fontWeight: 800 }}>
            Help Center
          </Typography>
          <Typography variant="h3" component="h1" gutterBottom sx={{ fontSize: { xs: '2rem', md: '3rem' } }}>
            PuraTrip Support
          </Typography>
          <Typography variant="h6" color="text.secondary" sx={{ maxWidth: 760, mx: 'auto' }}>
            Get help with trip planning, shared expenses, mobile verification, media uploads, notifications, and account access.
          </Typography>
          <Button sx={{ mt: 2 }} variant="outlined" startIcon={<HelpIcon />} onClick={() => setTourOpen(true)}>Take the app tour again</Button>
        </Box>

        <Card sx={{ mb: 3 }}>
          <CardContent sx={{ p: { xs: 2, md: 3 } }}>
            <Typography variant="h5" component="h2" sx={{ mb: 1 }}>How to use PuraTrip</Typography>
            <Typography color="text.secondary" sx={{ mb: 2 }}>Quick answers for the things users ask most often.</Typography>
            {howTo.map(([question, answer]) => <Accordion key={question} disableGutters elevation={0} sx={{ borderTop: 1, borderColor: 'divider', '&:before': { display: 'none' } }}>
              <AccordionSummary expandIcon={<ExpandMoreIcon />}><Typography fontWeight={700}>{question}</Typography></AccordionSummary>
              <AccordionDetails><Typography color="text.secondary">{answer}</Typography></AccordionDetails>
            </Accordion>)}
          </CardContent>
        </Card>

        <Card sx={{ mb: 3 }}>
          <CardContent sx={{ p: { xs: 3, md: 4 } }}>
            <Stack direction={{ xs: 'column', md: 'row' }} spacing={3} alignItems={{ xs: 'stretch', md: 'center' }} justifyContent="space-between">
              <Box>
                <Typography variant="h5" component="h2" sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
                  <ContactMailIcon color="primary" />
                  Contact Support
                </Typography>
                <Typography color="text.secondary" sx={{ maxWidth: 720 }}>
                  If something is not working as expected or you need help with your account, send a support request and include the details below.
                </Typography>
              </Box>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
                <Button variant="contained" size="large" startIcon={<EmailIcon />} onClick={handleEmailClick}>
                  Email Support
                </Button>
                <Button variant="outlined" size="large" startIcon={<WebIcon />} href={appUrl} target="_blank" rel="noopener noreferrer">
                  Open App
                </Button>
              </Stack>
            </Stack>

            <Divider sx={{ my: 3 }} />

            <Typography variant="h6" gutterBottom>
              Include these details
            </Typography>
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(2, minmax(0, 1fr))' }, gap: 1 }}>
              {requestChecklist.map((item) => (
                <Stack key={item} direction="row" spacing={1.25} alignItems="center">
                  <HelpIcon color="primary" fontSize="small" />
                  <Typography variant="body2">{item}</Typography>
                </Stack>
              ))}
            </Box>
          </CardContent>
        </Card>

        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(2, minmax(0, 1fr))' }, gap: 3, mb: 3 }}>
          {helpTopics.map((topic) => (
            <Card key={topic.title} sx={{ height: '100%' }}>
              <CardContent sx={{ p: { xs: 2.5, md: 3 } }}>
                <Stack direction="row" spacing={1.5} alignItems="flex-start">
                  <Box sx={{ mt: 0.25 }}>{topic.icon}</Box>
                  <Box>
                    <Typography variant="h6" component="h2">
                      {topic.title}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      {topic.description}
                    </Typography>
                  </Box>
                </Stack>
              </CardContent>
            </Card>
          ))}
        </Box>

        <Card>
          <CardContent sx={{ p: { xs: 3, md: 4 } }}>
            <Typography variant="h5" component="h2" sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
              <GroupsIcon color="primary" />
              About PuraTrip
            </Typography>
            <Typography paragraph>
              PuraTrip is a Progressive Web App that keeps group travel plans, money, memories, and updates together. Groups can build
              itineraries, coordinate decisions and checklists, split expenses, record settlements, share media and documents, use trip chat,
              and get timely notifications from one shared workspace.
            </Typography>

            <Typography variant="h6" gutterBottom>
              App details
            </Typography>
            <Stack direction="row" flexWrap="wrap" gap={1} sx={{ mb: 3 }}>
              <Chip icon={<InstallIcon />} label="Installable PWA" />
              <Chip label="React" />
              <Chip label="TypeScript" />
              <Chip label="Material UI" />
              <Chip label="Firebase" />
              <Chip label="Mobile OTP verification" />
              <Chip label="Trip Assistant" />
              <Chip label="Offline-ready planning" />
              <Chip label="Read-only archived trips" />
            </Stack>

            <Divider sx={{ my: 2 }} />

            <List dense disablePadding>
              <ListItem disableGutters>
                <ListItemIcon>
                  <WebIcon color="primary" />
                </ListItemIcon>
                <ListItemText primary="App link" secondary={appUrl} />
              </ListItem>
              <ListItem disableGutters>
                <ListItemIcon>
                  <EmailIcon color="primary" />
                </ListItemIcon>
                <ListItemText primary="Support email" secondary={supportEmail} />
              </ListItem>
              <ListItem disableGutters>
                <ListItemIcon>
                  <InstallIcon color="primary" />
                </ListItemIcon>
                <ListItemText primary="Platform" secondary="Progressive Web App for modern mobile and desktop browsers" />
              </ListItem>
            </List>
          </CardContent>
        </Card>
        <PageBottomAd adSlot={AD_SLOTS.supportBottom} />
      </Container>
      <AppTour forceOpen={tourOpen} onClose={() => setTourOpen(false)} />
    </Box>
  );
};

export default Support;
