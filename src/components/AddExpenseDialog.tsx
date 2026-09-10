import React from 'react';
import { Dialog, DialogTitle, DialogContent, DialogActions, Button, TextField, FormControl, InputLabel, Select, MenuItem as MuiMenuItem, Typography, Checkbox, FormGroup, FormControlLabel, FormHelperText, Box } from '@mui/material';

interface Trip {
  users: string[];
}

interface Expense {
  id: string;
  description: string;
  amount: number;
  paidBy: string;
  splitWith?: string[];
  splitMode?: 'equal' | 'percentage' | 'amount';
  splitValues?: Record<string, number>;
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
  expenseSplitMode: 'equal' | 'percentage' | 'amount';
  setExpenseSplitMode: (value: 'equal' | 'percentage' | 'amount') => void;
  expenseSplitValues: Record<string, number>;
  setExpenseSplitValues: (value: Record<string, number>) => void;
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
  trip: rawTrip,
  getUserName,
  expenseDescError,
  expenseAmountError,
  expensePaidByError,
  expenseSplitWithError,
  expenseSplitMode,
  setExpenseSplitMode,
  expenseSplitValues,
  setExpenseSplitValues,
  onAddExpense,
  submitting = false,
}) => {
  const trip = { ...rawTrip, users: [...rawTrip.users].sort((first, second) => getUserName(first).localeCompare(getUserName(second))) };
  const splitParticipants = expenseSplitMode === 'equal' ? expenseSplitWith : trip.users;
  const splitTotal = splitParticipants.reduce((sum, email) => sum + Number(expenseSplitValues[email] || 0), 0);
  const expenseTotal = Number(expenseAmount || 0);
  const splitTarget = expenseSplitMode === 'percentage' ? 100 : expenseTotal;
  const formatShare = (value: number) => `₹${value.toFixed(2)}`;
  const equalShare = expenseSplitWith.length > 0 ? expenseTotal / expenseSplitWith.length : 0;
  const splitValuesValid = expenseSplitMode === 'equal'
    ? expenseSplitWith.length > 0
    : splitParticipants.length > 0
      && splitParticipants.every((email) => Number.isFinite(Number(expenseSplitValues[email])) && Number(expenseSplitValues[email]) >= 0)
      && Math.abs(splitTotal - splitTarget) <= 0.01;
  const isFormValid = Boolean(
    expenseDesc.trim()
    && Number.isFinite(expenseTotal)
    && expenseTotal > 0
    && expensePaidBy
    && splitValuesValid
  );

  const handleSplitModeChange = (mode: 'equal' | 'percentage' | 'amount') => {
    setExpenseSplitMode(mode);
    if (mode !== 'equal') setExpenseSplitWith(trip.users);
  };

  const handleSplitWithToggle = (email: string) => {
    if (expenseSplitWith.includes(email)) {
      setExpenseSplitWith(expenseSplitWith.filter(selectedEmail => selectedEmail !== email));
      return;
    }

    setExpenseSplitWith([...expenseSplitWith, email]);
    setExpenseSplitValues({ ...expenseSplitValues, [email]: expenseSplitMode === 'percentage' ? 0 : 0 });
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
          inputProps={{ step: 1 }}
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
        <FormControl fullWidth margin="dense">
          <InputLabel id="expense-split-mode-label">Split amounts</InputLabel>
          <Select
            labelId="expense-split-mode-label"
            label="Split amounts"
            value={expenseSplitMode}
            onChange={(event) => handleSplitModeChange(event.target.value as 'equal' | 'percentage' | 'amount')}
          >
            <MuiMenuItem value="equal">Equally</MuiMenuItem>
            <MuiMenuItem value="percentage">By percentage</MuiMenuItem>
            <MuiMenuItem value="amount">By custom amount</MuiMenuItem>
          </Select>
        </FormControl>
        {expenseSplitMode === 'equal' && <FormControl fullWidth margin="dense" error={!!expenseSplitWithError}>
          <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 0.75 }}>
            Split with
          </Typography>
          <FormGroup
            sx={{
              border: 1,
              borderColor: expenseSplitWithError ? 'error.main' : 'divider',
              borderRadius: 1,
              display: 'flex',
              flexDirection: 'column',
              flexWrap: 'nowrap',
              px: 1,
              py: 0.5,
              maxHeight: { xs: 220, sm: 260 },
              overflowY: 'auto',
              overflowX: 'hidden',
            }}
          >
            {trip?.users.map(email => (
              <FormControlLabel
                key={email}
                control={
                  <Checkbox
                    checked={expenseSplitWith.includes(email)}
                    onChange={() => handleSplitWithToggle(email)}
                    sx={{
                      flexShrink: 0,
                      p: 0.75,
                    }}
                  />
                }
                label={(
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', gap: 1 }}>
                    <span>{getUserName(email)}</span>
                    {expenseTotal > 0 && <Typography variant="body2" color="text.secondary">{formatShare(equalShare)}</Typography>}
                  </Box>
                )}
                sx={{
                  mx: 0,
                  my: 0.25,
                  width: '100%',
                  minHeight: 40,
                  alignItems: 'center',
                  borderRadius: 1,
                  '& .MuiFormControlLabel-label': {
                    minWidth: 0,
                    lineHeight: 1.35,
                    overflowWrap: 'anywhere',
                  },
                  '&:hover': { bgcolor: 'action.hover' },
                }}
              />
            ))}
          </FormGroup>
          {expenseSplitWithError && <FormHelperText>{expenseSplitWithError}</FormHelperText>}
        </FormControl>
        }
        {expenseSplitMode !== 'equal' && splitParticipants.length > 0 && (
          <FormControl fullWidth margin="dense">
            <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 0.5 }}>
              {expenseSplitMode === 'percentage' ? 'Percentages (must total 100%)' : 'Custom amounts (must total the expense)'}
            </Typography>
                        {splitParticipants.map((email) => (
              <Box key={email} sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <TextField
                  fullWidth
                  size="small"
                  margin="dense"
                  label={getUserName(email)}
                  type="number"
                  inputProps={{ min: 0, step: 0.01 }}
                  value={expenseSplitValues[email] ?? ''}
                  onChange={(event) => setExpenseSplitValues({ ...expenseSplitValues, [email]: Number(event.target.value) })}
                  InputProps={{ endAdornment: <Typography variant="caption">{expenseSplitMode === 'percentage' ? '%' : '₹'}</Typography> }}
                />
                {expenseSplitMode === 'percentage' && expenseTotal > 0 && (
                  <Typography variant="body2" color="text.secondary" sx={{ minWidth: 80, textAlign: 'right' }}>
                    {formatShare(expenseTotal * Number(expenseSplitValues[email] || 0) / 100)}
                  </Typography>
                )}
              </Box>
            ))}
          </FormControl>
        )}
        {expenseSplitMode !== 'equal' && (
          <Typography variant="body2" sx={{ mt: 0.5, fontWeight: 700 }} color={Math.abs(splitTotal - (expenseSplitMode === 'percentage' ? 100 : expenseTotal)) <= 0.01 ? 'success.main' : 'error.main'}>
            Total: {expenseSplitMode === 'percentage' ? `${splitTotal.toFixed(2)}% of 100%` : `₹${splitTotal.toFixed(2)} of ₹${expenseTotal.toFixed(2)}`}
          </Typography>
        )}
        {expenseSplitMode === 'percentage' && (
          <Typography variant="caption" color="text.secondary">Enter percentages for all participants. The total must be exactly 100% of the expense.</Typography>
        )}
        {expenseSplitMode === 'amount' && (
          <Typography variant="caption" color="text.secondary">Enter custom amounts for all participants. Their total must exactly equal the expense amount.</Typography>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={submitting}>Cancel</Button>
        <Button onClick={onAddExpense} disabled={submitting || !isFormValid}>{editingExpense ? 'Save' : 'Add'}</Button>
      </DialogActions>
    </Dialog>
  );
};

export default AddExpenseDialog;
