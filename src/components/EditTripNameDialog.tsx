import React from 'react';
import { Button, TextField } from '@mui/material';
import ResponsiveFormDialog from './ResponsiveFormDialog';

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
    <ResponsiveFormDialog
      open={open}
      onClose={onClose}
      title="Edit trip name"
      maxWidth="xs"
      actions={<><Button onClick={onClose}>Cancel</Button><Button variant="contained" onClick={onSave} disabled={!newTripName.trim()}>Save</Button></>}
    >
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
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              onSave();
            }
          }}
        />
    </ResponsiveFormDialog>
  );
};

export default EditTripNameDialog;
