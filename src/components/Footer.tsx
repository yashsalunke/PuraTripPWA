import { Box, Button, Stack, Typography } from '@mui/material';
import { Gavel as TermsIcon, HelpOutline as HelpIcon, PrivacyTip as PrivacyIcon } from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';

function Footer() {
  const navigate = useNavigate();

  return (
    <Box
      component="footer"
      sx={{
        bgcolor: 'background.paper',
        borderTop: 1,
        borderColor: 'divider',
        px: { xs: 1.5, sm: 3 },
        py: { xs: 2, sm: 2.5 },
      }}
    >
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={{ xs: 1, sm: 1.5 }}
        justifyContent="center"
        alignItems="center"
        sx={{ mb: 1 }}
      >
        <Button
          startIcon={<HelpIcon />}
          color="inherit"
          onClick={() => navigate('/support')}
          sx={{ color: 'text.secondary', minWidth: { xs: '100%', sm: 128 } }}
        >
          Support
        </Button>
        <Button
          startIcon={<PrivacyIcon />}
          color="inherit"
          onClick={() => navigate('/privacy-policy')}
          sx={{ color: 'text.secondary', minWidth: { xs: '100%', sm: 128 } }}
        >
          Privacy Policy
        </Button>
        <Button
          startIcon={<TermsIcon />}
          color="inherit"
          onClick={() => navigate('/terms-of-service')}
          sx={{ color: 'text.secondary', minWidth: { xs: '100%', sm: 128 } }}
        >
          Terms of Service
        </Button>
      </Stack>
      <Typography variant="body2" color="text.secondary" sx={{ textAlign: 'center' }}>
        © 2026 YS DIGI
      </Typography>
    </Box>
  );
}

export default Footer;
