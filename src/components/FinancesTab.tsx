import React from 'react';
import { Typography, Card, CardContent, Button, Box, Paper, Grow, Avatar, IconButton } from '@mui/material';
import { AttachMoney, ReceiptLong, MoreVert as MoreVertIcon } from '@mui/icons-material';

interface Expense {
  id: string;
  description: string;
  amount: number;
  paidBy: string;
  splitWith?: string[];
  timestamp: any;
  category?: string;
}

interface Payment {
  id: string;
  fromUser: string;
  toUser: string;
  amount: number;
  timestamp: any;
  method?: string;
}

interface Trip {
  id: string;
  name: string;
  users: string[];
  createdBy: string;
}

interface FinancesTabProps {
  trip: Trip;
  expenses: Expense[];
  payments: Payment[];
  getUserName: (email: string) => string;
  calculateBalances: () => Record<string, number>;
  calculateSettlementSuggestions: () => Array<{ from: string; to: string; amount: number }>;
  onExpenseMenuOpen: (event: React.MouseEvent<HTMLElement>, expense: Expense) => void;
  onSettlementClick?: (from: string, to: string, amount: number) => void;
}

const FinancesTab: React.FC<FinancesTabProps> = ({
  trip,
  expenses,
  payments,
  getUserName,
  calculateBalances,
  calculateSettlementSuggestions,
  onExpenseMenuOpen,
  onSettlementClick,
}) => {
  const getCategoryIcon = (category: string) => {
    switch (category) {
      case 'Food': return '🍽️';
      case 'Transport': return '🚗';
      case 'Tickets': return '🎫';
      case 'Accommodation': return '🏨';
      case 'Shopping': return '🛒';
      default: return '📦';
    }
  };

  return (
    <Box>
      <Typography variant="h5" sx={{ mb: 3, display: 'flex', alignItems: 'center', fontWeight: 600 }}>
        <AttachMoney sx={{ mr: 2, color: 'primary.main' }} />
        Trip Finances
      </Typography>

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' }, gap: 4 }}>
        <Box>
          <Box sx={{ mb: 4 }}>
            <Typography variant="h6" sx={{ mb: 2 }}>Current Balances</Typography>
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(3, 1fr)' }, gap: 2 }}>
              {Object.entries(calculateBalances()).map(([email, balance]) => (
                <Card key={email} elevation={2} sx={{ borderRadius: 3, p: 2 }}>
                  <Typography variant="body1">{getUserName(email)}</Typography>
                  <Typography variant="h6" sx={{ color: balance >= 0 ? 'green' : 'red', fontWeight: 'bold' }}>
                    {balance >= 0 ? `Owed ₹${balance.toFixed(2)}` : `Owes ₹${Math.abs(balance).toFixed(2)}`}
                  </Typography>
                </Card>
              ))}
            </Box>
          </Box>
          <Box sx={{ mb: 4 }}>
            <Typography variant="h6" sx={{ mb: 2 }}>How to Settle Up</Typography>
            {(() => {
              const suggestions = calculateSettlementSuggestions();
              if (suggestions.length === 0) {
                return (
                  <Grow in={true}>
                    <Paper elevation={1} sx={{ p: 4, textAlign: 'center', borderRadius: 3, bgcolor: 'background.paper' }}>
                      <AttachMoney sx={{ fontSize: 48, color: 'text.secondary', mb: 2 }} />
                      <Typography variant="h6" color="text.secondary">
                        All debts are settled! Everyone is even.
                      </Typography>
                    </Paper>
                  </Grow>
                );
              }
              return (
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                  {suggestions.map((suggestion, index) => (
                    <Grow in={true} style={{ transformOrigin: '0 0 0' }} timeout={300 + index * 100} key={`${suggestion.from}-${suggestion.to}-${suggestion.amount}`}>
                      <Card elevation={2} sx={{ borderRadius: 3, p: 3 }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                          <Box sx={{ display: 'flex', alignItems: 'center', flex: 1 }}>
                            <Avatar sx={{ mr: 2, bgcolor: 'primary.main' }}>
                              <AttachMoney />
                            </Avatar>
                            <Box>
                              <Typography variant="h6">
                                {getUserName(suggestion.from)} pays {getUserName(suggestion.to)}
                              </Typography>
                              <Typography variant="body2" color="text.secondary">
                                Suggested settlement
                              </Typography>
                            </Box>
                          </Box>
                          <Box sx={{ textAlign: 'right' }}>
                            <Typography variant="h5" sx={{ color: 'primary.main', fontWeight: 'bold' }}>
                              ₹{suggestion.amount.toFixed(2)}
                            </Typography>
                            <Button
                              variant="outlined"
                              size="small"
                              sx={{ mt: 1 }}
                              onClick={() => onSettlementClick && onSettlementClick(suggestion.from, suggestion.to, suggestion.amount)}
                            >
                              Mark as Paid
                            </Button>
                          </Box>
                        </Box>
                      </Card>
                    </Grow>
                  ))}
                </Box>
              );
            })()}
          </Box>
          <Box>
            <Typography variant="h6" sx={{ mb: 2 }}>Payment History</Typography>
            {payments.length === 0 ? (
              <Grow in={true}>
                <Paper elevation={1} sx={{ p: 4, textAlign: 'center', borderRadius: 3, bgcolor: 'background.paper' }}>
                  <AttachMoney sx={{ fontSize: 48, color: 'text.secondary', mb: 2 }} />
                  <Typography variant="h6" color="text.secondary">
                    No payments recorded yet. Settle up debts to see them here!
                  </Typography>
                </Paper>
              </Grow>
            ) : (
              payments.map((payment) => (
                <Grow in={true} key={payment.id}>
                  <Card elevation={3} sx={{ mb: 2, borderRadius: 3, transition: 'all 0.3s ease', '&:hover': { elevation: 6 } }}>
                    <CardContent sx={{ p: 3, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <Box sx={{ display: 'flex', alignItems: 'center' }}>
                        <Avatar sx={{ mr: 3, bgcolor: 'primary.main' }}>
                          <AttachMoney />
                        </Avatar>
                        <Box>
                          <Typography variant="h6">{getUserName(payment.fromUser)} paid {getUserName(payment.toUser)}</Typography>
                          <Typography variant="body2" color="text.secondary">
                            {payment.timestamp?.toDate().toLocaleDateString()}
                          </Typography>
                        </Box>
                      </Box>
                      <Typography variant="h5" sx={{ color: 'primary.main', fontWeight: 'bold' }}>
                        ₹{payment.amount.toFixed(2)}
                      </Typography>
                    </CardContent>
                  </Card>
                </Grow>
              ))
            )}
          </Box>
        </Box>

        <Box>
          <Typography variant="h6" sx={{ mb: 2 }}>Expenses</Typography>
          {expenses.length === 0 ? (
            <Grow in={true}>
              <Paper elevation={1} sx={{ p: 4, textAlign: 'center', borderRadius: 3, bgcolor: 'background.paper' }}>
                <ReceiptLong sx={{ fontSize: 48, color: 'text.secondary', mb: 2 }} />
                <Typography variant="h6" color="text.secondary">
                  No expenses added yet
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  Click "Add Expense" to start tracking trip costs.
                </Typography>
              </Paper>
            </Grow>
          ) : (
            expenses.map((expense) => (
              <Grow in={true} key={expense.id}>
                <Card elevation={4} sx={{ borderRadius: 3, transition: 'all 0.3s ease', '&:hover': { elevation: 8, transform: 'translateY(-2px)' }, mb: 2, mt: 1 }}>
                  <CardContent sx={{ p: 3, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', flex: 1 }}>
                      <Avatar sx={{ mr: 3, bgcolor: 'primary.main', width: 56, height: 56 }}>
                        {getCategoryIcon(expense.category || 'Other')}
                      </Avatar>
                      <Box sx={{ flex: 1 }}>
                        <Typography variant="h6" sx={{ fontWeight: 600 }}>{expense.description}</Typography>
                        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                          Paid by: {getUserName(expense.paidBy)}
                        </Typography>
                        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                          Split with: {(expense.splitWith && expense.splitWith.length > 0 ? expense.splitWith : trip.users).map(email => getUserName(email)).join(', ')}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {expense.timestamp?.toDate().toLocaleDateString()}
                        </Typography>
                      </Box>
                    </Box>
                    <Box sx={{ display: 'flex', alignItems: 'center', ml: 2 }}>
                      <Box sx={{ textAlign: 'right', mr: 2 }}>
                        <Typography variant="h4" sx={{ color: 'primary.main', fontWeight: 'bold' }}>
                          ₹{expense.amount.toFixed(2)}
                        </Typography>
                      </Box>
                      <IconButton onClick={(e) => onExpenseMenuOpen(e, expense)} size="small" sx={{ color: 'text.secondary' }}>
                        <MoreVertIcon />
                      </IconButton>
                    </Box>
                  </CardContent>
                </Card>
              </Grow>
            ))
          )}
        </Box>
      </Box>
    </Box>
  );
};

export default FinancesTab;
