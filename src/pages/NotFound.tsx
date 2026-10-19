import { Button, Container, Stack, Typography } from '@mui/material';
import { Home as HomeIcon } from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';

export default function NotFound() {
  const navigate = useNavigate();
  return <Container component="main" maxWidth="sm" sx={{ py: { xs: 8, md: 14 }, textAlign: 'center' }}>
    <Typography variant="overline" color="primary" fontWeight={800}>PuraTrip</Typography>
    <Typography variant="h3" component="h1" sx={{ mt: 1 }}>Page not found</Typography>
    <Typography color="text.secondary" sx={{ mt: 1.5 }}>That link may be outdated or incomplete.</Typography>
    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} justifyContent="center" sx={{ mt: 3 }}>
      <Button variant="contained" startIcon={<HomeIcon />} onClick={() => navigate('/')}>Return home</Button>
      <Button variant="outlined" onClick={() => navigate('/support')}>Open help center</Button>
    </Stack>
  </Container>;
}
