import { Alert, Button } from '@mui/material';

export default function FinanceSyncStatus({ failed, retry }: { failed?: boolean; retry: () => void }) {
  return <Alert severity={failed ? 'error' : 'info'} role="status"
    action={<Button color="inherit" onClick={retry}>Retry</Button>}>
    {failed ? 'Could not load the complete trip history.' : 'Syncing expenses and payments. Check your connection if this takes a while.'}
  </Alert>;
}
