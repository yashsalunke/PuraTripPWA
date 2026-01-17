// src/pages/TripDetails.tsx
import React, { useEffect, useState } from 'react';
import { Typography, Card, CardContent, Button, Box, Paper, Tabs, Tab, Dialog, DialogTitle, DialogContent, DialogActions, TextField, IconButton, Avatar, AppBar, Toolbar, Menu, MenuItem, Chip, ImageList, ImageListItem, Fade, Grow, Select, MenuItem as MuiMenuItem, FormControl, InputLabel, Divider } from '@mui/material';
import { ArrowBack as ArrowBackIcon, Share as ShareIcon, MoreVert as MoreVertIcon, Receipt as ReceiptIcon, People as PeopleIcon, PermMedia as PermMediaIcon, Restaurant as RestaurantIcon, DirectionsCar as TransportIcon, ConfirmationNumber as TicketsIcon, Hotel as AccommodationIcon, ShoppingCart as ShoppingIcon, MoreHoriz as OtherIcon, Edit as EditIcon, Delete as DeleteIcon, AttachMoney as AttachMoneyIcon } from '@mui/icons-material';
import { useParams, useNavigate } from 'react-router-dom';
import { doc, onSnapshot, collection, addDoc, Timestamp, query, orderBy, updateDoc, deleteDoc } from 'firebase/firestore';
import { db, auth } from '../firebase/config';

interface User {
  email: string;
  name: string;
}

interface Trip {
  id: string;
  name: string;
  users: string[];
  createdBy: string;
  photoCount: number;
  expenseCount: number;
  totalAmount: number;
  isActive: boolean;
}

interface Expense {
  id: string;
  description: string;
  amount: number;
  paidBy: string;
  splitWith?: string[];
  timestamp: Timestamp;
  category?: string;
}

interface Payment {
  id: string;
  fromUser: string;
  toUser: string;
  amount: number;
  timestamp: Timestamp;
  method?: string;
}

interface Photo {
  id: string;
  url: string;
  uploadedBy: string;
  uploadedAt: Timestamp;
  type: string;
}

