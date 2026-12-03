import React from 'react';
import { Alert, Box, Button, Checkbox, Divider, FormControl, FormControlLabel, FormGroup, FormHelperText, InputLabel, MenuItem as MuiMenuItem, Select, Stack, TextField, Typography } from '@mui/material';
import ResponsiveFormDialog from './ResponsiveFormDialog';
import { calculateExpenseShares, resolveExpensePayers, type ExpensePayerSelection } from '../utils/tripUtils';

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
  expensePayers: ExpensePayerSelection;
  setExpensePayers: (value: ExpensePayerSelection) => void;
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
  expensePayers,
  setExpensePayers,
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
  const rawExpenseTotal = Number(expenseAmount || 0);
  const expenseTotal = Math.round(rawExpenseTotal);
  const expenseAmountInvalid = Boolean(expenseAmount && (!Number.isSafeInteger(rawExpenseTotal) || rawExpenseTotal <= 0));
  const splitTarget = expenseSplitMode === 'percentage' ? 100 : expenseTotal;
  const formatShare = (value: number) => `₹${Math.round(value).toLocaleString('en-IN')}`;
  const equalShares = Object.fromEntries(calculateExpenseShares(
    { paidBy: '', amount: expenseTotal, splitWith: expenseSplitWith }, trip,
  ).map(({ email, amount }) => [email, amount]));
  const payerOptions = [...new Set([...trip.users, ...expensePayers.payers])];
  const contributions = resolveExpensePayers(rawExpenseTotal, expensePayers);
  const enteredContributionTotal = expensePayers.payers.reduce((sum, email) => sum + (Number(expensePayers.amounts[email]) || 0), 0);
  const splitValuesValid = expenseSplitMode === 'equal'
    ? expenseSplitWith.length > 0
    : splitParticipants.length > 0
      && splitParticipants.every((email) => {
        const value = Number(expenseSplitValues[email] ?? 0);
        return Number.isFinite(value) && value >= 0 && (expenseSplitMode === 'percentage' || Number.isInteger(value));
      })
      && Math.abs(splitTotal - splitTarget) <= 0.01;
  const isFormValid = Boolean(
    expenseDesc.trim()
    && Number.isFinite(rawExpenseTotal)
    && Number.isSafeInteger(rawExpenseTotal)
    && expenseTotal > 0
    && contributions.length > 0
    && splitValuesValid
  );
  const splitIsComplete = Math.abs(splitTotal - splitTarget) <= 0.01;

  const handleSplitModeChange = (mode: 'equal' | 'percentage' | 'amount') => {
    setExpenseSplitMode(mode);
    if (mode !== 'equal') setExpenseSplitWith(trip.users);
  };

  const handleSplitWithToggle = (email: string) => {
    if (expenseSplitWith.includes(email)) {
      setExpenseSplitWith(expenseSplitWith.filter((selectedEmail) => selectedEmail !== email));
      return;
    }
    setExpenseSplitWith([...expenseSplitWith, email]);
    setExpenseSplitValues({ ...expenseSplitValues, [email]: 0 });
  };

  return (
    <ResponsiveFormDialog
      open={open}
      onClose={onClose}
      title={editingExpense ? 'Edit expense' : 'Add an expense'}
      submitting={submitting}
      actions={(
        <>
          <Button color="inherit" onClick={onClose} disabled={submitting}>Cancel</Button>
          <Button variant="contained" onClick={onAddExpense} disabled={submitting || !isFormValid}>{submitting ? 'Saving…' : editingExpense ? 'Save expense' : 'Add expense'}</Button>
        </>
      )}
    >
      <Stack spacing={2.25}>
        {!editingExpense && <Alert severity="info">Choose who paid the bill, then choose who shares the cost.</Alert>}
        <Box component="section">
          <Typography variant="subtitle2" color="primary" sx={{ fontWeight: 600, mb: 1 }}>Expense details</Typography>
          <Stack spacing={1.25}>
            <TextField
              autoFocus
              label="What was this for?"
              fullWidth
              value={expenseDesc}
              onChange={(event) => setExpenseDesc(event.target.value)}
              error={Boolean(expenseDescError)}
              helperText={expenseDescError}
            />
            <TextField
              label="Amount"
              type="number"
              inputProps={{ min: 1, step: 1, inputMode: 'numeric', pattern: '[0-9]*' }}
              fullWidth
              value={expenseAmount}
              onChange={(event) => setExpenseAmount(event.target.value)}
              InputProps={{ startAdornment: <Typography sx={{ mr: 1 }}>₹</Typography> }}
              error={Boolean(expenseAmountError || expenseAmountInvalid)}
              helperText={expenseAmountError || (expenseAmountInvalid ? 'Enter a positive whole-rupee amount' : 'Whole rupees only')}
            />
            <FormControl fullWidth>
              <InputLabel>Category</InputLabel>
              <Select value={expenseCategory} label="Category" onChange={(event) => setExpenseCategory(event.target.value)}>
                {['Food', 'Transport', 'Tickets', 'Accommodation', 'Shopping', 'Other'].map((category) => <MuiMenuItem key={category} value={category}>{category}</MuiMenuItem>)}
              </Select>
            </FormControl>
          </Stack>
        </Box>

        <Divider />

        <Box component="section">
          <Typography variant="subtitle2" color="primary" sx={{ fontWeight: 600, mb: 1 }}>Who paid?</Typography>
          <Stack spacing={1.5}>
            <FormControl fullWidth error={Boolean(expensePaidByError)}>
              <InputLabel id="expense-payers-label">Paid by</InputLabel>
              <Select
                multiple labelId="expense-payers-label" label="Paid by" value={expensePayers.payers}
                aria-describedby="expense-payers-help"
                renderValue={(selected) => selected.map(getUserName).join(', ')}
                onChange={({ target: { value } }) => setExpensePayers({
                  ...expensePayers,
                  payers: typeof value === 'string' ? value.split(',') : value,
                })}
              >
                {payerOptions.map((email) => (
                  <MuiMenuItem key={email} value={email} sx={{ minHeight: 44 }}>
                    <Checkbox tabIndex={-1} checked={expensePayers.payers.includes(email)} slotProps={{ input: { 'aria-hidden': true } }} />
                    {getUserName(email)}
                  </MuiMenuItem>
                ))}
              </Select>
              <FormHelperText id="expense-payers-help">{expensePaidByError || 'Select everyone who paid part of the bill'}</FormHelperText>
            </FormControl>
            {expensePayers.payers.length > 1 && (
              <>
                <FormControl fullWidth>
                  <InputLabel id="expense-payer-mode-label">How much did each person pay?</InputLabel>
                  <Select
                    labelId="expense-payer-mode-label" label="How much did each person pay?" value={expensePayers.mode}
                    onChange={(event) => setExpensePayers({
                      ...expensePayers,
                      mode: event.target.value as ExpensePayerSelection['mode'],
                    })}
                  >
                    <MuiMenuItem value="equal">Equal amounts</MuiMenuItem>
                    <MuiMenuItem value="amount">Different amounts</MuiMenuItem>
                  </Select>
                </FormControl>
                {expensePayers.mode === 'equal' ? (
                  contributions.length > 0 ? (
                    <Stack spacing={0.5}>
                      {contributions.map(({ email, amount }) => (
                        <Stack key={email} direction="row" justifyContent="space-between" gap={2}>
                          <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>{getUserName(email)}</Typography>
                          <Typography variant="body2">{formatShare(amount)}</Typography>
                        </Stack>
                      ))}
                    </Stack>
                  ) : (
                    <Typography variant="body2" color="text.secondary">Enter a total of at least {formatShare(expensePayers.payers.length)} for these payers</Typography>
                  )
                ) : (
                  <>
                    {expensePayers.payers.map((email) => (
                      <TextField
                        key={email} fullWidth label={`Amount paid by ${getUserName(email)}`} size="small" type="number"
                        value={expensePayers.amounts[email] ?? ''}
                        inputProps={{ min: 1, step: 1, inputMode: 'numeric' }}
                        InputProps={{ startAdornment: <Typography sx={{ mr: 1 }}>₹</Typography> }}
                        onChange={(event) => setExpensePayers({
                          ...expensePayers,
                          amounts: { ...expensePayers.amounts, [email]: event.target.value },
                        })}
                      />
                    ))}
                    <Typography variant="body2" color="text.secondary" aria-live="polite">
                      {formatShare(enteredContributionTotal)} of {formatShare(expenseTotal)} entered. Each payer must have a positive whole-rupee amount.
                    </Typography>
                  </>
                )}
              </>
            )}
          </Stack>
        </Box>

        <Divider />

        <Box component="section">
          <Typography variant="subtitle2" color="primary" sx={{ fontWeight: 600, mb: 1 }}>Who shares this expense?</Typography>
          <FormControl fullWidth>
            <InputLabel id="expense-split-mode-label">How should it be split?</InputLabel>
            <Select labelId="expense-split-mode-label" label="How should it be split?" value={expenseSplitMode} onChange={(event) => handleSplitModeChange(event.target.value as 'equal' | 'percentage' | 'amount')}>
              <MuiMenuItem value="equal">Equally</MuiMenuItem>
              <MuiMenuItem value="percentage">By percentage</MuiMenuItem>
              <MuiMenuItem value="amount">By custom amount</MuiMenuItem>
            </Select>
          </FormControl>

          {expenseSplitMode === 'equal' && (
            <FormControl fullWidth error={Boolean(expenseSplitWithError)} sx={{ mt: 1.5 }}>
              <Stack direction="row" alignItems="center" justifyContent="space-between" gap={1} sx={{ mb: 0.75 }}>
                <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>Split with</Typography>
                <Stack direction="row" spacing={0.5}>
                  <Button size="small" onClick={() => setExpenseSplitWith(trip.users)} disabled={expenseSplitWith.length === trip.users.length}>Select all</Button>
                  <Button size="small" color="inherit" onClick={() => setExpenseSplitWith([])} disabled={expenseSplitWith.length === 0}>Clear</Button>
                </Stack>
              </Stack>
              <FormGroup sx={{ border: 1, borderColor: expenseSplitWithError ? 'error.main' : 'divider', borderRadius: 1.5, px: 1, py: 0.5 }}>
                {trip.users.map((email) => (
                  <FormControlLabel
                    key={email}
                    control={<Checkbox checked={expenseSplitWith.includes(email)} onChange={() => handleSplitWithToggle(email)} sx={{ flexShrink: 0, p: 0.75 }} />}
                    label={<Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', gap: 1 }}><span>{getUserName(email)}</span>{expenseTotal > 0 && expenseSplitWith.includes(email) && <Typography variant="body2" color="text.secondary">{formatShare(equalShares[email] || 0)}</Typography>}</Box>}
                    sx={{ mx: 0, my: 0.25, width: '100%', minHeight: 44, borderRadius: 1, '& .MuiFormControlLabel-label': { minWidth: 0, flex: 1, lineHeight: 1.35, overflowWrap: 'anywhere' }, '&:hover': { bgcolor: 'action.hover' } }}
                  />
                ))}
              </FormGroup>
              {expenseSplitWithError && <FormHelperText>{expenseSplitWithError}</FormHelperText>}
              <Alert severity={expenseSplitWith.length > 0 ? 'info' : 'warning'} sx={{ mt: 1 }}>
                {expenseSplitWith.length > 0 ? `Shared between ${expenseSplitWith.length} ${expenseSplitWith.length === 1 ? 'person' : 'people'}` : 'Select at least one person.'}
              </Alert>
            </FormControl>
          )}

          {expenseSplitMode !== 'equal' && splitParticipants.length > 0 && (
            <Stack spacing={0.75} sx={{ mt: 1.5 }}>
              <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>{expenseSplitMode === 'percentage' ? 'Percentages (must total 100%)' : 'Custom amounts (must total the expense)'}</Typography>
              {splitParticipants.map((email) => (
                <Box key={email} sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <TextField
                    fullWidth
                    size="small"
                    label={getUserName(email)}
                    type="number"
                    inputProps={{ min: 0, step: expenseSplitMode === 'percentage' ? 0.01 : 1, inputMode: 'decimal' }}
                    value={expenseSplitValues[email] ?? ''}
                    onChange={(event) => setExpenseSplitValues({ ...expenseSplitValues, [email]: Number(event.target.value) })}
                    InputProps={{ endAdornment: <Typography variant="caption">{expenseSplitMode === 'percentage' ? '%' : '₹'}</Typography> }}
                  />
                  {expenseSplitMode === 'percentage' && expenseTotal > 0 && <Typography variant="body2" color="text.secondary" sx={{ minWidth: 80, textAlign: 'right' }}>{formatShare(expenseTotal * Number(expenseSplitValues[email] || 0) / 100)}</Typography>}
                </Box>
              ))}
              <Alert severity={splitIsComplete ? 'success' : 'warning'} sx={{ position: 'sticky', bottom: 0, zIndex: 1 }}>
                Total: {expenseSplitMode === 'percentage' ? `${splitTotal.toFixed(2)}% of 100%` : `${formatShare(splitTotal)} of ${formatShare(expenseTotal)}`}
              </Alert>
            </Stack>
          )}
        </Box>
      </Stack>
    </ResponsiveFormDialog>
  );
};

export default AddExpenseDialog;
