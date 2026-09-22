import { Box, Button, Stack, Typography } from '@mui/material';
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
        py: { xs: 1, sm: 1.25 },
      }}
    >
      <Stack
        direction="row"
        spacing={{ xs: 0.25, sm: 0.75 }}
        justifyContent="center"
        alignItems="center"
        sx={{ mb: 0.25, flexWrap: 'wrap' }}
      >
        <Typography variant="caption" color="text.secondary" sx={{ mr: 0.5, fontWeight: 700 }}>
          Help & legal
        </Typography>
        <Button
          size="small"
          color="inherit"
          onClick={() => navigate('/support')}
          sx={{ color: 'text.secondary', minWidth: 0, px: { xs: 0.6, sm: 0.9 }, py: 0.25, fontSize: '0.75rem', textTransform: 'none' }}
        >
          Support
        </Button>
        <Button
          size="small"
          color="inherit"
          onClick={() => navigate('/privacy-policy')}
          sx={{ color: 'text.secondary', minWidth: 0, px: { xs: 0.6, sm: 0.9 }, py: 0.25, fontSize: '0.75rem', textTransform: 'none' }}
        >
          Privacy Policy
        </Button>
        <Button
          size="small"
          color="inherit"
          onClick={() => navigate('/terms-of-service')}
          sx={{ color: 'text.secondary', minWidth: 0, px: { xs: 0.6, sm: 0.9 }, py: 0.25, fontSize: '0.75rem', textTransform: 'none' }}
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
