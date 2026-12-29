import React from 'react';
import { Alert, Box, Button, Checkbox, Divider, FormControl, FormControlLabel, FormGroup, FormHelperText, InputLabel, MenuItem as MuiMenuItem, Select, Stack, TextField, Typography } from '@mui/material';
import ResponsiveFormDialog from './ResponsiveFormDialog';
import { allocateByShares, calculateExpenseShares, paymentEntries, resolveExpenseAllocation, resolveExpensePayers, type ExpensePayerSelection, type SplitMode } from '../utils/tripUtils';

interface Trip {
  users: string[];
}

interface AddExpenseDialogProps {
  open: boolean;
  onClose: () => void;
  editingExpense: { id: string } | null;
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
  expenseSplitMode: SplitMode;
  setExpenseSplitMode: (value: SplitMode) => void;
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
  const trip = { ...rawTrip, users: [...new Set([...rawTrip.users, ...expenseSplitWith])]
    .sort((first, second) => getUserName(first).localeCompare(getUserName(second))) };
  const splitParticipants = expenseSplitMode === 'equal' ? expenseSplitWith : trip.users;
  const splitTotal = splitParticipants.reduce((sum, email) => sum + Number(expenseSplitValues[email] || 0), 0);
  const rawExpenseTotal = Number(expenseAmount || 0);
  const expenseTotal = Math.round(rawExpenseTotal);
  const expenseAmountInvalid = Boolean(expenseAmount && (!Number.isSafeInteger(rawExpenseTotal) || rawExpenseTotal <= 0));
  const formatShare = (value: number) => `₹${Math.round(value).toLocaleString('en-IN')}`;
  const equalShares = Object.fromEntries(calculateExpenseShares(
    { paidBy: '', amount: expenseTotal, splitWith: expenseSplitWith }, trip,
  ).map(({ email, amount }) => [email, amount]));
  const payerOptions = [...new Set([...trip.users, ...expensePayers.payers])];
  const contributions = resolveExpensePayers(rawExpenseTotal, expensePayers);
  const paidAmounts = new Map(contributions.map(row => [row.email, row.amount]));
  const enteredContributionTotal = expensePayers.payers.flatMap(id => paymentEntries(expensePayers, id))
    .reduce((sum, part) => sum + (Number(part) || 0), 0);
  const allocation = resolveExpenseAllocation(rawExpenseTotal, expensePayers, expenseSplitMode, splitParticipants, expenseSplitValues);
  const isFormValid = Boolean(expenseDesc.trim() && allocation);
  const byShares = expenseSplitMode === 'shares';
  const byPercentage = expenseSplitMode === 'percentage';
  const shareAmounts = byShares ? Object.fromEntries(allocateByShares(rawExpenseTotal,
    splitParticipants.filter(id => expenseSplitValues[id] > 0), expenseSplitValues).map(row => [row.email, row.amount])) : {};
  const splitIsComplete = byShares
    ? splitTotal > 0 && splitParticipants.every(id => Number.isSafeInteger(expenseSplitValues[id] ?? 0) && (expenseSplitValues[id] ?? 0) >= 0)
    : splitParticipants.every(id => {
      const n = expenseSplitValues[id] ?? 0;
      return n >= 0 && (byPercentage || Number.isSafeInteger(n));
    }) && (byPercentage ? Math.abs(splitTotal - 100) <= 0.01 : splitTotal === expenseTotal);

  const handleSplitModeChange = (mode: SplitMode) => {
    if (mode === expenseSplitMode) return;
    setExpenseSplitMode(mode);
    setExpenseSplitValues(mode === 'shares' ? Object.fromEntries(expenseSplitWith.map(id => [id, 1])) : {});
  };