const TripDetails: React.FC = () => {
  const { tripId } = useParams<{ tripId: string }>();
  const navigate = useNavigate();
  const [trip, setTrip] = useState<Trip | null>(null);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [users, setUsers] = useState<Record<string, User>>({});
  const [tabValue, setTabValue] = useState(0);
  const [addExpenseOpen, setAddExpenseOpen] = useState(false);
  const [addPaymentOpen, setAddPaymentOpen] = useState(false);
  const [expenseDesc, setExpenseDesc] = useState('');
  const [expenseAmount, setExpenseAmount] = useState('');
  const [menuAnchor, setMenuAnchor] = useState<null | HTMLElement>(null);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [deleteExpenseId, setDeleteExpenseId] = useState<string | null>(null);
  const [expenseCategory, setExpenseCategory] = useState('Food');
  const [expensePaidBy, setExpensePaidBy] = useState('');
  const [expenseSplitWith, setExpenseSplitWith] = useState<string[]>([]);
  const [expenseMenuAnchor, setExpenseMenuAnchor] = useState<null | HTMLElement>(null);
  const [expenseMenuExpense, setExpenseMenuExpense] = useState<Expense | null>(null);
  const [paymentFromUser, setPaymentFromUser] = useState('');
  const [paymentToUser, setPaymentToUser] = useState('');
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('');
  
  // Validation states
  const [expenseDescError, setExpenseDescError] = useState('');
  const [expenseAmountError, setExpenseAmountError] = useState('');
  const [expensePaidByError, setExpensePaidByError] = useState('');
  const [expenseSplitWithError, setExpenseSplitWithError] = useState('');
  const [paymentFromError, setPaymentFromError] = useState('');
  const [paymentToError, setPaymentToError] = useState('');
  const [paymentAmountError, setPaymentAmountError] = useState('');

  const getUserName = (email: string) => users[email]?.name || email;

  const calculateBalances = () => {
    if (!trip) return {};
    const balances: Record<string, number> = {};

    // Initialize balances
    trip.users.forEach(email => {
      balances[email] = 0;
    });

    // Add expenses
    expenses.forEach(expense => {
      balances[expense.paidBy] += expense.amount;
      const splitUsers = expense.splitWith && expense.splitWith.length > 0 ? expense.splitWith : trip.users;
      const splitAmount = expense.amount / splitUsers.length;
      splitUsers.forEach(email => {
        balances[email] -= splitAmount;
      });
    });

    // Adjust for payments
    payments.forEach(payment => {
      balances[payment.fromUser] -= payment.amount;
      balances[payment.toUser] += payment.amount;
    });

    return balances;
  };

  const calculateSettlementSuggestions = () => {
    const balances = calculateBalances();
    const suggestions: Array<{ from: string; to: string; amount: number }> = [];

    // Separate debtors (negative balances) and creditors (positive balances)
    const debtors = Object.entries(balances)
      .filter(([, balance]) => balance < -0.01) // Account for floating point precision
      .map(([email, balance]) => ({ email, amount: Math.abs(balance) }))
      .sort((a, b) => b.amount - a.amount); // Sort by amount owed (descending)

    const creditors = Object.entries(balances)
      .filter(([, balance]) => balance > 0.01) // Account for floating point precision
      .map(([email, balance]) => ({ email, amount: balance }))
      .sort((a, b) => b.amount - a.amount); // Sort by amount owed (descending)

    // Greedy algorithm: match largest debtor with largest creditor
    let i = 0, j = 0;
    while (i < debtors.length && j < creditors.length) {
      const debtor = debtors[i];
      const creditor = creditors[j];

      const settlementAmount = Math.min(debtor.amount, creditor.amount);

      if (settlementAmount > 0.01) { // Only suggest meaningful payments
        suggestions.push({
          from: debtor.email,
          to: creditor.email,
          amount: Math.round(settlementAmount * 100) / 100 // Round to 2 decimal places
        });
      }

      // Update remaining amounts
      debtor.amount -= settlementAmount;
      creditor.amount -= settlementAmount;

      // Move to next debtor/creditor if their amount is settled
      if (debtor.amount <= 0.01) i++;
      if (creditor.amount <= 0.01) j++;
    }

    return suggestions;
  };

  const getCategoryIcon = (category: string) => {
    switch (category) {
      case 'Food': return <RestaurantIcon />;
      case 'Transport': return <TransportIcon />;
      case 'Tickets': return <TicketsIcon />;
      case 'Accommodation': return <AccommodationIcon />;
      case 'Shopping': return <ShoppingIcon />;
      default: return <OtherIcon />;
    }
  };

  useEffect(() => {
    if (!tripId) return;

    const unsubscribeTrip = onSnapshot(doc(db, 'trips', tripId), (doc) => {
      if (doc.exists()) {
        setTrip({ id: doc.id, ...doc.data() } as Trip);
      }
    });

    const unsubscribeExpenses = onSnapshot(
      query(collection(db, 'trips', tripId, 'expenses'), orderBy('timestamp', 'desc')),
      (snapshot) => {
        const expensesData: Expense[] = [];
        snapshot.forEach((doc) => {
          expensesData.push({ id: doc.id, ...doc.data() } as Expense);
        });
        setExpenses(expensesData);
      }
    );

    const unsubscribePhotos = onSnapshot(
      query(collection(db, 'trips',tripId,'photos'), orderBy('uploadedAt', 'desc')),
      (snapshot) => {
        const photosData: Photo[] = [];
        snapshot.forEach((doc) => {
          photosData.push({ id: doc.id, ...doc.data() } as Photo);
        });
        setPhotos(photosData);
      }
    );

    const unsubscribePayments = onSnapshot(
      query(collection(db, 'trips', tripId, 'payments'), orderBy('timestamp', 'desc')),
      (snapshot) => {
        const paymentsData: Payment[] = [];
        snapshot.forEach((doc) => {
          paymentsData.push({ id: doc.id, ...doc.data() } as Payment);
        });
        setPayments(paymentsData);
      }
    );

    const unsubscribeUsers = onSnapshot(collection(db, 'users'), (snapshot) => {
      const usersData: Record<string, User> = {};
      snapshot.forEach((doc) => {
        const userData = doc.data();
        if (userData.email) {
          usersData[userData.email] = { email: userData.email, name: userData.name || userData.email };
        }
      });
      setUsers(usersData);
    });

    return () => {
      unsubscribeTrip();
      unsubscribeExpenses();
      unsubscribePhotos();
      unsubscribePayments();
      unsubscribeUsers();
    };
  }, [tripId]);

  const handleShare = () => {
    const inviteUrl = `${window.location.origin}/invite/${tripId}`;
    if (navigator.share) {
      navigator.share({
        title: `Join ${trip?.name}`,
        text: `Join my trip: ${trip?.name}`,
        url: inviteUrl,
      });
    } else {
      navigator.clipboard.writeText(inviteUrl);
      alert('Invite link copied to clipboard!');
    }
  };

  const handleMenuOpen = (event: React.MouseEvent<HTMLElement>) => {
    setMenuAnchor(event.currentTarget);
  };

  const handleMenuClose = () => {
    setMenuAnchor(null);
  };

  // Validation functions
  const validateExpenseForm = (): boolean => {
    let hasErrors = false;
    
    setExpenseDescError('');
    setExpenseAmountError('');
    setExpensePaidByError('');
    setExpenseSplitWithError('');
    
    if (!expenseDesc.trim()) {
      setExpenseDescError('Description is required');
      hasErrors = true;
    }
    
    if (!expenseAmount.trim()) {
      setExpenseAmountError('Amount is required');
      hasErrors = true;
    } else {
      const amount = parseFloat(expenseAmount);
      if (isNaN(amount) || amount <= 0) {
        setExpenseAmountError('Please enter a valid positive amount');
        hasErrors = true;
      }
    }
    
    if (!expensePaidBy) {
      setExpensePaidByError('Please select who paid for this expense');
      hasErrors = true;
    }
    
    if (expenseSplitWith.length === 0) {
      setExpenseSplitWithError('Please select at least one person to split with');
      hasErrors = true;
    }
    
    return !hasErrors;
  };

  const validatePaymentForm = (): boolean => {
    let hasErrors = false;
    
    setPaymentFromError('');
    setPaymentToError('');
    setPaymentAmountError('');
    
    if (!paymentFromUser) {
      setPaymentFromError('Please select who is sending the payment');
      hasErrors = true;
    }
    
    if (!paymentToUser) {
      setPaymentToError('Please select who is receiving the payment');
      hasErrors = true;
    }
    
    if (paymentFromUser && paymentToUser && paymentFromUser === paymentToUser) {
      setPaymentToError('Sender and receiver cannot be the same person');
      hasErrors = true;
    }
    
    if (!paymentAmount.trim()) {
      setPaymentAmountError('Amount is required');
      hasErrors = true;
    } else {
      const amount = parseFloat(paymentAmount);
      if (isNaN(amount) || amount <= 0) {
        setPaymentAmountError('Please enter a valid positive amount');
        hasErrors = true;
      }
    }
    
    return !hasErrors;
  };

  const handleAddExpense = async () => {
    if (!validateExpenseForm()) return;
    if (!tripId) return;
    
    const user = auth.currentUser;
    if (!user) return;

    const amount = parseFloat(expenseAmount);
    if (editingExpense) {
      // Edit existing
      await updateDoc(doc(db, 'trips', tripId, 'expenses', editingExpense.id), {
        description: expenseDesc,
        amount,
        paidBy: expensePaidBy,
        splitWith: expenseSplitWith,
        category: expenseCategory,
      });
    } else {
      // Add new
      await addDoc(collection(db, 'trips', tripId, 'expenses'), {
        description: expenseDesc,
        amount,
        paidBy: expensePaidBy,
        splitWith: expenseSplitWith,
        timestamp: Timestamp.now(),
        category: expenseCategory,
      });
    }

    // Update trip counts (handled by Cloud Function)
    // Note: totalAmount and expenseCount are now updated server-side to avoid race conditions

    setExpenseDesc('');
    setExpenseAmount('');
    setExpenseCategory('Food');
    setEditingExpense(null);
    setAddExpenseOpen(false);
    setAddExpenseOpen(false);
  };

  const handleOpenAddExpense = () => {
    const user = auth.currentUser;
    if (user && trip) {
      setExpensePaidBy(user.email!);
      setExpenseSplitWith(trip.users);
    }
    setEditingExpense(null);
    setExpenseDesc('');
    setExpenseAmount('');
    setExpenseCategory('Food');
    setExpenseDescError('');
    setExpenseAmountError('');
    setExpensePaidByError('');
    setExpenseSplitWithError('');
    setAddExpenseOpen(true);
  };

  const handleEditExpense = (expense: Expense) => {
    setEditingExpense(expense);
    setExpenseDesc(expense.description);
    setExpenseAmount(expense.amount.toString());
    setExpenseCategory(expense.category || 'Food');
    setExpensePaidBy(expense.paidBy);
    setExpenseSplitWith(expense.splitWith || trip?.users || []);
    setAddExpenseOpen(true);
  };

  const handleDeleteExpense = async () => {
    if (!deleteExpenseId || !tripId) return;
    const expense = expenses.find(e => e.id === deleteExpenseId);
    if (!expense) return;

    await deleteDoc(doc(db, 'trips', tripId, 'expenses', deleteExpenseId));

    // Update counts (handled by Cloud Function)
    // Note: totalAmount and expenseCount are now updated server-side

    setDeleteExpenseId(null);
  };
  
  const handleAddPayment = async () => {
    if (!validatePaymentForm()) return;
    if (!tripId) return;
    
    const user = auth.currentUser;
    if (!user) return;

    const amount = parseFloat(paymentAmount);

    await addDoc(collection(db, 'trips', tripId, 'payments'), {
      fromUser: paymentFromUser,
      toUser: paymentToUser,
      amount,
      method: paymentMethod || undefined,
      timestamp: Timestamp.now(),
    });

    setPaymentFromUser('');
    setPaymentToUser('');
    setPaymentAmount('');
    setPaymentMethod('');
    setAddPaymentOpen(false);
  };

  if (!trip) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh' }}>
        <Typography>Loading...</Typography>
      </Box>
    );
  }

  return (
    <Box sx={{ flexGrow: 100, backgroundColor: '#f5f5f5', minHeight: '100vh' }}>
      {/* Full-width AppBar */}
      <AppBar 
        position="fixed" 
        elevation={4} 
        sx={{ 
          background: 'linear-gradient(45deg, #2196F3 30%, #21CBF3 90%)', 
          width: '100%', 
          left: 0, 
          right: 0,
          zIndex: 1100
        }}
      >
        <Toolbar sx={{ px: { xs: 2, md: 4 } }}>
          <IconButton edge="start" color="inherit" onClick={() => navigate('/')}>
            <ArrowBackIcon />
          </IconButton>
          <Typography variant="h6" sx={{ flexGrow: 1, fontWeight: 'bold' }}>
            {trip.name}
          </Typography>
          <Button
            color="inherit"
            startIcon={<ReceiptIcon />}
            onClick={handleOpenAddExpense}
            sx={{ mr: 1, display: { xs: 'none', sm: 'flex' } }}
          >
            Add Expense
          </Button>
          <Button
            color="inherit"
            startIcon={<AttachMoneyIcon />}
            onClick={() => setAddPaymentOpen(true)}
            sx={{ mr: 1, display: { xs: 'none', sm: 'flex' } }}
          >
            Add Payment
          </Button>
          <IconButton color="inherit" onClick={handleShare}>
            <ShareIcon />
          </IconButton>
          <IconButton color="inherit" onClick={handleMenuOpen}>
            <MoreVertIcon />
          </IconButton>
        </Toolbar>
      </AppBar>

      {/* Spacer for fixed AppBar */}
      <Box sx={{ height: 64 }} />

      <Menu anchorEl={menuAnchor} open={Boolean(menuAnchor)} onClose={handleMenuClose}>
        <MenuItem onClick={() => { handleOpenAddExpense(); handleMenuClose(); }}>
          <ReceiptIcon sx={{ mr: 1 }} /> Add Expense
        </MenuItem>
        <MenuItem onClick={() => { setAddPaymentOpen(true); handleMenuClose(); }}>
          <AttachMoneyIcon sx={{ mr: 1 }} /> Add Payment
        </MenuItem>
        <Divider />
        <MenuItem onClick={handleMenuClose}>Edit Trip Name</MenuItem>
        <MenuItem onClick={handleMenuClose}>Leave Trip</MenuItem>
        {trip.createdBy === auth.currentUser?.email && (
          <MenuItem onClick={handleMenuClose}>Delete Trip</MenuItem>
        )}
      </Menu>

      <Menu anchorEl={expenseMenuAnchor} open={Boolean(expenseMenuAnchor)} onClose={() => setExpenseMenuAnchor(null)}>
        <MenuItem onClick={() => { handleEditExpense(expenseMenuExpense!); setExpenseMenuAnchor(null); }}>
          <EditIcon sx={{ mr: 1 }} /> Edit
        </MenuItem>
        <MenuItem onClick={() => { setDeleteExpenseId(expenseMenuExpense!.id); setExpenseMenuAnchor(null); }}>
          <DeleteIcon sx={{ mr: 1 }} /> Delete
        </MenuItem>
      </Menu>

      {/* Content container with padding */}
      <Box sx={{ px: { xs: 2, md: 4 }, py: 3 }}>
        <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'stretch' }}>
          <Tabs value={tabValue} onChange={(_, newValue) => setTabValue(newValue)} sx={{ mb: 3, borderBottom: 1, borderColor: 'divider' }}>
          <Tab icon={<AttachMoneyIcon />} label="Finances" />
          <Tab icon={<PermMediaIcon />} label="Media" />
          <Tab icon={<PeopleIcon />} label="Participants" />
        </Tabs>

        {tabValue === 0 && (
          <Box>
            <Typography variant="h5" sx={{ mb: 3, display: 'flex', alignItems: 'center', fontWeight: 600 }}>
              <AttachMoneyIcon sx={{ mr: 2, color: 'primary.main' }} />
              Trip Finances
            </Typography>
            
            {/* Two-column grid layout */}
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' }, gap: 4 }}>
              {/* Left Column: Balances, Settlement Suggestions, and Payment History */}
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
                        <Fade in={true}>
                          <Paper elevation={1} sx={{ p: 4, textAlign: 'center', borderRadius: 3, bgcolor: 'grey.50' }}>
                            <AttachMoneyIcon sx={{ fontSize: 48, color: 'grey.400', mb: 2 }} />
                            <Typography variant="h6" color="text.secondary">
                              All debts are settled! Everyone is even.
                            </Typography>
                          </Paper>
                        </Fade>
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
                                    <AttachMoneyIcon />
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
                                    onClick={() => {
                                      setPaymentFromUser(suggestion.from);
                                      setPaymentToUser(suggestion.to);
                                      setPaymentAmount(suggestion.amount.toString());
                                      setAddPaymentOpen(true);
                                    }}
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
                    <Fade in={true}>
                      <Paper elevation={1} sx={{ p: 4, textAlign: 'center', borderRadius: 3, bgcolor: 'grey.50' }}>
                        <AttachMoneyIcon sx={{ fontSize: 48, color: 'grey.400', mb: 2 }} />
                        <Typography variant="h6" color="text.secondary">
                          No payments recorded yet. Settle up debts to see them here!
                        </Typography>
                      </Paper>
                    </Fade>
                  ) : (
                    payments.map((payment) => (
                      <Grow in={true} key={payment.id}>
                        <Card elevation={3} sx={{ mb: 2, borderRadius: 3, transition: 'all 0.3s ease', '&:hover': { elevation: 6 } }}>
                          <CardContent sx={{ p: 3, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                            <Box sx={{ display: 'flex', alignItems: 'center' }}>
                              <Avatar sx={{ mr: 3, bgcolor: 'primary.main' }}>
                                <AttachMoneyIcon />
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
              
              {/* Right Column: Expenses only */}
              <Box>
                <Box>
                  <Typography variant="h6" sx={{ mb: 2 }}>Expenses</Typography>
                  {expenses.map((expense) => (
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
                                Split with: {(expense.splitWith && expense.splitWith.length > 0 ? expense.splitWith : trip?.users || []).map(email => getUserName(email)).join(', ')}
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
                            <IconButton onClick={(e) => { setExpenseMenuAnchor(e.currentTarget); setExpenseMenuExpense(expense); }} size="small" sx={{ color: 'grey.600' }}>
                              <MoreVertIcon />
                            </IconButton>
                          </Box>
                        </CardContent>
                      </Card>
                    </Grow>
                  ))}
                </Box>
              </Box>
            </Box>
          </Box>
        )}

        {tabValue === 1 && (
          <Box>
            {photos.length === 0 ? (
              <Fade in={true}>
                <Paper elevation={2} sx={{ p: 6, textAlign: 'center', borderRadius: 4, bgcolor: 'grey.50', border: '2px dashed', borderColor: 'grey.300' }}>
                  <PermMediaIcon sx={{ fontSize: 64, color: 'grey.400', mb: 3 }} />
                  <Typography variant="h5" color="text.secondary" sx={{ mb: 2 }}>
                    No media yet
                  </Typography>
                  <Typography variant="body1" color="text.secondary">
                    Capture a memory to share with your trip mates!
                  </Typography>
                </Paper>
              </Fade>
            ) : (
              <ImageList variant="masonry" cols={4} gap={16}>
                {photos.map((photo) => (
                  <ImageListItem key={photo.id} sx={{ borderRadius: 2, overflow: 'hidden' }}>
                    {photo.type === 'video' ? (
                      <video
                        src={photo.url}
                        controls
                        style={{
                          width: '100%',
                          height: 'auto',
                          objectFit: 'cover',
                          borderRadius: 8,
                          cursor: 'pointer',
                          transition: 'transform 0.3s ease',
                          boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
                        }}
                        onMouseEnter={(e) => e.currentTarget.style.transform = 'scale(1.05)'}
                        onMouseLeave={(e) => e.currentTarget.style.transform = 'scale(1)'}
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                          console.error('Failed to load video:', photo.url);
                        }}
                      />
                    ) : (
                      <img
                        src={photo.url}
                        alt="Trip photo"
                        loading="lazy"
                        style={{
                          width: '100%',
                          height: 'auto',
                          objectFit: 'cover',
                          borderRadius: 8,
                          cursor: 'pointer',
                          transition: 'transform 0.3s ease',
                          boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
                        }}
                        onClick={() => window.open(photo.url, '_blank')}
                        onMouseEnter={(e) => e.currentTarget.style.transform = 'scale(1.05)'}
                        onMouseLeave={(e) => e.currentTarget.style.transform = 'scale(1)'}
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                          console.error('Failed to load image:', photo.url);
                        }}
                      />
                    )}
                  </ImageListItem>
                ))}
              </ImageList>
            )}
          </Box>
        )}

        {tabValue === 2 && (
          <Box>
            <Typography variant="h5" sx={{ mb: 3, display: 'flex', alignItems: 'center', fontWeight: 600 }}>
              <PeopleIcon sx={{ mr: 2, color: 'primary.main' }} />
              Trip Participants ({trip.users.length})
            </Typography>
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(3, 1fr)' }, gap: 2 }}>
              {trip.users.map((email, index) => (
                <Grow in={true} style={{ transformOrigin: '0 0 0' }} timeout={300 + index * 100} key={email}>
                  <Card elevation={3} sx={{ borderRadius: 3, transition: 'all 0.3s ease', '&:hover': { elevation: 6, transform: 'translateY(-2px)' } }}>
                    <CardContent sx={{ p: 3, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <Box sx={{ display: 'flex', alignItems: 'center' }}>
                        <Avatar sx={{ mr: 3, bgcolor: 'secondary.main', width: 48, height: 48 }}>{getUserName(email)[0].toUpperCase()}</Avatar>
                        <Typography variant="h6" sx={{ fontWeight: 500 }}>{getUserName(email)}</Typography>
                      </Box>
                      {email === trip.createdBy && (
                        <Chip label="Creator" size="small" color="primary" variant="outlined" />
                      )}
                    </CardContent>
                  </Card>
                </Grow>
              ))}
            </Box>
          </Box>
        )}
        </Box>
      </Box>

      {/* Add Expense Dialog */}
      <Dialog open={addExpenseOpen} onClose={() => { setAddExpenseOpen(false); setEditingExpense(null); setExpenseDesc(''); setExpenseAmount(''); setExpenseCategory('Food'); setExpensePaidBy(''); setExpenseSplitWith([]); setExpenseDescError(''); setExpenseAmountError(''); setExpensePaidByError(''); setExpenseSplitWithError(''); }}>
        <DialogTitle>{editingExpense ? 'Edit Expense' : 'Add New Expense'}</DialogTitle>
        <DialogContent>
          <TextField
            autoFocus
            margin="dense"
            label="What was this for?"
            fullWidth
            value={expenseDesc}
            onChange={(e) => {
              setExpenseDesc(e.target.value);
              if (expenseDescError) setExpenseDescError('');
            }}
            error={!!expenseDescError}
            helperText={expenseDescError}
          />
          <TextField
            margin="dense"
            label="Amount"
            type="number"
            fullWidth
            value={expenseAmount}
            onChange={(e) => {
              setExpenseAmount(e.target.value);
              if (expenseAmountError) setExpenseAmountError('');
            }}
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
              onChange={(e) => {
                setExpensePaidBy(e.target.value);
                if (expensePaidByError) setExpensePaidByError('');
              }}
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
              onChange={(e) => {
                setExpenseSplitWith(e.target.value as string[]);
                if (expenseSplitWithError) setExpenseSplitWithError('');
              }}
              renderValue={(selected) => (selected as string[]).map(email => getUserName(email)).join(', ')}
            >
              {trip?.users.map(email => (
                <MuiMenuItem key={email} value={email}>{getUserName(email)}</MuiMenuItem>
              ))}
            </Select>
            {expenseSplitWithError && <Typography variant="caption" color="error" sx={{ mt: 1, ml: 2 }}>{expenseSplitWithError}</Typography>}
          </FormControl>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => { setAddExpenseOpen(false); setEditingExpense(null); setExpenseDesc(''); setExpenseAmount(''); setExpenseCategory('Food'); setExpensePaidBy(''); setExpenseSplitWith([]); setExpenseDescError(''); setExpenseAmountError(''); setExpensePaidByError(''); setExpenseSplitWithError(''); }}>Cancel</Button>
          <Button onClick={handleAddExpense} disabled={!expenseDesc || !expenseAmount}>{editingExpense ? 'Save' : 'Add'}</Button>
        </DialogActions>
      </Dialog>

      {/* Delete Expense Dialog */}
      <Dialog open={Boolean(deleteExpenseId)} onClose={() => setDeleteExpenseId(null)}>
        <DialogTitle>Delete Expense?</DialogTitle>
        <DialogContent>
          <Typography>Are you sure you want to permanently delete this expense? This action cannot be undone.</Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteExpenseId(null)}>Cancel</Button>
          <Button onClick={handleDeleteExpense} color="error">Delete</Button>
        </DialogActions>
      </Dialog>

      {/* Add Payment Dialog */}
      <Dialog open={addPaymentOpen} onClose={() => { setAddPaymentOpen(false); setPaymentFromUser(''); setPaymentToUser(''); setPaymentAmount(''); setPaymentMethod(''); setPaymentFromError(''); setPaymentToError(''); setPaymentAmountError(''); }}>
        <DialogTitle>Add Payment</DialogTitle>
        <DialogContent>
          <FormControl fullWidth margin="dense" error={!!paymentFromError}>
            <InputLabel>From</InputLabel>
            <Select
              value={paymentFromUser}
              label="From"
              onChange={(e) => {
                setPaymentFromUser(e.target.value);
                if (paymentFromError) setPaymentFromError('');
              }}
            >
              {trip.users.map(email => (
                <MuiMenuItem key={email} value={email}>{getUserName(email)}</MuiMenuItem>
              ))}
            </Select>
            {paymentFromError && <Typography variant="caption" color="error" sx={{ mt: 1, ml: 2 }}>{paymentFromError}</Typography>}
          </FormControl>
          <FormControl fullWidth margin="dense" error={!!paymentToError}>
            <InputLabel>To</InputLabel>
            <Select
              value={paymentToUser}
              label="To"
              onChange={(e) => {
                setPaymentToUser(e.target.value);
                if (paymentToError) setPaymentToError('');
              }}
            >
              {trip.users.map(email => (
                <MuiMenuItem key={email} value={email}>{getUserName(email)}</MuiMenuItem>
              ))}
            </Select>
            {paymentToError && <Typography variant="caption" color="error" sx={{ mt: 1, ml: 2 }}>{paymentToError}</Typography>}
          </FormControl>
          <TextField
            margin="dense"
            label="Amount"
            type="number"
            fullWidth
            value={paymentAmount}
            onChange={(e) => {
              setPaymentAmount(e.target.value);
              if (paymentAmountError) setPaymentAmountError('');
            }}
            InputProps={{
              startAdornment: <Typography sx={{ mr: 1 }}>₹</Typography>,
            }}
            error={!!paymentAmountError}
            helperText={paymentAmountError}
          />
          <TextField
            margin="dense"
            label="Method (optional)"
            fullWidth
            value={paymentMethod}
            onChange={(e) => setPaymentMethod(e.target.value)}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => { setAddPaymentOpen(false); setPaymentFromUser(''); setPaymentToUser(''); setPaymentAmount(''); setPaymentMethod(''); setPaymentFromError(''); setPaymentToError(''); setPaymentAmountError(''); }}>Cancel</Button>
          <Button onClick={handleAddPayment} disabled={!paymentFromUser || !paymentToUser || !paymentAmount}>Add</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default TripDetails;