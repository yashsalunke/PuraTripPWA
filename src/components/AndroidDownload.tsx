import { Box, Stack, Typography } from '@mui/material';
import { alpha } from '@mui/material/styles';
import { PLAY_STORE_URL } from '../config/android';

export default function AndroidDownload({ compact = false }: { compact?: boolean }) {
  return (
    <Stack component="section" aria-labelledby="android-title" direction={{ xs: 'column', md: 'row' }}
      sx={{ alignItems: 'center', gap: { xs: 2, md: 4 }, justifyContent: 'space-between',
        p: compact ? 2.5 : { xs: 3, md: 5 }, border: 1, borderColor: 'divider', borderRadius: 3,
        bgcolor: (theme) => alpha(theme.palette.primary.main, theme.palette.mode === 'dark' ? 0.1 : 0.045),
        textAlign: { xs: 'center', md: 'left' } }}>
      <Box sx={{ maxWidth: 600 }}>
        {!compact && <Typography variant="overline" color="primary">PuraTrip for Android</Typography>}
        <Typography id="android-title" component="h2" variant={compact ? 'h6' : 'h4'} sx={{ textWrap: 'balance' }}>
          {compact ? 'Get PuraTrip for Android' : 'Take your trip with you'}
        </Typography>
        <Typography variant={compact ? 'body2' : 'body1'} color="text.secondary" sx={{ mt: 1 }}>
          {compact ? 'Sign in with the same account to see your trips on your phone.'
            : 'Check the next stop, split a dinner bill or share photos on the go. Sign in with the same account to keep your trips in sync.'}
        </Typography>
      </Box>
      <Stack direction="row" alignItems="center" spacing={2}>
        <Box component="a" href={PLAY_STORE_URL} target="_blank" rel="noopener noreferrer"
          sx={{ display: 'block', borderRadius: 2, '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main' } }}>
          <Box component="img" src="/google-play-badge.png" alt="Get it on Google Play"
            sx={{ display: 'block', width: compact ? 174 : 206, maxWidth: '100%' }} />
        </Box>
        {!compact && <Box sx={{ display: { xs: 'none', md: 'block' }, textAlign: 'center' }}>
          <Box component="img" src="/google-play-qr.svg" alt="QR code for PuraTrip on Google Play"
            sx={{ display: 'block', width: 135, height: 135, borderRadius: 1.5, mx: 'auto' }} />
          <Typography variant="caption" color="text.secondary">Scan to download</Typography>
        </Box>}
      </Stack>
    </Stack>
  );
}
