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
import { Gavel as TermsIcon } from '@mui/icons-material';
import Header from '../components/Header';
import PageBottomAd from '../components/PageBottomAd';
import { AD_SLOTS } from '../config/ads';

const supportEmail = 'puratripapp@gmail.com';

const sections = [
  {
    title: '1. Acceptance of Terms',
    body: [
      'By accessing or using PuraTrip, you agree to these Terms of Service and the Privacy Policy.',
      'If you do not agree with these terms, do not use the app.',
    ],
  },
  {
    title: '2. About PuraTrip',
    body: [
      'PuraTrip is a Progressive Web App for group trip planning, shared expense tracking, payment recording, media sharing, chat, notifications, and participant management.',
      'PuraTrip helps groups organize information, but users remain responsible for the accuracy of the information they enter.',
    ],
  },
  {
    title: '3. Accounts and Authentication',
    body: [
      'You must sign in using an available authentication method, such as Google login or OTP login for accounts with a verified linked mobile number.',
      'New users should sign in with email or Google first and may then link a mobile number from the Profile screen.',
      'You are responsible for protecting access to your account, phone number, email account, device, and browser session.',
      'You agree to provide accurate account and profile information and to keep it updated.',
    ],
  },
  {
    title: '4. Mobile Number Linking',
    body: [
      'You may link a mobile number only if you own it or are authorized to use it.',
      'Mobile numbers must be verified by OTP before they can be used for phone login or participant lookup.',
      'Other users may use a linked mobile number to find and add your account to a trip.',
      'You must not attempt to verify, link, or use someone else\'s phone number without permission.',
    ],
  },
  {
    title: '5. Trips, Invites, and Participants',
    body: [
      'Trip creators and participants are responsible for who they invite or add to trips.',
      'When you join or are added to a trip, other participants may see your name, email address, profile photo, and trip activity.',
      'Trip content may remain visible to other participants even after you leave a trip if they already had access to it.',
      'You should not add people to trips unless they are intended participants.',
    ],
  },
  {
    title: '6. Expenses, Payments, and Settlements',
    body: [
      'PuraTrip provides tools for recording expenses, splitting costs, tracking payments, and calculating balances.',
      'PuraTrip does not process money transfers, hold funds, provide banking services, or guarantee that payments are made.',
      'Users are responsible for verifying expense entries, payment records, and settlement decisions with their group.',
      'Expense calculations and settlement suggestions are provided for convenience and may need manual review.',
    ],
  },
  {
    title: '7. User Content and Media',
    body: [
      'You are responsible for trip plans, chat messages, expenses, payments, photos, videos, files, and other content you add to PuraTrip.',
      'You must only upload content that you have the right to share with the relevant trip participants.',
      'You must not upload unlawful, harmful, abusive, private, infringing, malicious, or misleading content.',
      'By uploading content, you allow PuraTrip to store, process, display, and share it as needed to provide the app features.',
    ],
  },
  {
    title: '8. Notifications and Communications',
    body: [
      'PuraTrip may send in-app, push, or email notifications related to account access, trip activity, expenses, payments, media, chat, and support.',
      'You can manage browser, device, and email notification settings through your browser, operating system, or email app.',
    ],
  },
  {
    title: '9. Acceptable Use',
    body: [
      'Use PuraTrip only for lawful purposes and in a way that respects other users.',
      'Do not interfere with the app, attempt unauthorized access, abuse authentication flows, scrape data, upload malware, or disrupt other users.',
      'Do not use PuraTrip to harass, threaten, impersonate, defraud, or violate the privacy or rights of others.',
    ],
  },
  {
    title: '10. Service Availability',
    body: [
      'PuraTrip may be updated, changed, interrupted, or unavailable from time to time.',
      'We may add, modify, suspend, or remove features as the app evolves.',
      'We are not responsible for interruptions caused by third-party services, hosting providers, network issues, browsers, devices, or user configuration.',
    ],
  },
  {
    title: '11. Termination',
    body: [
      'We may suspend or terminate access if we believe these terms are violated, misuse occurs, or continued access creates risk for the app or other users.',
      'You may stop using PuraTrip at any time and may request account or data deletion by contacting support.',
    ],
  },
  {
    title: '12. Disclaimers and Limitation of Liability',
    body: [
      'PuraTrip is provided as-is and as-available without warranties of any kind to the fullest extent permitted by law.',
      'We do not guarantee that the app will be error-free, uninterrupted, or that all user-entered data will always be accurate.',
      'To the fullest extent permitted by law, PuraTrip and its operators are not liable for indirect, incidental, special, consequential, punitive, or similar damages, including loss of data, profits, goodwill, or trip-related losses.',
    ],
  },
  {
    title: '13. Changes to These Terms',
    body: [
      'We may update these Terms of Service from time to time. When we make changes, we will update the date shown on this page.',
      'Your continued use of PuraTrip after changes are posted means you accept the updated terms.',
    ],
  },
];

const TermsOfService: React.FC = () => {
  return (
    <Box sx={{ minHeight: '100vh', bgcolor: 'background.default' }}>
      <Header />
      <Container maxWidth="md" sx={{ py: { xs: 3, sm: 4 } }}>
        <Card>
          <CardContent sx={{ p: { xs: 3, sm: 4 } }}>
            <Box sx={{ display: 'flex', alignItems: 'center', mb: 3 }}>
              <TermsIcon color="primary" sx={{ mr: 2, fontSize: 32 }} />
              <Typography variant="h4" component="h1">
                Terms of Service
              </Typography>
            </Box>

            <Typography variant="body2" color="text.secondary" gutterBottom>
              Last updated: July 21, 2026
            </Typography>

            <Typography variant="body1" sx={{ mt: 2 }}>
              These Terms of Service explain the rules for using PuraTrip. They are intended to keep
              trip collaboration, expense tracking, media sharing, and account access clear and respectful for everyone.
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
                14. Contact Information
              </Typography>
              <Typography variant="body1">
                If you have questions about these Terms of Service, contact us at{' '}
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

export default TermsOfService;
