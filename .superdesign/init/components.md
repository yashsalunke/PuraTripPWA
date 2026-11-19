# Shared UI components

PuraTrip uses MUI 7 as its primitive component library. Buttons, cards, inputs,
dialogs, chips, avatars, tabs, menus, and feedback states come directly from
`@mui/material`; icons come from `@mui/icons-material`.

## ResponsiveFormDialog

- Path: `src/components/ResponsiveFormDialog.tsx`
- Purpose: shared mobile-first form dialog with sticky title/actions.
- Props: `open`, `onClose`, `title`, `children`, `actions`, `submitting`, `maxWidth`.

```tsx
import type { ReactNode } from 'react';
import { Box, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, LinearProgress, useMediaQuery } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import { useTheme } from '@mui/material/styles';

interface ResponsiveFormDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  actions: ReactNode;
  submitting?: boolean;
  maxWidth?: 'xs' | 'sm' | 'md';
}

const ResponsiveFormDialog = ({ open, onClose, title, children, actions, submitting = false, maxWidth = 'sm' }: ResponsiveFormDialogProps) => {
  const theme = useTheme();
  const fullScreen = useMediaQuery(theme.breakpoints.down('sm'));
  return (
    <Dialog open={open} onClose={submitting ? undefined : onClose} fullScreen={fullScreen} fullWidth maxWidth={maxWidth}
      PaperProps={{ sx: { display: 'flex', flexDirection: 'column', maxHeight: fullScreen ? '100dvh' : 'min(90dvh, 760px)' } }}>
      <DialogTitle sx={{ position: 'sticky', top: 0, zIndex: 2, display: 'flex', alignItems: 'center', gap: 1, py: { xs: 1.25, sm: 2 }, pr: 1, bgcolor: 'background.paper', borderBottom: 1, borderColor: 'divider', pt: { xs: 'calc(10px + env(safe-area-inset-top, 0px))', sm: 2 } }}>
        <Box component="span" sx={{ flex: 1, minWidth: 0, fontWeight: 600 }}>{title}</Box>
        <IconButton aria-label={`Close ${title}`} onClick={onClose} disabled={submitting} sx={{ width: 44, height: 44 }}><CloseIcon /></IconButton>
      </DialogTitle>
      {submitting && <LinearProgress />}
      <DialogContent sx={{ flex: 1, overflowY: 'auto', px: { xs: 2, sm: 3 }, py: { xs: 2, sm: 2.5 }, scrollPaddingBottom: 96 }}>{children}</DialogContent>
      <DialogActions sx={{ position: 'sticky', bottom: 0, zIndex: 2, gap: 1, px: { xs: 2, sm: 3 }, pt: 1.25, pb: { xs: 'calc(12px + env(safe-area-inset-bottom, 0px))', sm: 2 }, bgcolor: 'background.paper', borderTop: 1, borderColor: 'divider', '& .MuiButton-root': { minHeight: 44, minWidth: 96 } }}>{actions}</DialogActions>
    </Dialog>
  );
};

export default ResponsiveFormDialog;
```
