import React from 'react';
import {
  Box,
  Card,
  CardContent,
  Container,
  Divider,
  Link,
  List,
  ListItem,
  ListItemText,
  Typography,
} from '@mui/material';
import { PrivacyTip as PrivacyIcon } from '@mui/icons-material';
import Header from '../components/Header';

const sections = [
  {
    title: '1. Information We Collect',
    body: [
      'Account information such as your name, email address, and profile photo when you sign in with Google.',
      'Trip information such as trip names, participants, plans, expenses, payments, chats, uploaded media, and invitations.',
      'Notification information such as device notification tokens, notification preferences, and delivery status.',
      'Technical information such as device type, browser, operating system, approximate usage activity, and error logs needed to keep the app reliable.',
    ],
  },
  {
    title: '2. How We Use Information',
    body: [
      'To create and manage your account and trips.',
      'To show trip plans, shared expenses, payments, chats, participants, and media to users who are part of the same trip.',
      'To send app notifications and email notifications about trip activity, mentions, expenses, payments, media, and other updates.',
      'To improve performance, security, reliability, and user support.',
    ],
  },
  {
    title: '3. Sharing Within Trips',
    body: [
      'Trip content is shared with users who are invited to or added to the same trip.',
      'Expenses and settlements may be visible to relevant trip participants so the group can understand balances and payment status.',
      'Chat messages, mentions, photos, videos, and files you add to a trip may be visible to other participants in that trip.',
    ],
  },
  {
    title: '4. Service Providers',
    body: [
      'PuraTrip uses Google Firebase and related Google services for authentication, database storage, file storage, hosting, cloud functions, analytics, and notifications.',
      'Email notifications may be sent using SMTP email services configured for PuraTrip.',
      'These providers process information only as needed to provide the app features and infrastructure.',
    ],
  },
  {
    title: '5. Media Uploads and Downloads',
    body: [
      'Photos, videos, and files uploaded to a trip are stored so trip participants can view and download them.',
      'You should only upload media that you have the right to share with the participants in that trip.',
      'Deleting media from the app may remove it from trip views, but backups or cached copies may take additional time to expire.',
    ],
  },
  {
    title: '6. Data Security',
    body: [
      'We use authentication, access controls, and Firebase security features to help protect your information.',
      'No online service can guarantee absolute security, so you should avoid sharing sensitive personal information that is not needed for trip planning.',
    ],
  },
  {
    title: '7. Data Retention and Deletion',
    body: [
      'We keep your information for as long as needed to provide PuraTrip, maintain records, resolve issues, and meet legal or operational requirements.',
      'You may request account or data deletion by contacting us. Some data may remain if it is required for security, backup, dispute resolution, or legal compliance.',
    ],
  },
  {
    title: '8. Your Choices',
    body: [
      'You can choose what information you add to trips and what media you upload.',
      'You can manage browser, device, and email notification settings using your browser, operating system, or email app.',
      'You can leave trips or ask the trip organizer to remove you where applicable.',
    ],
  },
  {
    title: '9. Children',
    body: [
      'PuraTrip is not intended for children under 13. We do not knowingly collect personal information from children under 13.',
    ],
  },
  {
    title: '10. Changes to This Policy',
    body: [
      'We may update this Privacy Policy from time to time. When we make changes, we will update the date shown on this page.',
    ],
  },
];

const PrivacyPolicy: React.FC = () => {
  return (
    <Box sx={{ minHeight: '100vh', bgcolor: 'background.default' }}>
      <Header />
      <Container maxWidth="md" sx={{ py: { xs: 3, sm: 4 } }}>
        <Card>
          <CardContent sx={{ p: { xs: 3, sm: 4 } }}>
            <Box sx={{ display: 'flex', alignItems: 'center', mb: 3 }}>
              <PrivacyIcon color="primary" sx={{ mr: 2, fontSize: 32 }} />
              <Typography variant="h4" component="h1">
                Privacy Policy
              </Typography>
            </Box>

            <Typography variant="body2" color="text.secondary" gutterBottom>
              Last updated: July 2, 2026
            </Typography>

            <Typography variant="body1" sx={{ mt: 2 }}>
              PuraTrip helps people plan trips together, manage shared expenses, chat with
              participants, upload trip media, and receive notifications. This Privacy Policy
              explains what information we collect, how we use it, and the choices you have.
            </Typography>

            <Divider sx={{ my: 3 }} />

            {sections.map((section) => (
              <Box key={section.title} sx={{ mt: 4 }}>
                <Typography variant="h5" component="h2" gutterBottom>
                  {section.title}
                </Typography>
                <List dense disablePadding>
                  {section.body.map((item) => (
                    <ListItem key={item} sx={{ alignItems: 'flex-start', px: 0 }}>
                      <ListItemText
                        primary={`- ${item}`}
                        primaryTypographyProps={{ variant: 'body1' }}
                      />
                    </ListItem>
                  ))}
                </List>
              </Box>
            ))}

            <Box sx={{ mt: 4 }}>
              <Typography variant="h5" component="h2" gutterBottom>
                11. Contact Us
              </Typography>
              <Typography variant="body1">
                If you have questions or requests about this Privacy Policy, contact us at{' '}
                <Link href="mailto:puratripapp@gmail.com">puratripapp@gmail.com</Link>.
              </Typography>
            </Box>
          </CardContent>
        </Card>
      </Container>
    </Box>
  );
};

export default PrivacyPolicy;
