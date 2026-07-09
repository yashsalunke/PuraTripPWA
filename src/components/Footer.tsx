import { Box, Link, Stack, Typography } from '@mui/material';

function Footer() {
  return (
    <Box sx={{ textAlign: 'center', py: 2.5, bgcolor: 'background.paper', borderTop: 1, borderColor: 'divider' }}>
      <Stack
        direction="row"
        spacing={2}
        justifyContent="center"
        sx={{ mb: 0.5 }}
      >
        <Link href="/privacy-policy" color="text.secondary" underline="hover">
          Privacy Policy
        </Link>
        <Link href="/terms-of-service" color="text.secondary" underline="hover">
          Terms of Service
        </Link>
      </Stack>
      <Typography variant="body2" color="text.secondary">
        © 2026 YS DIGI
      </Typography>
    </Box>
  );
}

export default Footer;
