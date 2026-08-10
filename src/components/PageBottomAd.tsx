import { Box } from '@mui/material';
import AdSenseAd from './AdSenseAd';

interface PageBottomAdProps {
  adSlot?: string;
}

const PageBottomAd = ({ adSlot }: PageBottomAdProps) => {
  if (!adSlot) {
    return null;
  }

  return (
    <Box
      component="aside"
      aria-label="Advertisement"
      sx={{
        mt: { xs: 3, md: 4 },
        mb: { xs: 1, md: 0 },
        display: 'flex',
        justifyContent: 'center',
      }}
    >
      <AdSenseAd adSlot={adSlot} />
    </Box>
  );
};

export default PageBottomAd;
