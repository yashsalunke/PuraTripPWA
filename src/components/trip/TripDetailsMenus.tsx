import React from 'react';
import { Menu, MenuItem } from '@mui/material';
import { Delete as DeleteIcon, Edit as EditIcon } from '@mui/icons-material';

interface Props {
  expenseAnchor: HTMLElement | null;
  paymentAnchor: HTMLElement | null;
  expense: { id: string } | null;
  payment: { id: string } | null;
  onCloseExpense: () => void;
  onClosePayment: () => void;
  onEditExpense: (expense: { id: string }) => void;
  onEditPayment: (payment: { id: string }) => void;
  onDeleteExpense: (id: string) => void;
  onDeletePayment: (id: string) => void;
}

const TripDetailsMenus: React.FC<Props> = ({ expenseAnchor, paymentAnchor, expense, payment, onCloseExpense, onClosePayment, onEditExpense, onEditPayment, onDeleteExpense, onDeletePayment }) => (
  <>
    <Menu anchorEl={expenseAnchor} open={Boolean(expenseAnchor)} onClose={onCloseExpense}>
      <MenuItem onClick={() => { if (expense) onEditExpense(expense); onCloseExpense(); }}><EditIcon sx={{ mr: 1 }} /> Edit</MenuItem>
      <MenuItem onClick={() => { if (expense) onDeleteExpense(expense.id); onCloseExpense(); }}><DeleteIcon sx={{ mr: 1 }} /> Delete</MenuItem>
    </Menu>
    <Menu anchorEl={paymentAnchor} open={Boolean(paymentAnchor)} onClose={onClosePayment}>
      <MenuItem onClick={() => { if (payment) onEditPayment(payment); onClosePayment(); }}><EditIcon sx={{ mr: 1 }} /> Edit</MenuItem>
      <MenuItem onClick={() => { if (payment) onDeletePayment(payment.id); onClosePayment(); }}><DeleteIcon sx={{ mr: 1 }} /> Delete</MenuItem>
    </Menu>
  </>
);

export default TripDetailsMenus;
