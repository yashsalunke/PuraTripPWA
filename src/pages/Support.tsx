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
import AndroidDownload from '../components/AndroidDownload';
import Header from '../components/Header';
import { Link } from '@mui/material';
import AppTour from '../components/AppTour';
import PageBottomAd from '../components/PageBottomAd';
import { AD_SLOTS } from '../config/ads';
import { PRIVACY_EMAIL, PRIVACY_OPERATOR } from '../config/privacy';
import { PRIVACY_DOCUMENT_UPDATED } from '../config/privacyNotice';

const supportEmail = PRIVACY_EMAIL;
const appUrl = 'https://puratrip.web.app/';

const helpTopics = [
  {
    icon: <AccountIcon color="primary" />,
    title: 'Account and login',
    description: 'PuraTrip is for adults aged 18 and over. Sign in with Google or use OTP for an already-linked number, then complete the current age and privacy choices.',
  },
  {
    icon: <PhoneIcon color="primary" />,
    title: 'Mobile number linking',
    description: 'Verify your number for OTP login. Separately enable phone discovery in Account if you want people who know your number to find and add you.',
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
    description: 'Choose trip push and email updates in Privacy choices, then adjust topics from Profile. Product announcements have a separate opt-in.',
  },
];

const requestChecklist = [
  'Your PuraTrip account email address',
  'A clear description of the issue or question',
  'Trip name, only if needed; share an invite link privately only when support asks for it',
  'Device type, operating system, and browser',
  'Screenshots with unrelated names, messages, phone numbers and payment details hidden',
  'Steps to reproduce the issue',
];

const howTo = [
  ['How do I create or join a trip?', 'From Home, choose Create a trip to start a workspace. To join an existing trip, open the invite link shared by a trip member and sign in.'],
  ['How do I add an expense?', 'Open a trip, choose Finances, then Add expense. Enter what was paid, who paid, and who shared it. Finances will show your personal balance and suggested payments.'],
  ['How do I record a payment?', 'Open Expenses & payments and choose Record payment. Use this only after money has moved between two people; use Add expense for a trip cost.'],
  ['Where are trip tools on mobile?', 'Inside a trip, Dashboard and Finances are always available at the bottom. Plan and More open grouped tools; choose a child item to navigate.'],
  ['How do I change my name or phone number?', 'Open the account menu, choose Account, then update your profile. Verify a mobile number for OTP login. Turn on phone discovery separately if people who know your number should be able to find and add you.'],
  ['Why am I being asked to confirm my age again?', 'PuraTrip is for people aged 18 and over. New and existing users must complete the current age and privacy-notice checks before opening trips. Your declared birth date is checked but not saved. If you are under 18 with an existing account, contact privacy support for help accessing or deleting your data.'],
  ['How do I change or withdraw consent?', 'Open Privacy choices from the footer or Account and privacy. Optional analytics, trip push/email and product announcements can be changed there. Withdrawing account and trip consent stops trip access; privacy requests and export remain available.'],
  ['What does Export my data include?', 'It downloads your available account, consent and shared-trip records. Download original files separately from their trips. For provider records, former trips or personal information in free text, submit an access request. Temporary export access expires after 24 hours.'],
  ['How do I delete my account?', 'Open Privacy choices and choose Request account deletion. If asked for a recent sign-in, sign out and sign in again. Access stops when the request is accepted; cleanup continues afterward. Unsettled balances do not block a request, but deletion does not cancel debts. Shared financial values can remain with anonymous references, and restricted records may remain for one year.'],
  ['How do I make a privacy request or grievance?', 'Use Privacy choices to submit and follow a request, or email puratripapp@gmail.com if you cannot sign in. We aim to respond within 30 days and resolve grievances within 90 days. You can request language assistance or nominate a representative through the same contact. Never send passwords or OTPs.'],
  ['How do I install PuraTrip?', 'On Android, use the Google Play link above. To install the web app, choose Add to Home screen or Install app in a supported browser. Use the same account on each device.'],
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
          <Typography variant="overline" color="primary">
            Help center
          </Typography>
          <Typography variant="h3" component="h1" gutterBottom sx={{ fontSize: { xs: '2rem', md: '3rem' } }}>
            PuraTrip support
          </Typography>
          <Typography variant="h6" color="text.secondary" sx={{ maxWidth: 760, mx: 'auto' }}>
            Get help with trip planning, shared expenses, mobile verification, media uploads, notifications, and account access.
          </Typography>
          <Button sx={{ mt: 2 }} variant="outlined" startIcon={<HelpIcon />} onClick={() => setTourOpen(true)}>Take the app tour again</Button>
          <Typography sx={{ mt: 2 }}>Privacy and grievances: {PRIVACY_OPERATOR} · <Link href={`mailto:${supportEmail}`}>{supportEmail}</Link>. <Link href="/privacy-choices">Manage consent and data requests</Link>.</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>Last updated: {PRIVACY_DOCUMENT_UPDATED}. Read the <Link href="/privacy-policy">Privacy Policy</Link> and <Link href="/terms-of-service">Terms of Service</Link>.</Typography>
        </Box>

        <Box sx={{ mb: 3 }}><AndroidDownload compact /></Box>
        <Card sx={{ mb: 3 }}>
          <CardContent sx={{ p: { xs: 2, md: 3 } }}>
            <Typography variant="h5" component="h2" sx={{ mb: 1 }}>How to use PuraTrip</Typography>
            <Typography color="text.secondary" sx={{ mb: 2 }}>Quick answers for the things users ask most often.</Typography>
            {howTo.map(([question, answer]) => <Accordion key={question} disableGutters elevation={0} sx={{ borderTop: 1, borderColor: 'divider', '&:before': { display: 'none' } }}>
              <AccordionSummary expandIcon={<ExpandMoreIcon />}><Typography fontWeight={600}>{question}</Typography></AccordionSummary>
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
                  Contact support
                </Typography>
                <Typography color="text.secondary" sx={{ maxWidth: 720 }}>
                  If something is not working as expected or you need help with your account, send a support request and include the details below.
                </Typography>
              </Box>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
                <Button variant="contained" size="large" startIcon={<EmailIcon />} onClick={handleEmailClick}>
                  Email support
                </Button>
                <Button variant="outlined" size="large" startIcon={<WebIcon />} href={appUrl} target="_blank" rel="noopener noreferrer">
                  Open app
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

        <Card sx={{ mb: 3 }}>
          <CardContent sx={{ p: { xs: 2, md: 3 } }}>
            <Typography variant="h5" component="h2">Help by topic</Typography>
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(2, minmax(0, 1fr))' }, mt: 1.5, borderTop: 1, borderColor: 'divider' }}>
              {helpTopics.map((topic, index) => (
                <Stack key={topic.title} direction="row" spacing={1.5} alignItems="flex-start" sx={{ py: 2, px: { xs: 0, md: 2 }, borderBottom: 1, borderColor: 'divider', borderLeft: { xs: 0, md: index % 2 === 1 ? 1 : 0 } }}>
                  <Box sx={{ mt: 0.25, color: 'primary.main' }}>{topic.icon}</Box>
                  <Box>
                    <Typography variant="h6" component="h3">{topic.title}</Typography>
                    <Typography variant="body2" color="text.secondary">{topic.description}</Typography>
                  </Box>
                </Stack>
              ))}
            </Box>
          </CardContent>
        </Card>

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
              <Chip label="For adults 18+" />
              <Chip label="Privacy choices" />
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
