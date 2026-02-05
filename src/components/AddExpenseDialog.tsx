import React from 'react';
import { Dialog, DialogTitle, DialogContent, DialogActions, Button, TextField, FormControl, InputLabel, Select, MenuItem as MuiMenuItem, Typography, Checkbox, ListItemText } from '@mui/material';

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
}) => {
  return (
    <Dialog open={open} onClose={onClose}>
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
          <InputLabel>Split with</InputLabel>
          <Select
            multiple
            value={expenseSplitWith}
            label="Split with"
            onChange={(e) => setExpenseSplitWith(e.target.value as string[])}
            renderValue={(selected) => (selected as string[]).map(email => getUserName(email)).join(', ')}
          >
            {trip?.users.map(email => {
              const checked = expenseSplitWith.includes(email);
              return (
                <MuiMenuItem
                  key={email}
                  value={email}
                  sx={{ bgcolor: checked ? 'primary.light' : 'inherit' }}
                >
                  <Checkbox checked={checked} sx={{ mr: 1 }} />
                  <ListItemText>{getUserName(email)}</ListItemText>
                </MuiMenuItem>
              );
            })}
          </Select>
          {expenseSplitWithError && <Typography variant="caption" color="error" sx={{ mt: 1, ml: 2 }}>{expenseSplitWithError}</Typography>}
        </FormControl>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button onClick={onAddExpense} disabled={!expenseDesc || !expenseAmount}>{editingExpense ? 'Save' : 'Add'}</Button>
      </DialogActions>
    </Dialog>
  );
};

export default AddExpenseDialog;