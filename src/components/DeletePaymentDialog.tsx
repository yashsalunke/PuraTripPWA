import React from 'react';
import { Dialog, DialogTitle, DialogContent, DialogActions, Button, Typography } from '@mui/material';

interface DeletePaymentDialogProps {
  open: boolean;
  onClose: () => void;
  onDelete: () => void;
}

const DeletePaymentDialog: React.FC<DeletePaymentDialogProps> = ({ open, onClose, onDelete }) => {
  return (
    <Dialog open={open} onClose={onClose}>
      <DialogTitle>Delete Payment?</DialogTitle>
      <DialogContent>
        <Typography>Are you sure you want to permanently delete this payment? This action cannot be undone.</Typography>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button onClick={onDelete} color="error">Delete</Button>
      </DialogActions>
    </Dialog>
  );
};

export default DeletePaymentDialog;
