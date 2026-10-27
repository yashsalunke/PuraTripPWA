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
import { PRIVACY_DOCUMENT_UPDATED, PRIVACY_SECTIONS } from '../config/privacyNotice';
import { PRIVACY_EMAIL, PRIVACY_OPERATOR } from '../config/privacy';

const supportEmail = PRIVACY_EMAIL;

const sections = PRIVACY_SECTIONS;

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
              Last updated: {PRIVACY_DOCUMENT_UPDATED}
            </Typography>

            <Typography variant="body1" sx={{ mt: 2 }}>
              {PRIVACY_OPERATOR} provides PuraTrip for people aged 18 and over. This notice explains the
              information used for your account, shared trips and optional features, who can see it,
              and how to manage consent or make a privacy request.
            </Typography>
            <Typography sx={{ mt: 2 }}><Link href="/privacy-choices">Open Privacy choices</Link> to manage consent, download your data or submit a request. You can also contact <Link href={`mailto:${supportEmail}`}>{supportEmail}</Link> without signing in.</Typography>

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
                Contact and privacy choices
              </Typography>
              <Typography variant="body1">
                If you have questions or requests about this Privacy Policy, contact us at{' '}
                <Link href={`mailto:${supportEmail}`}>{supportEmail}</Link>.
                {' '}<Link href="/privacy-choices">Manage consent or submit a privacy request.</Link>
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
