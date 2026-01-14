// src/pages/TripDetails.tsx
import React, { useEffect, useState } from 'react';
import { Typography, Card, CardContent, Button, Box, Paper, Tabs, Tab, SpeedDial, SpeedDialAction, Dialog, DialogTitle, DialogContent, DialogActions, TextField, IconButton, Avatar, AppBar, Toolbar, Menu, MenuItem, Chip, ImageList, ImageListItem, Fade, Grow, Select, MenuItem as MuiMenuItem, FormControl, InputLabel } from '@mui/material';
import { ArrowBack as ArrowBackIcon, Share as ShareIcon, MoreVert as MoreVertIcon, Add as AddIcon, CameraAlt as CameraIcon, Receipt as ReceiptIcon, People as PeopleIcon, AttachMoney as MoneyIcon, PermMedia as PermMediaIcon, Restaurant as RestaurantIcon, DirectionsCar as TransportIcon, ConfirmationNumber as TicketsIcon, Hotel as AccommodationIcon, ShoppingCart as ShoppingIcon, MoreHoriz as OtherIcon, Edit as EditIcon, Delete as DeleteIcon } from '@mui/icons-material';
import { useParams, useNavigate } from 'react-router-dom';
import { doc, onSnapshot, collection, addDoc, Timestamp, query, orderBy, updateDoc, deleteDoc } from 'firebase/firestore';
import { db, auth, storage } from '../firebase/config';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';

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
  timestamp: Timestamp;
  category?: string;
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
  const [users, setUsers] = useState<Record<string, User>>({});
  const [tabValue, setTabValue] = useState(0);
  const [addExpenseOpen, setAddExpenseOpen] = useState(false);
  const [addPhotoOpen, setAddPhotoOpen] = useState(false);
  const [expenseDesc, setExpenseDesc] = useState('');
  const [expenseAmount, setExpenseAmount] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [menuAnchor, setMenuAnchor] = useState<null | HTMLElement>(null);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [deleteExpenseId, setDeleteExpenseId] = useState<string | null>(null);
  const [expenseCategory, setExpenseCategory] = useState('Food');
  const [expenseMenuAnchor, setExpenseMenuAnchor] = useState<null | HTMLElement>(null);
  const [expenseMenuExpense, setExpenseMenuExpense] = useState<Expense | null>(null);

  const getUserName = (email: string) => users[email]?.name || email;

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

  const handleAddExpense = async () => {
    if (!expenseDesc || !expenseAmount || !tripId) return;
    const user = auth.currentUser;
    if (!user) return;

    const amount = parseFloat(expenseAmount);
    if (editingExpense) {
      // Edit existing
      await updateDoc(doc(db, 'trips', tripId, 'expenses', editingExpense.id), {
        description: expenseDesc,
        amount,
        category: expenseCategory,
      });
    } else {
      // Add new
      await addDoc(collection(db, 'trips', tripId, 'expenses'), {
        description: expenseDesc,
        amount,
        paidBy: user.email,
        timestamp: Timestamp.now(),
        category: expenseCategory,
      });
    }

    // Update trip counts (Note: In production, use Cloud Function for accuracy)
    if (trip) {
      const newCount = editingExpense ? trip.expenseCount : trip.expenseCount + 1;
      const newTotal = editingExpense ? (trip.totalAmount - editingExpense.amount + amount) : trip.totalAmount + amount;
      await updateDoc(doc(db, 'trips', tripId), {
        expenseCount: newCount,
        totalAmount: newTotal,
      });
    }

    setExpenseDesc('');
    setExpenseAmount('');
    setExpenseCategory('Food');
    setEditingExpense(null);
    setAddExpenseOpen(false);
  };

  const handleEditExpense = (expense: Expense) => {
    setEditingExpense(expense);
    setExpenseDesc(expense.description);
    setExpenseAmount(expense.amount.toString());
    setExpenseCategory(expense.category || 'Food');
    setAddExpenseOpen(true);
  };

  const handleDeleteExpense = async () => {
    if (!deleteExpenseId || !tripId) return;
    const expense = expenses.find(e => e.id === deleteExpenseId);
    if (!expense) return;

    await deleteDoc(doc(db, 'trips', tripId, 'expenses', deleteExpenseId));

    // Update counts
    if (trip) {
      await updateDoc(doc(db, 'trips', tripId), {
        expenseCount: trip.expenseCount - 1,
        totalAmount: trip.totalAmount - expense.amount,
      });
    }

    setDeleteExpenseId(null);
  };
    if (!selectedFile || !tripId) return;
    const user = auth.currentUser;
    if (!user) return;

    try {
      const storageRef = ref(storage, `trips/${tripId}/${Date.now()}_${selectedFile.name}`);
      await uploadBytes(storageRef, selectedFile);
      const url = await getDownloadURL(storageRef);

      await addDoc(collection(db, 'trips', tripId, 'photos'), {
        url: url,
        uploadedBy: user.displayName || user.email,
        uploadedAt: Timestamp.now(),
        type: selectedFile.type.startsWith('video/') ? 'video' : 'image',
        tripId: tripId,
      });

      // Update trip counts
      if (trip) {
        await updateDoc(doc(db, 'trips', tripId), {
          photoCount: trip.photoCount + 1,
        });
      }

      setSelectedFile(null);
      setAddPhotoOpen(false);
    } catch (error) {
      console.error('Error uploading photo:', error);
      alert('Failed to upload photo. Please try again.');
    }
  };

  if (!trip) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh' }}>
        <Typography>Loading...</Typography>
      </Box>
    );
  }

  return (
    <Box sx={{ flexGrow: 1, backgroundColor: '#f5f5f5', minHeight: '100vh' }}>
      <AppBar position="static" sx={{ background: 'linear-gradient(45deg, #2196F3 30%, #21CBF3 90%)' }}>
        <Toolbar>
          <IconButton edge="start" color="inherit" onClick={() => navigate('/')}>
            <ArrowBackIcon />
          </IconButton>
          <Typography variant="h6" sx={{ flexGrow: 1, fontWeight: 'bold' }}>
            {trip.name}
          </Typography>
          <IconButton color="inherit" onClick={handleShare}>
            <ShareIcon />
          </IconButton>
          <IconButton color="inherit" onClick={handleMenuOpen}>
            <MoreVertIcon />
          </IconButton>
        </Toolbar>
      </AppBar>

      <Menu anchorEl={menuAnchor} open={Boolean(menuAnchor)} onClose={handleMenuClose}>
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

      <Box sx={{ px: { xs: 2, md: 0 }, py: 2 }}>
        <Tabs value={tabValue} onChange={(_, newValue) => setTabValue(newValue)} sx={{ mb: 2 }}>
          <Tab icon={<ReceiptIcon />} label="Expenses" />
          <Tab icon={<PermMediaIcon />} label="Media" />
          <Tab icon={<PeopleIcon />} label="Participants" />
        </Tabs>

        {tabValue === 0 && (
          <Box>
            {expenses.length === 0 ? (
              <Fade in={true}>
                <Paper elevation={1} sx={{ p: 4, textAlign: 'center', borderRadius: 3, bgcolor: 'grey.50' }}>
                  <ReceiptIcon sx={{ fontSize: 48, color: 'grey.400', mb: 2 }} />
                  <Typography variant="h6" color="text.secondary">
                    No expenses logged yet. Add one to get started!
                  </Typography>
                </Paper>
              </Fade>
            ) : (
              expenses.map((expense) => (
                <Grow in={true} key={expense.id}>
                  <Card elevation={3} sx={{ mb: 2, transition: 'all 0.3s ease', '&:hover': { elevation: 6 } }}>
                    <CardContent sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <Box sx={{ display: 'flex', alignItems: 'center' }}>
                        <Avatar sx={{ mr: 2, bgcolor: 'primary.main' }}>
                          {getCategoryIcon(expense.category || 'Other')}
                        </Avatar>
                        <Box>
                          <Typography variant="h6">{expense.description}</Typography>
                          <Typography variant="body2" color="text.secondary">
                            Paid by: {getUserName(expense.paidBy)}
                          </Typography>
                        </Box>
                      </Box>
                      <Box sx={{ display: 'flex', alignItems: 'center' }}>
                        <Box sx={{ textAlign: 'right', mr: 2 }}>
                          <Typography variant="h5" sx={{ color: 'primary.main', fontWeight: 'bold' }}>
                            ${expense.amount.toFixed(2)}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            {expense.timestamp?.toDate().toLocaleDateString()}
                          </Typography>
                        </Box>
                        <IconButton onClick={(e) => { setExpenseMenuAnchor(e.currentTarget); setExpenseMenuExpense(expense); }} size="small">
                          <MoreVertIcon />
                        </IconButton>
                      </Box>
                    </CardContent>
                  </Card>
                </Grow>
              ))
            )}
          </Box>
        )}

        {tabValue === 1 && (
          <Box>
            {photos.length === 0 ? (
              <Fade in={true}>
                <Paper elevation={1} sx={{ p: 4, textAlign: 'center', borderRadius: 3, bgcolor: 'grey.50' }}>
                  <PermMediaIcon sx={{ fontSize: 48, color: 'grey.400', mb: 2 }} />
                  <Typography variant="h6" color="text.secondary">
                    No media yet. Capture a memory!
                  </Typography>
                </Paper>
              </Fade>
            ) : (
              <ImageList variant="masonry" cols={3} gap={8}>
                {photos.map((photo) => (
                  <ImageListItem key={photo.id}>
                    {photo.type === 'video' ? (
                      <video
                        src={photo.url}
                        controls
                        style={{
                          width: '100%',
                          height: 200,
                          objectFit: 'cover',
                          borderRadius: 8,
                          cursor: 'pointer',
                          transition: 'transform 0.3s ease',
                          boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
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
                          height: 200,
                          objectFit: 'cover',
                          borderRadius: 8,
                          cursor: 'pointer',
                          transition: 'transform 0.3s ease',
                          boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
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
            <Typography variant="h6" sx={{ mb: 2, display: 'flex', alignItems: 'center' }}>
              <PeopleIcon sx={{ mr: 1 }} />
              Trip Participants ({trip.users.length})
            </Typography>
            {trip.users.map((email, index) => (
              <Grow in={true} style={{ transformOrigin: '0 0 0' }} timeout={300 + index * 100} key={email}>
                <Card elevation={2} sx={{ mb: 1, transition: 'all 0.3s ease', '&:hover': { elevation: 4 } }}>
                  <CardContent sx={{ display: 'flex', alignItems: 'center', py: 1 }}>
                    <Avatar sx={{ mr: 2, bgcolor: 'secondary.main' }}>{getUserName(email)[0].toUpperCase()}</Avatar>
                    <Typography>{getUserName(email)}</Typography>
                    {email === trip.createdBy && (
                      <Chip label="Creator" size="small" color="primary" sx={{ ml: 'auto' }} />
                    )}
                  </CardContent>
                </Card>
              </Grow>
            ))}
          </Box>
        )}
      </Box>

      <SpeedDial
        ariaLabel="SpeedDial"
        sx={{ position: 'fixed', bottom: 24, right: 24 }}
        icon={<AddIcon />}
      >
        <SpeedDialAction
          icon={<ReceiptIcon />}
          tooltipTitle="Add Expense"
          onClick={() => setAddExpenseOpen(true)}
        />
        <SpeedDialAction
          icon={<CameraIcon />}
          tooltipTitle="Add Media"
          onClick={() => setAddPhotoOpen(true)}
        />
      </SpeedDial>

      {/* Add Expense Dialog */}
      <Dialog open={addExpenseOpen} onClose={() => { setAddExpenseOpen(false); setEditingExpense(null); setExpenseDesc(''); setExpenseAmount(''); setExpenseCategory('Food'); }}>
        <DialogTitle>{editingExpense ? 'Edit Expense' : 'Add New Expense'}</DialogTitle>
        <DialogContent>
          <TextField
            autoFocus
            margin="dense"
            label="What was this for?"
            fullWidth
            value={expenseDesc}
            onChange={(e) => setExpenseDesc(e.target.value)}
          />
          <TextField
            margin="dense"
            label="Amount"
            type="number"
            fullWidth
            value={expenseAmount}
            onChange={(e) => setExpenseAmount(e.target.value)}
            InputProps={{
              startAdornment: <Typography sx={{ mr: 1 }}>$</Typography>,
            }}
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
        </DialogContent>
        <DialogActions>
          <Button onClick={() => { setAddExpenseOpen(false); setEditingExpense(null); setExpenseDesc(''); setExpenseAmount(''); setExpenseCategory('Food'); }}>Cancel</Button>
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

      {/* Add Photo Dialog */}
      <Dialog open={addPhotoOpen} onClose={() => setAddPhotoOpen(false)}>
        <DialogTitle>Add Media</DialogTitle>
        <DialogContent>
          <input
            type="file"
            accept="image/*,video/*"
            onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAddPhotoOpen(false)}>Cancel</Button>
          <Button onClick={handleAddPhoto} disabled={!selectedFile}>Upload</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default TripDetails;