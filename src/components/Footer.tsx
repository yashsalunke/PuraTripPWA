import { Box, Typography } from '@mui/material';

function Footer() {
  return (
    <Box sx={{ textAlign: 'center', py: 2, bgcolor: 'grey.100' }}>
      <Typography variant="body2" color="text.secondary">
        © 2026 YS DIGI
      </Typography>
    </Box>
  );
}

export default Footer;