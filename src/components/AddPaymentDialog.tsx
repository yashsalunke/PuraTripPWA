import React from 'react';
import { Alert, Autocomplete, Box, Button, FormControl, FormHelperText, InputLabel, MenuItem as MuiMenuItem, Select, Stack, TextField, Typography } from '@mui/material';
import type { TripPayment } from '../features/trip/tripWorkspaceTypes';
import ResponsiveFormDialog from './ResponsiveFormDialog';

interface Trip {
  users: string[];
}

interface AddPaymentDialogProps {
  open: boolean;
  onClose: () => void;
  editingPayment?: TripPayment | null;
  settlementPrefill?: boolean;
  paymentFromUser: string;
  setPaymentFromUser: (value: string) => void;
  paymentToUser: string;
  setPaymentToUser: (value: string) => void;
  paymentAmount: string;
  setPaymentAmount: (value: string) => void;
  paymentMethod: string;
  setPaymentMethod: (value: string) => void;
  trip: Trip;
  getUserName: (email: string) => string;
  paymentFromError: string;
  paymentToError: string;
  paymentAmountError: string;
  paymentMethodError: string;
  onAddPayment: () => void;
  submitting?: boolean;
}

const PAYMENT_METHODS = ['UPI', 'Cash', 'Bank transfer', 'Credit card', 'Debit card', 'Wallet'];

const AddPaymentDialog: React.FC<AddPaymentDialogProps> = ({
  open,
  onClose,
  editingPayment,
  settlementPrefill = false,
  paymentFromUser,
  setPaymentFromUser,
  paymentToUser,
  setPaymentToUser,
  paymentAmount,
  setPaymentAmount,
  paymentMethod,
  setPaymentMethod,
  trip: rawTrip,
  getUserName,
  paymentFromError,
  paymentToError,
  paymentAmountError,
  paymentMethodError,
  onAddPayment,
  submitting = false,
}) => {
  const trip = { ...rawTrip, users: [...rawTrip.users].sort((first, second) => getUserName(first).localeCompare(getUserName(second))) };
  const recipientOptions = trip.users.filter((email) => email !== paymentFromUser);
  const numericAmount = Number(paymentAmount);
  const sameUser = Boolean(paymentFromUser && paymentToUser && paymentFromUser === paymentToUser);
  const amountInvalid = Boolean(paymentAmount && (!Number.isInteger(numericAmount) || numericAmount <= 0));
  const isFormValid = Boolean(paymentFromUser && paymentToUser && !sameUser && Number.isInteger(numericAmount) && numericAmount > 0 && paymentMethod.trim());

  const handleSenderChange = (nextSender: string) => {
    setPaymentFromUser(nextSender);
    if (nextSender === paymentToUser) setPaymentToUser('');
  };

  return (
    <ResponsiveFormDialog
      open={open}
      onClose={onClose}
      title={editingPayment ? 'Edit payment' : settlementPrefill ? 'Record settlement payment' : 'Record a payment'}
      submitting={submitting}
      actions={(
        <>
          <Button color="inherit" onClick={onClose} disabled={submitting}>Cancel</Button>
          <Button variant="contained" onClick={onAddPayment} disabled={submitting || !isFormValid}>{submitting ? 'Saving…' : editingPayment ? 'Save payment' : 'Record payment'}</Button>
        </>
      )}
    >
      <Stack spacing={2}>
        {!editingPayment && <Alert severity="info">{settlementPrefill ? 'The suggested settlement is filled in. Record it only after the money has been paid.' : 'Use this only when money moved from one person to another. If someone paid for a trip cost, add an expense instead.'}</Alert>}

        <Box component="section">
          <Typography variant="subtitle2" color="primary" sx={{ fontWeight: 600, mb: 1 }}>Who paid whom?</Typography>
          <Stack spacing={1.5}>
            <FormControl fullWidth error={Boolean(paymentFromError)}>
              <InputLabel>Paid by</InputLabel>
              <Select value={paymentFromUser} label="Paid by" onChange={(event) => handleSenderChange(event.target.value)}>
                {trip.users.map((email) => <MuiMenuItem key={email} value={email}>{getUserName(email)}</MuiMenuItem>)}
              </Select>
              {paymentFromError && <FormHelperText>{paymentFromError}</FormHelperText>}
            </FormControl>
            <FormControl fullWidth error={Boolean(paymentToError || sameUser)}>
              <InputLabel>Paid to</InputLabel>
              <Select value={paymentToUser} label="Paid to" onChange={(event) => setPaymentToUser(event.target.value)}>
                {recipientOptions.map((email) => <MuiMenuItem key={email} value={email}>{getUserName(email)}</MuiMenuItem>)}
              </Select>
              {(paymentToError || sameUser) && <FormHelperText>{paymentToError || 'Sender and receiver cannot be the same person'}</FormHelperText>}
            </FormControl>
          </Stack>
        </Box>

        <Box component="section">
          <Typography variant="subtitle2" color="primary" sx={{ fontWeight: 600, mb: 1 }}>Payment details</Typography>
          <Stack spacing={1.5}>
            <TextField
              label="Amount"
              type="number"
              inputProps={{ min: 1, step: 1, inputMode: 'numeric', pattern: '[0-9]*' }}
              fullWidth
              value={paymentAmount}
              onChange={(event) => setPaymentAmount(event.target.value)}
              InputProps={{ startAdornment: <Typography sx={{ mr: 1 }}>₹</Typography> }}
              error={Boolean(paymentAmountError || amountInvalid)}
              helperText={paymentAmountError || (amountInvalid ? 'Enter a positive whole-rupee amount' : 'Whole rupees only')}
            />
            <Autocomplete
              freeSolo
              options={PAYMENT_METHODS}
              inputValue={paymentMethod}
              onInputChange={(_, nextValue) => setPaymentMethod(nextValue)}
              onChange={(_, nextValue) => setPaymentMethod(nextValue || '')}
              renderInput={(params) => (
                <TextField
                  {...params}
                  label="Payment method"
                  error={Boolean(paymentMethodError)}
                  helperText={paymentMethodError || 'Choose a suggestion or enter another method'}
                />
              )}
            />
          </Stack>
        </Box>

        {paymentFromUser && paymentToUser && paymentAmount && (
          <Alert severity={isFormValid ? 'success' : 'warning'}>
            {getUserName(paymentFromUser)} pays {getUserName(paymentToUser)} ₹{Number(paymentAmount || 0).toLocaleString('en-IN')}{paymentMethod ? ` via ${paymentMethod}` : ''}.
          </Alert>
        )}
      </Stack>
    </ResponsiveFormDialog>
  );
};

export default AddPaymentDialog;
