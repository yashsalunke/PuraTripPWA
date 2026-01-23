import React from 'react';
import {
  Container,
  Typography,
  Box,
  Card,
  CardContent,
  List,
  ListItem,
  ListItemIcon,
  ListItemText,
  Button,
  Chip,
  Divider
} from '@mui/material';
import {
  Email as EmailIcon,
  Info as InfoIcon,
  Help as HelpIcon,
  ContactMail as ContactMailIcon,
  Web as WebIcon
} from '@mui/icons-material';
import Header from '../components/Header';

const Support: React.FC = () => {
  const handleEmailClick = () => {
    window.location.href = 'mailto:puratripapp@gmail.com?subject=PuraTrip Support Request';
  };

  return (
    <Box sx={{ minHeight: '100vh', bgcolor: 'background.default' }}>
      <Header />
      <Container maxWidth="md" sx={{ py: 4 }}>
        {/* Header Section */}
        <Box sx={{ textAlign: 'center', mb: 4 }}>
          <Typography variant="h3" component="h1" gutterBottom color="primary">
            PuraTrip Support
          </Typography>
          <Typography variant="h6" color="text.secondary">
            Get help with your trip planning and expense management
          </Typography>
        </Box>

        {/* App Details Section */}
        <Card sx={{ mb: 4 }}>
          <CardContent>
            <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
              <InfoIcon color="primary" sx={{ mr: 1 }} />
              <Typography variant="h5" component="h2">
                About PuraTrip
              </Typography>
            </Box>
            <Typography variant="body1" paragraph>
              PuraTrip is a comprehensive Progressive Web App designed to make group travel planning
              and expense management effortless. Whether you're organizing a weekend getaway with friends
              or a family vacation, PuraTrip helps you coordinate every aspect of your trip from start to finish.
            </Typography>

            <Typography variant="h6" gutterBottom sx={{ mt: 3 }}>
              Key Features:
            </Typography>
            <Box sx={{ display: 'flex', flexDirection: { xs: 'column', sm: 'row' }, gap: 2 }}>
              <Box sx={{ flex: 1 }}>
                <List dense>
                  <ListItem>
                    <ListItemIcon>
                      <Chip label="🗺️" size="small" />
                    </ListItemIcon>
                    <ListItemText primary="Trip Planning & Coordination" />
                  </ListItem>
                  <ListItem>
                    <ListItemIcon>
                      <Chip label="💰" size="small" />
                    </ListItemIcon>
                    <ListItemText primary="Smart Expense Management" />
                  </ListItem>
                  <ListItem>
                    <ListItemIcon>
                      <Chip label="📸" size="small" />
                    </ListItemIcon>
                    <ListItemText primary="Media Sharing" />
                  </ListItem>
                  <ListItem>
                    <ListItemIcon>
                      <Chip label="👥" size="small" />
                    </ListItemIcon>
                    <ListItemText primary="Participant Management" />
                  </ListItem>
                </List>
              </Box>
              <Box sx={{ flex: 1 }}>
                <List dense>
                  <ListItem>
                    <ListItemIcon>
                      <Chip label="🔔" size="small" />
                    </ListItemIcon>
                    <ListItemText primary="Smart Notifications" />
                  </ListItem>
                  <ListItem>
                    <ListItemIcon>
                      <Chip label="📱" size="small" />
                    </ListItemIcon>
                    <ListItemText primary="Progressive Web App" />
                  </ListItem>
                  <ListItem>
                    <ListItemIcon>
                      <Chip label="🔒" size="small" />
                    </ListItemIcon>
                    <ListItemText primary="Secure Google Authentication" />
                  </ListItem>
                  <ListItem>
                    <ListItemIcon>
                      <Chip label="⚡" size="small" />
                    </ListItemIcon>
                    <ListItemText primary="Real-time Collaboration" />
                  </ListItem>
                </List>
              </Box>
            </Box>
          </CardContent>
        </Card>

        {/* Contact Section */}
        <Card sx={{ mb: 4 }}>
          <CardContent>
            <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
              <ContactMailIcon color="primary" sx={{ mr: 1 }} />
              <Typography variant="h5" component="h2">
                Contact Support
              </Typography>
            </Box>

            <Typography variant="body1" paragraph>
              Need help with PuraTrip? Our support team is here to assist you. Whether you have questions
              about features, need technical help, or want to report an issue, we're just an email away.
            </Typography>

            <Box sx={{ bgcolor: 'grey.50', p: 3, borderRadius: 2, mb: 3 }}>
              <Typography variant="h6" gutterBottom color="primary">
                📧 Email Support
              </Typography>
              <Typography variant="body1" sx={{ mb: 2 }}>
                Send us an email at: <strong>puratripapp@gmail.com</strong>
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                When contacting support, please include:
              </Typography>
              <List dense>
                <ListItem>
                  <ListItemText primary="• A clear description of your issue or question" />
                </ListItem>
                <ListItem>
                  <ListItemText primary="• Your device type and browser (if applicable)" />
                </ListItem>
                <ListItem>
                  <ListItemText primary="• Screenshots if you're experiencing a visual issue" />
                </ListItem>
                <ListItem>
                  <ListItemText primary="• Steps to reproduce the problem" />
                </ListItem>
              </List>
            </Box>

            <Button
              variant="contained"
              size="large"
              startIcon={<EmailIcon />}
              onClick={handleEmailClick}
              sx={{ mr: 2 }}
            >
              Email Support
            </Button>

            <Button
              variant="outlined"
              size="large"
              startIcon={<HelpIcon />}
              onClick={() => window.open('https://github.com/puratrip/puratrip-pwa', '_blank')}
            >
              View Documentation
            </Button>
          </CardContent>
        </Card>

        {/* Technical Details */}
        <Card>
          <CardContent>
            <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
              <WebIcon color="primary" sx={{ mr: 1 }} />
              <Typography variant="h5" component="h2">
                Technical Information
              </Typography>
            </Box>

            <Typography variant="h6" gutterBottom>
              Technology Stack:
            </Typography>
            <Box sx={{ mb: 3 }}>
              <Chip label="React.js" sx={{ mr: 1, mb: 1 }} />
              <Chip label="TypeScript" sx={{ mr: 1, mb: 1 }} />
              <Chip label="Material-UI" sx={{ mr: 1, mb: 1 }} />
              <Chip label="Firebase" sx={{ mr: 1, mb: 1 }} />
              <Chip label="Vite" sx={{ mr: 1, mb: 1 }} />
              <Chip label="PWA" sx={{ mr: 1, mb: 1 }} />
            </Box>

            <Divider sx={{ my: 2 }} />

            <Typography variant="h6" gutterBottom>
              Version Information:
            </Typography>
            <Typography variant="body2" color="text.secondary">
              • Current Version: 1.0.0<br/>
              • Last Updated: January 2026<br/>
              • Platform: Progressive Web App<br/>
              • Compatibility: Modern browsers with PWA support
            </Typography>
          </CardContent>
        </Card>
      </Container>
    </Box>
  );
};

export default Support;