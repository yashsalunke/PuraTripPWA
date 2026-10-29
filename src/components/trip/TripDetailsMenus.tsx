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
  canEditExpense: boolean;
  canDeleteExpense: boolean;
  canEditPayment: boolean;
  canDeletePayment: boolean;
}

const TripDetailsMenus: React.FC<Props> = ({ expenseAnchor, paymentAnchor, expense, payment, onCloseExpense, onClosePayment, onEditExpense, onEditPayment, onDeleteExpense, onDeletePayment, canEditExpense, canDeleteExpense, canEditPayment, canDeletePayment }) => (
  <>
    <Menu anchorEl={expenseAnchor} open={Boolean(expenseAnchor)} onClose={onCloseExpense}>
      {canEditExpense && <MenuItem onClick={() => { if (expense) onEditExpense(expense); onCloseExpense(); }}><EditIcon sx={{ mr: 1 }} /> Edit</MenuItem>}
      {canDeleteExpense && <MenuItem onClick={() => { if (expense) onDeleteExpense(expense.id); onCloseExpense(); }}><DeleteIcon sx={{ mr: 1 }} /> Delete</MenuItem>}
    </Menu>
    <Menu anchorEl={paymentAnchor} open={Boolean(paymentAnchor)} onClose={onClosePayment}>
      {canEditPayment && <MenuItem onClick={() => { if (payment) onEditPayment(payment); onClosePayment(); }}><EditIcon sx={{ mr: 1 }} /> Edit</MenuItem>}
      {canDeletePayment && <MenuItem onClick={() => { if (payment) onDeletePayment(payment.id); onClosePayment(); }}><DeleteIcon sx={{ mr: 1 }} /> Delete</MenuItem>}
    </Menu>
  </>
);

export default TripDetailsMenus;