  const setPayments = (email: string, parts: string[]) => setExpensePayers({
    ...expensePayers,
    amounts: { ...expensePayers.amounts, [email]: parts[0] },
    extraPayments: { ...expensePayers.extraPayments, [email]: parts.slice(1) },
  });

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
            {expensePayers.payers.length > 0 && (
              <>
                <FormControl fullWidth>
                  <InputLabel id="expense-payer-mode-label">How was it paid?</InputLabel>
                  <Select
                    labelId="expense-payer-mode-label" label="How was it paid?" value={expensePayers.mode}
                    onChange={(event) => setExpensePayers({
                      ...expensePayers,
                      mode: event.target.value as ExpensePayerSelection['mode'],
                    })}
                  >
                    <MuiMenuItem value="equal">{expensePayers.payers.length === 1 ? 'Full amount' : 'Equal amounts'}</MuiMenuItem>
                    <MuiMenuItem value="amount">By custom amount</MuiMenuItem>
                    <MuiMenuItem value="shares">By shares</MuiMenuItem>
                  </Select>
                </FormControl>
                {expensePayers.mode === 'equal' ? (
                  expensePayers.payers.length === 1 ? null : contributions.length > 0 ? (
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
                ) : expensePayers.mode === 'shares' ? (
                  <>
                    <Typography variant="body2">Enter whole shares. Someone with 2 shares paid twice as much as someone with 1.</Typography>
                    {expensePayers.payers.map(email => {
                      const paid = paidAmounts.get(email);
                      return (
                        <Stack key={email} direction="row" alignItems="center" gap={1}>
                          <TextField fullWidth size="small" type="number" label={`Shares paid by ${getUserName(email)}`}
                            inputProps={{ min: 1, step: 1, inputMode: 'numeric' }}
                            value={expensePayers.shares?.[email] ?? 1}
                            onChange={event => setExpensePayers({
                              ...expensePayers, shares: { ...expensePayers.shares, [email]: event.target.value },
                            })} />
                          <Typography variant="body2" sx={{ minWidth: 72, textAlign: 'right' }}>{paid ? formatShare(paid) : '—'}</Typography>
                        </Stack>
                      );
                    })}
                    {!contributions.length && <Alert severity="warning">Use whole shares and allocate at least ₹1 to each payer.</Alert>}
                  </>
                ) : (
                  <>
                    {expensePayers.payers.map(email => {
                      const parts = paymentEntries(expensePayers, email);
                      const name = getUserName(email);
                      return (
                        <Stack key={email} spacing={1}>
                          {parts.map((part, index) => (
                            <Stack key={index} direction="row" gap={1} alignItems="center">
                              <TextField fullWidth label={`Payment ${index + 1} by ${name}`} size="small" type="number"
                                value={part} inputProps={{ min: 1, step: 1, inputMode: 'numeric' }}
                                InputProps={{ startAdornment: <Typography sx={{ mr: 1 }}>₹</Typography> }}
                                error={part !== '' && (!Number.isSafeInteger(Number(part)) || Number(part) <= 0)}
                                onChange={event => setPayments(email, parts.map((value, i) => i === index ? event.target.value : value))}
                              />
                              {parts.length > 1 && <Button color="inherit" aria-label={`Remove payment ${index + 1} by ${name}`}
                                onClick={() => setPayments(email, parts.filter((_, i) => i !== index))}>Remove</Button>}
                            </Stack>
                          ))}
                          <Stack direction="row" alignItems="center" justifyContent="space-between">
                            <Button aria-label={`Add payment by ${name}`} onClick={() => setPayments(email, [...parts, ''])}>+ Add payment</Button>
                            {parts.length > 1 && <Typography variant="body2">{formatShare(parts.reduce((sum, n) => sum + Number(n), 0))}</Typography>}
                          </Stack>
                        </Stack>
                      );
                    })}
                    <Alert severity={contributions.length ? 'success' : 'warning'} aria-live="polite">
                      {formatShare(enteredContributionTotal)} of {formatShare(expenseTotal)} paid.
                      {!contributions.length && ' Enter positive whole rupees that add up to the bill.'}
                    </Alert>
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
            <Select labelId="expense-split-mode-label" label="How should it be split?" value={expenseSplitMode} onChange={(event) => handleSplitModeChange(event.target.value as SplitMode)}>
              <MuiMenuItem value="equal">Equally</MuiMenuItem>
              <MuiMenuItem value="shares">By shares</MuiMenuItem>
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
              <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>{byShares ? 'Whole shares per person. Leave blank or enter 0 to exclude someone.' : byPercentage ? 'Percentages (must total 100%)' : 'Custom amounts (must total the expense)'}</Typography>
              {splitParticipants.map((email) => (
                <Box key={email} sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <TextField
                    fullWidth
                    size="small"
                    label={byShares ? `Shares owed by ${getUserName(email)}` : getUserName(email)}
                    type="number"
                    inputProps={{ min: 0, step: byPercentage ? 0.01 : 1, inputMode: byPercentage ? 'decimal' : 'numeric' }}
                    value={expenseSplitValues[email] ?? ''}
                    onChange={({ target: { value } }) => {
                      const next = { ...expenseSplitValues };
                      if (value === '') delete next[email];
                      else next[email] = Number(value);
                      setExpenseSplitValues(next);
                    }}
                    InputProps={{ endAdornment: <Typography variant="caption">{byShares ? 'shares' : byPercentage ? '%' : '₹'}</Typography> }}
                  />
                  {(byPercentage || byShares) && expenseTotal > 0 && <Typography variant="body2" color="text.secondary" sx={{ minWidth: 72, textAlign: 'right' }}>
                    {formatShare(byShares ? shareAmounts[email] || 0 : expenseTotal * Number(expenseSplitValues[email] || 0) / 100)}
                  </Typography>}
                </Box>
              ))}
              <Alert severity={splitIsComplete ? 'success' : 'warning'} sx={{ position: 'sticky', bottom: 0, zIndex: 1 }}>
                {byShares ? (splitIsComplete ? `${splitTotal} shares in total` : 'Enter at least one share. Use whole numbers only.') : byPercentage ? `${splitTotal.toFixed(2)}% of 100%` : `${formatShare(splitTotal)} of ${formatShare(expenseTotal)}`}
              </Alert>
            </Stack>
          )}
        </Box>
      </Stack>
    </ResponsiveFormDialog>
  );
};

export default AddExpenseDialog;
