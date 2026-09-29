import { useState } from 'react';
import { Box, Button, Collapse, Stack, Typography } from '@mui/material';
import { ExpandMore as ExpandMoreIcon } from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import { APP_VERSION } from '../config/appVersion';

function Footer() {
  const navigate = useNavigate();
  const [helpOpen, setHelpOpen] = useState(false);
  return <Box component="footer" sx={{ bgcolor: 'background.paper', borderTop: 1, borderColor: 'divider', px: { xs: 1.5, sm: 3 }, py: { xs: 1, sm: 1.25 } }}><Stack direction="row" spacing={1} justifyContent="center" alignItems="center" sx={{ mb: 0.25 }}><Typography variant="body2" color="text.secondary">© 2026 YS DIGI</Typography><Button size="small" color="inherit" onClick={() => setHelpOpen((open) => !open)} endIcon={<ExpandMoreIcon sx={{ transform: helpOpen ? 'rotate(180deg)' : 'none' }} />} sx={{ color: 'text.secondary', minWidth: 0, px: 0.75, py: 0.25, fontSize: '0.75rem', textTransform: 'none' }}>Help & legal</Button></Stack><Collapse in={helpOpen} timeout="auto" unmountOnExit><Stack direction="row" spacing={{ xs: 0.25, sm: 0.75 }} justifyContent="center" alignItems="center" sx={{ flexWrap: 'wrap' }}><Button size="small" color="inherit" onClick={() => navigate('/support')} sx={{ color: 'text.secondary', minWidth: 0, px: 0.75, py: 0.25, fontSize: '0.75rem', textTransform: 'none' }}>Support</Button><Button size="small" color="inherit" onClick={() => navigate('/privacy-policy')} sx={{ color: 'text.secondary', minWidth: 0, px: 0.75, py: 0.25, fontSize: '0.75rem', textTransform: 'none' }}>Privacy Policy</Button><Button size="small" color="inherit" onClick={() => navigate('/terms-of-service')} sx={{ color: 'text.secondary', minWidth: 0, px: 0.75, py: 0.25, fontSize: '0.75rem', textTransform: 'none' }}>Terms of Service</Button></Stack></Collapse><Typography variant="caption" color="text.secondary" sx={{ display: 'block', textAlign: 'center', mt: 0.25 }}>Version {APP_VERSION}</Typography></Box>;
}

export default Footer;
