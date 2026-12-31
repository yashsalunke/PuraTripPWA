import { Box, Button, Stack, Typography } from '@mui/material';
import { useLocation, useNavigate } from 'react-router-dom';
import { APP_VERSION } from '../config/appVersion';
import { PLAY_STORE_URL } from '../config/android';

export default function Footer() {
  const navigate = useNavigate();
  const location = useLocation();
  const showOnMobile = location.pathname === '/';
  return <Box component="footer" sx={{ display: { xs: showOnMobile ? 'block' : 'none', sm: 'block' }, bgcolor: 'background.paper', borderTop: 1, borderColor: 'divider', px: { xs: 1.5, sm: 3 }, py: { xs: 1, sm: 1.25 } }}>
    <Stack direction="row" spacing={1} justifyContent="center" alignItems="center" sx={{ flexWrap: 'wrap' }}>
      <Typography variant="body2" color="text.secondary">© 2026 YS DIGI</Typography>
      <Button size="small" color="inherit" onClick={() => navigate('/support')}>Support</Button>
      <Button size="small" href={PLAY_STORE_URL} target="_blank" rel="noopener noreferrer">Get it on Google Play</Button>
      <Button size="small" color="inherit" onClick={() => navigate('/privacy-policy')}>Privacy Policy</Button>
      <Button size="small" color="inherit" onClick={() => navigate('/privacy-choices')}>Privacy choices</Button>
      <Button size="small" color="inherit" onClick={() => navigate('/terms-of-service')}>Terms of Service</Button>
    </Stack>
    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', textAlign: 'center', mt: 0.25 }}>Version {APP_VERSION}</Typography>
  </Box>;
}
