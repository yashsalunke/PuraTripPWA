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
import { Gavel as TermsIcon } from '@mui/icons-material';
import Header from '../components/Header';

const TermsOfService: React.FC = () => {
  return (
    <Box sx={{ minHeight: '100vh', bgcolor: 'background.default' }}>
      <Header />
      <Container maxWidth="md" sx={{ py: 4 }}>
        <Card>
          <CardContent sx={{ p: 4 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', mb: 3 }}>
              <TermsIcon color="primary" sx={{ mr: 2, fontSize: 32 }} />
              <Typography variant="h4" component="h1">
                Terms of Service
              </Typography>
            </Box>

            <Typography variant="body2" color="text.secondary" gutterBottom>
              Last updated: January 23, 2026
            </Typography>

            <Divider sx={{ my: 3 }} />

            <Typography variant="h5" gutterBottom>
              1. Acceptance of Terms
            </Typography>

            <Typography variant="body1" paragraph>
              By accessing and using PuraTrip, you accept and agree to be bound by the terms
              and provision of this agreement.
            </Typography>

            <Typography variant="h5" gutterBottom sx={{ mt: 4 }}>
              2. Use License
            </Typography>

            <Typography variant="body1" paragraph>
              Permission is granted to temporarily use PuraTrip for personal, non-commercial
              transitory viewing only. This is the grant of a license, not a transfer of title.
            </Typography>

            <Typography variant="h5" gutterBottom sx={{ mt: 4 }}>
              3. User Responsibilities
            </Typography>

            <Typography variant="body1" paragraph>
              You are responsible for maintaining the confidentiality of your account and password.
              You agree to accept responsibility for all activities that occur under your account.
            </Typography>

            <List dense>
              <ListItem>
                <ListItemText primary="• Provide accurate and complete information" />
              </ListItem>
              <ListItem>
                <ListItemText primary="• Respect other users and their privacy" />
              </ListItem>
              <ListItem>
                <ListItemText primary="• Use the service in accordance with applicable laws" />
              </ListItem>
              <ListItem>
                <ListItemText primary="• Not to upload harmful or malicious content" />
              </ListItem>
            </List>

            <Typography variant="h5" gutterBottom sx={{ mt: 4 }}>
              4. Prohibited Uses
            </Typography>

            <Typography variant="body1" paragraph>
              You may not use our service:
            </Typography>

            <List dense>
              <ListItem>
                <ListItemText primary="• For any unlawful purpose or to solicit others to perform unlawful acts" />
              </ListItem>
              <ListItem>
                <ListItemText primary="• To violate any international, federal, provincial, or state regulations, rules, laws, or local ordinances" />
              </ListItem>
              <ListItem>
                <ListItemText primary="• To infringe upon or violate our intellectual property rights or the intellectual property rights of others" />
              </ListItem>
              <ListItem>
                <ListItemText primary="• To harass, abuse, insult, harm, defame, slander, disparage, intimidate, or discriminate" />
              </ListItem>
            </List>

            <Typography variant="h5" gutterBottom sx={{ mt: 4 }}>
              5. Content
            </Typography>

            <Typography variant="body1" paragraph>
              Our service allows you to post, link, store, share and otherwise make available
              certain information, text, graphics, or other material. You are responsible for content
              that you post to the service.
            </Typography>

            <Typography variant="h5" gutterBottom sx={{ mt: 4 }}>
              6. Termination
            </Typography>

            <Typography variant="body1" paragraph>
              We may terminate or suspend your account immediately, without prior notice or liability,
              for any reason whatsoever, including without limitation if you breach the Terms.
            </Typography>

            <Typography variant="h5" gutterBottom sx={{ mt: 4 }}>
              7. Limitation of Liability
            </Typography>

            <Typography variant="body1" paragraph>
              In no event shall PuraTrip, nor its directors, employees, partners, agents, suppliers,
              or affiliates, be liable for any indirect, incidental, special, consequential, or punitive
              damages, including without limitation, loss of profits, data, use, goodwill, or other
              intangible losses.
            </Typography>

            <Typography variant="h5" gutterBottom sx={{ mt: 4 }}>
              8. Contact Information
            </Typography>

            <Typography variant="body1" paragraph>
              If you have any questions about these Terms of Service, please contact us at{' '}
              <strong>puratripapp@gmail.com</strong>
            </Typography>
          </CardContent>
        </Card>
      </Container>
    </Box>
  );
};

export default TermsOfService;