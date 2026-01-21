import React from 'react';
import { Dialog, DialogTitle, DialogContent, DialogActions, Button, TextField } from '@mui/material';

interface EditTripNameDialogProps {
  open: boolean;
  onClose: () => void;
  newTripName: string;
  setNewTripName: (value: string) => void;
  editTripNameError: string;
  onSave: () => void;
}

const EditTripNameDialog: React.FC<EditTripNameDialogProps> = ({
  open,
  onClose,
  newTripName,
  setNewTripName,
  editTripNameError,
  onSave,
}) => {
  return (
    <Dialog open={open} onClose={onClose}>
      <DialogTitle>Edit Trip Name</DialogTitle>
      <DialogContent>
        <TextField
          autoFocus
          margin="dense"
          label="Trip Name"
          fullWidth
          variant="outlined"
          value={newTripName}
          onChange={(e) => setNewTripName(e.target.value)}
          error={!!editTripNameError}
          helperText={editTripNameError}
          onKeyPress={(e) => {
            if (e.key === 'Enter') {
              onSave();
            }
          }}
        />
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button onClick={onSave} disabled={!newTripName.trim()}>Save</Button>
      </DialogActions>
    </Dialog>
  );
};

export default EditTripNameDialog;