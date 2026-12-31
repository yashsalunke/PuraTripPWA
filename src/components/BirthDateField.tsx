import { Alert, TextField } from '@mui/material';

export default function BirthDateField({ value, onChange, disabled, blocked }: {
  value: string; onChange: (value: string) => void; disabled: boolean; blocked: boolean;
}) {
  if (blocked) return <Alert severity="info">Sorry, PuraTrip isn't available for you.</Alert>;
  return <TextField type="date" label="Date of birth" fullWidth autoComplete="off"
    slotProps={{ inputLabel: { shrink: true } }} value={value} disabled={disabled}
    onChange={(event) => onChange(event.target.value)} helperText="Your date of birth is checked and never saved." />;
}
