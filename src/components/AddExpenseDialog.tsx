import React from 'react';
import { Dialog, DialogTitle, DialogContent, DialogActions, Button, TextField, FormControl, InputLabel, Select, MenuItem as MuiMenuItem, Typography, Checkbox, FormGroup, FormControlLabel, FormHelperText } from '@mui/material';

interface Trip {
  users: string[];
}

interface Expense {
  id: string;
  description: string;
  amount: number;
  paidBy: string;
  splitWith?: string[];
  category?: string;
}

interface AddExpenseDialogProps {
  open: boolean;
  onClose: () => void;
  editingExpense: Expense | null;
  expenseDesc: string;
  setExpenseDesc: (value: string) => void;
  expenseAmount: string;
  setExpenseAmount: (value: string) => void;
  expenseCategory: string;
  setExpenseCategory: (value: string) => void;
  expensePaidBy: string;
  setExpensePaidBy: (value: string) => void;
  expenseSplitWith: string[];
  setExpenseSplitWith: (value: string[]) => void;
  trip: Trip;
  getUserName: (email: string) => string;
  expenseDescError: string;
  expenseAmountError: string;
  expensePaidByError: string;
  expenseSplitWithError: string;
  onAddExpense: () => void;
  submitting?: boolean;
}

const AddExpenseDialog: React.FC<AddExpenseDialogProps> = ({
  open,
  onClose,
  editingExpense,
  expenseDesc,
  setExpenseDesc,
  expenseAmount,
  setExpenseAmount,
  expenseCategory,
  setExpenseCategory,
  expensePaidBy,
  setExpensePaidBy,
  expenseSplitWith,
  setExpenseSplitWith,
  trip,
  getUserName,
  expenseDescError,
  expenseAmountError,
  expensePaidByError,
  expenseSplitWithError,
  onAddExpense,
  submitting = false,
}) => {
  const handleSplitWithToggle = (email: string) => {
    if (expenseSplitWith.includes(email)) {
      setExpenseSplitWith(expenseSplitWith.filter(selectedEmail => selectedEmail !== email));
      return;
    }

    setExpenseSplitWith([...expenseSplitWith, email]);
  };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>{editingExpense ? 'Edit Expense' : 'Add New Expense'}</DialogTitle>
      <DialogContent>
        <TextField
          autoFocus
          margin="dense"
          label="What was this for?"
          fullWidth
          value={expenseDesc}
          onChange={(e) => setExpenseDesc(e.target.value)}
          error={!!expenseDescError}
          helperText={expenseDescError}
        />
        <TextField
          margin="dense"
          label="Amount"
          type="number"
          fullWidth
          value={expenseAmount}
          onChange={(e) => setExpenseAmount(e.target.value)}
          InputProps={{
            startAdornment: <Typography sx={{ mr: 1 }}>₹</Typography>,
          }}
          error={!!expenseAmountError}
          helperText={expenseAmountError}
        />
        <FormControl fullWidth margin="dense">
          <InputLabel>Category</InputLabel>
          <Select
            value={expenseCategory}
            label="Category"
            onChange={(e) => setExpenseCategory(e.target.value)}
          >
            <MuiMenuItem value="Food">Food</MuiMenuItem>
            <MuiMenuItem value="Transport">Transport</MuiMenuItem>
            <MuiMenuItem value="Tickets">Tickets</MuiMenuItem>
            <MuiMenuItem value="Accommodation">Accommodation</MuiMenuItem>
            <MuiMenuItem value="Shopping">Shopping</MuiMenuItem>
            <MuiMenuItem value="Other">Other</MuiMenuItem>
          </Select>
        </FormControl>
        <FormControl fullWidth margin="dense" error={!!expensePaidByError}>
          <InputLabel>Paid by</InputLabel>
          <Select
            value={expensePaidBy}
            label="Paid by"
            onChange={(e) => setExpensePaidBy(e.target.value)}
          >
            {trip?.users.map(email => (
              <MuiMenuItem key={email} value={email}>{getUserName(email)}</MuiMenuItem>
            ))}
          </Select>
          {expensePaidByError && <Typography variant="caption" color="error" sx={{ mt: 1, ml: 2 }}>{expensePaidByError}</Typography>}
        </FormControl>
        <FormControl fullWidth margin="dense" error={!!expenseSplitWithError}>
          <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 0.75 }}>
            Split with
          </Typography>
          <FormGroup
            sx={{
              border: 1,
              borderColor: expenseSplitWithError ? 'error.main' : 'divider',
              borderRadius: 1,
              px: 1,
              py: 0.5,
              maxHeight: 240,
              overflowY: 'auto',
            }}
          >
            {trip?.users.map(email => (
              <FormControlLabel
                key={email}
                control={
                  <Checkbox
                    checked={expenseSplitWith.includes(email)}
                    onChange={() => handleSplitWithToggle(email)}
                  />
                }
                label={getUserName(email)}
                sx={{
                  mx: 0,
                  borderRadius: 1,
                  '&:hover': { bgcolor: 'action.hover' },
                }}
              />
            ))}
          </FormGroup>
          {expenseSplitWithError && <FormHelperText>{expenseSplitWithError}</FormHelperText>}
        </FormControl>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={submitting}>Cancel</Button>
        <Button onClick={onAddExpense} disabled={submitting || !expenseDesc || !expenseAmount}>{editingExpense ? 'Save' : 'Add'}</Button>
      </DialogActions>
    </Dialog>
  );
};

export default AddExpenseDialog;
