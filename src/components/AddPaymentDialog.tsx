import React from 'react';
import { Dialog, DialogTitle, DialogContent, DialogActions, Button, TextField, FormControl, InputLabel, Select, MenuItem as MuiMenuItem, Typography } from '@mui/material';
import type { TripPayment } from '../features/trip/tripWorkspaceTypes';

interface Trip {
  users: string[];
}

interface AddPaymentDialogProps {
  open: boolean;
  onClose: () => void;
  editingPayment?: TripPayment | null;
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

const AddPaymentDialog: React.FC<AddPaymentDialogProps> = ({
  open,
  onClose,
  editingPayment,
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

  return (
    <Dialog open={open} onClose={onClose}>
      <DialogTitle>{editingPayment ? 'Edit Payment' : 'Add Payment'}</DialogTitle>
      <DialogContent>
        <FormControl fullWidth margin="dense" error={!!paymentFromError}>
          <InputLabel>From</InputLabel>
          <Select
            value={paymentFromUser}
            label="From"
            onChange={(e) => setPaymentFromUser(e.target.value)}
          >
            {trip.users.map(email => (
              <MuiMenuItem key={email} value={email}>{getUserName(email)}</MuiMenuItem>
            ))}
          </Select>
          {paymentFromError && <Typography variant="caption" color="error" sx={{ mt: 1, ml: 2 }}>{paymentFromError}</Typography>}
        </FormControl>
        <FormControl fullWidth margin="dense" error={!!paymentToError}>
          <InputLabel>To</InputLabel>
          <Select
            value={paymentToUser}
            label="To"
            onChange={(e) => setPaymentToUser(e.target.value)}
          >
            {trip.users.map(email => (
              <MuiMenuItem key={email} value={email}>{getUserName(email)}</MuiMenuItem>
            ))}
          </Select>
          {paymentToError && <Typography variant="caption" color="error" sx={{ mt: 1, ml: 2 }}>{paymentToError}</Typography>}
        </FormControl>
        <TextField
          margin="dense"
          label="Amount"
          type="number"
          inputProps={{ step: 1 }}
          fullWidth
          value={paymentAmount}
          onChange={(e) => setPaymentAmount(e.target.value)}
          InputProps={{
            startAdornment: <Typography sx={{ mr: 1 }}>₹</Typography>,
          }}
          error={!!paymentAmountError}
          helperText={paymentAmountError}
        />
        <TextField
          margin="dense"
          label="Method "
          fullWidth
          value={paymentMethod}
          onChange={(e) => setPaymentMethod(e.target.value)}
          error={!!paymentMethodError}
          helperText={paymentMethodError}
        />
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={submitting}>Cancel</Button>
        <Button onClick={onAddPayment} disabled={submitting || !paymentFromUser || !paymentToUser || !paymentAmount}>{editingPayment ? 'Save' : 'Add'}</Button>
      </DialogActions>
    </Dialog>
  );
};

export default AddPaymentDialog;
