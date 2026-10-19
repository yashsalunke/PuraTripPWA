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
import PageBottomAd from '../components/PageBottomAd';
import { AD_SLOTS } from '../config/ads';

const supportEmail = 'puratripapp@gmail.com';

const sections = [
  {
    title: '1. Information We Collect',
    body: [
      'Account details such as your name, email address, Firebase user ID, profile photo, privacy consent status, and account timestamps.',
      'Verified mobile number details when you choose to link a phone number for OTP login and participant lookup.',
      'Trip data such as trip names, participants, plans, expenses, payments, chat messages, uploaded media, invite links, and activity history.',
      'Media files such as photos, videos, and files you upload to a trip.',
      'Notification data such as device notification tokens, notification preferences, notification content, and delivery-related metadata.',
      'Technical information such as device type, browser, operating system, app version behavior, error logs, and basic usage activity needed to operate and improve the app.',
      'Advertising-related information may be processed by Google AdSense or similar ad services when ads are shown in the app.',
    ],
  },
  {
    title: '2. How We Use Information',
    body: [
      'To authenticate users and keep accounts secure.',
      'To let users create, join, manage, and collaborate on trips.',
      'To show trip plans, shared expenses, payments, chat, participants, and media to members of the same trip.',
      'To verify and link mobile numbers so existing users can log in by OTP and be found by linked phone number.',
      'To upload, store, display, and download trip media.',
      'To send in-app, push, and email notifications about trip activity.',
      'To provide support, investigate issues, prevent misuse, and improve reliability.',
      'To display ads and comply with advertising platform requirements where applicable.',
    ],
  },
  {
    title: '3. Mobile Number Verification',
    body: [
      'Mobile numbers are verified using Firebase phone authentication and OTP verification.',
      'A linked mobile number may be used by other users to find your account when adding participants to a trip.',
      'If a number is not linked to an account, PuraTrip displays that the number is not linked and does not add that number to the trip.',
      'You should only link a mobile number that belongs to you or that you are authorized to use.',
    ],
  },
  {
    title: '4. Sharing Within Trips',
    body: [
      'Trip content is shared with users who are invited to, added to, or otherwise become participants in the same trip.',
      'Your name, email address, profile photo, and linked account identity may be visible to trip participants.',
      'Expenses and settlements may be visible to relevant trip participants so the group can understand balances and payment status.',
      'Settlement payment details such as UPI ID, account holder name, bank name, IFSC code, and account number are optional profile fields. They are shown to relevant trip participants when needed to settle money and are not used to process payments.',
      'Chat messages, mentions, plans, photos, videos, and files you add to a trip may be visible to other participants in that trip.',
    ],
  },
  {
    title: '5. Service Providers',
    body: [
      'PuraTrip uses Google Firebase services for authentication, phone verification, database storage, file storage, hosting, cloud functions, analytics, and notifications.',
      'PuraTrip may use Google AdSense or related Google advertising services to display ads.',
      'Email notifications may be sent using SMTP email services configured for PuraTrip.',
      'These providers process information only as needed to provide app features, infrastructure, security, support, analytics, or advertising.',
    ],
  },
  {
    title: '6. Media Uploads and Downloads',
    body: [
      'Photos, videos, and files uploaded to a trip are stored so trip participants can view and download them.',
      'You should only upload media that you have the right to share with participants in that trip.',
      'Deleting media from app views may not immediately remove every backup, cache, notification reference, or copy already downloaded by another participant.',
    ],
  },
  {
    title: '7. Data Security',
    body: [
      'We use authentication, access controls, Firebase security features, and encrypted network connections to help protect your information.',
      'No online service can guarantee absolute security, so avoid sharing sensitive personal, financial, or identity information that is not needed for trip planning.',
      'You are responsible for protecting access to your Google account, phone number, device, and browser session.',
    ],
  },
  {
    title: '8. Data Retention and Deletion',
    body: [
      'We keep information for as long as needed to provide PuraTrip, maintain trip records, resolve support issues, prevent abuse, and meet legal or operational requirements.',
      'You may request account or data deletion by contacting support.',
      'Some information may remain where required for security, backups, dispute resolution, audit logs, legal compliance, or where it has already been shared with other trip participants.',
    ],
  },
  {
    title: '9. Your Choices',
    body: [
      'You can choose what information you add to trips, chats, plans, expenses, payments, and media uploads.',
      'You can edit your profile details and profile photo from the Profile screen.',
      'You can choose whether to link a mobile number. Some features, such as being added by phone number or phone OTP login, require a verified linked mobile number.',
      'You can manage browser, device, email, and push notification settings using your browser, operating system, or email app.',
      'You can leave trips or ask the trip organizer to remove you where applicable.',
      'The account export downloads profile data and trip membership documents available to your account; it is not a complete export of every cached file, notification, analytics record, or data belonging to other participants.',
    ],
  },
  {
    title: '10. Children',
    body: [
      'PuraTrip is not intended for children under 13. We do not knowingly collect personal information from children under 13.',
    ],
  },
  {
    title: '11. Changes to This Policy',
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
              Last updated: July 21, 2026
            </Typography>

            <Typography variant="body1" sx={{ mt: 2 }}>
              PuraTrip helps people plan trips together, manage shared expenses, chat with participants,
              upload trip media, verify mobile numbers, and receive notifications. This Privacy Policy explains
              what information we collect, how we use it, and the choices you have.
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
                      <ListItemText primary={`- ${item}`} primaryTypographyProps={{ variant: 'body1' }} />
                    </ListItem>
                  ))}
                </List>
              </Box>
            ))}

            <Box sx={{ mt: 4 }}>
              <Typography variant="h5" component="h2" gutterBottom>
                12. Contact Us
              </Typography>
              <Typography variant="body1">
                If you have questions or requests about this Privacy Policy, contact us at{' '}
                <Link href={`mailto:${supportEmail}`}>{supportEmail}</Link>.
              </Typography>
            </Box>
          </CardContent>
        </Card>
        <PageBottomAd adSlot={AD_SLOTS.legalBottom} />
      </Container>
    </Box>
  );
};

export default PrivacyPolicy;
