import type { ReactNode } from 'react';
import { Fab } from '@mui/material';

interface MobilePrimaryActionProps {
  label: string;
  icon: ReactNode;
  onClick: () => void;
  hidden?: boolean;
  disabled?: boolean;
}

const MobilePrimaryAction = ({
  label,
  icon,
  onClick,
  hidden = false,
  disabled = false,
}: MobilePrimaryActionProps) => (
  <Fab
    variant="extended"
    color="primary"
    aria-label={label}
    onClick={onClick}
    disabled={disabled}
    sx={{
      display: hidden ? 'none' : { xs: 'inline-flex', md: 'none' },
      position: 'fixed',
      right: { xs: 16, sm: 24 },
      bottom: 'calc(var(--app-fixed-bottom) + 64px)',
      zIndex: 1050,
      minHeight: 48,
      px: 2.25,
      fontWeight: 600,
      boxShadow: 7,
    }}
  >
    {icon}
    {label}
  </Fab>
);

export default MobilePrimaryAction;
