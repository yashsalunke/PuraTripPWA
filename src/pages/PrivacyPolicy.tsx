import React from 'react';
import {
  Container,
  Typography,
  Box,
  Card,
  CardContent,
  List,
  ListItem,
  ListItemText,
  Divider
} from '@mui/material';
import { PrivacyTip as PrivacyIcon } from '@mui/icons-material';
import Header from '../components/Header';

const PrivacyPolicy: React.FC = () => {
  return (
    <Box sx={{ minHeight: '100vh', bgcolor: 'background.default' }}>
      <Header />
      <Container maxWidth="md" sx={{ py: 4 }}>
        <Card>
          <CardContent sx={{ p: 4 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', mb: 3 }}>
              <PrivacyIcon color="primary" sx={{ mr: 2, fontSize: 32 }} />
              <Typography variant="h4" component="h1">
                Privacy Policy
              </Typography>
            </Box>

            <Typography variant="body2" color="text.secondary" gutterBottom>
              Last updated: January 23, 2026
            </Typography>

            <Divider sx={{ my: 3 }} />

            <Typography variant="h5" gutterBottom>
              1. Information We Collect
            </Typography>

            <Typography variant="body1" paragraph>
              We collect information you provide directly to us, such as when you create an account,
              use our services, or contact us for support.
            </Typography>

            <List dense>
              <ListItem>
                <ListItemText primary="• Account Information: Name, email address, and profile picture from Google authentication" />
              </ListItem>
              <ListItem>
                <ListItemText primary="• Trip Data: Trip details, expenses, photos, and participant information" />
              </ListItem>
              <ListItem>
                <ListItemText primary="• Usage Data: How you interact with our app and services" />
              </ListItem>
              <ListItem>
                <ListItemText primary="• Device Information: Device type, browser, and operating system" />
              </ListItem>
            </List>

            <Typography variant="h5" gutterBottom sx={{ mt: 4 }}>
              2. How We Use Your Information
            </Typography>

            <Typography variant="body1" paragraph>
              We use the information we collect to:
            </Typography>

            <List dense>
              <ListItem>
                <ListItemText primary="• Provide, maintain, and improve our services" />
              </ListItem>
              <ListItem>
                <ListItemText primary="• Process transactions and send related information" />
              </ListItem>
              <ListItem>
                <ListItemText primary="• Send technical notices and support messages" />
              </ListItem>
              <ListItem>
                <ListItemText primary="• Communicate with you about products, services, and promotions" />
              </ListItem>
            </List>

            <Typography variant="h5" gutterBottom sx={{ mt: 4 }}>
              3. Information Sharing
            </Typography>

            <Typography variant="body1" paragraph>
              We do not sell, trade, or otherwise transfer your personal information to third parties
              without your consent, except as described in this policy.
            </Typography>

            <Typography variant="h5" gutterBottom sx={{ mt: 4 }}>
              4. Data Security
            </Typography>

            <Typography variant="body1" paragraph>
              We implement appropriate security measures to protect your personal information against
              unauthorized access, alteration, disclosure, or destruction.
            </Typography>

            <Typography variant="h5" gutterBottom sx={{ mt: 4 }}>
              5. Your Rights
            </Typography>

            <Typography variant="body1" paragraph>
              You have the right to access, update, or delete your personal information.
              You can also opt out of certain data collection and processing activities.
            </Typography>

            <Typography variant="h5" gutterBottom sx={{ mt: 4 }}>
              6. Contact Us
            </Typography>

            <Typography variant="body1" paragraph>
              If you have any questions about this Privacy Policy, please contact us at{' '}
              <strong>puratripapp@gmail.com</strong>
            </Typography>
          </CardContent>
        </Card>
      </Container>
    </Box>
  );
};

export default PrivacyPolicy;