// src/pages/TripDetails.tsx
import React, { useEffect, useState, useRef } from 'react';
import { Typography, Box, Tabs, Tab, Menu, MenuItem } from '@mui/material';
import { AttachMoney as AttachMoneyIcon, PermMedia as PermMediaIcon, People as PeopleIcon, Edit as EditIcon, Delete as DeleteIcon } from '@mui/icons-material';
import { useParams,useNavigate } from 'react-router-dom';
import { doc, onSnapshot, collection, addDoc, Timestamp, query, orderBy, updateDoc, deleteDoc, arrayRemove, getDoc, getDocs, limit } from 'firebase/firestore';
import { db, auth } from '../firebase/config';
import { useDataCache } from '../contexts/DataCacheContext';
//import AdSenseAd from '../components/AdSenseAd';

// New component imports
import TripHeader from '../components/TripHeader';
import FinancesTab from '../components/FinancesTab';
import MediaTab from '../components/MediaTab';
import ParticipantsTab from '../components/ParticipantsTab';
import PlannerTab from '../components/PlannerTab';
import AddExpenseDialog from '../components/AddExpenseDialog';
import AddPaymentDialog from '../components/AddPaymentDialog';
import DeleteExpenseDialog from '../components/DeleteExpenseDialog';
import DeletePaymentDialog from '../components/DeletePaymentDialog';
import EditTripNameDialog from '../components/EditTripNameDialog';
import { UploadManager } from '../services/UploadManager';

// Utils
import { calculateBalances, calculateSettlementSuggestions } from '../utils/tripUtils';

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
  planner?: string;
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
  size?: number;
}

const TripDetails: React.FC = () => {
  const navigate = useNavigate();

  const { tripId } = useParams<{ tripId: string }>();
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
  const [selectedPhotos, setSelectedPhotos] = useState<Set<string>>(new Set());
  const [selectionMode, setSelectionMode] = useState(false);
  const [expenseSplitWith, setExpenseSplitWith] = useState<string[]>([]);
  const [expenseMenuAnchor, setExpenseMenuAnchor] = useState<null | HTMLElement>(null);
  const [expenseMenuExpense, setExpenseMenuExpense] = useState<Expense | null>(null);
  const [paymentFromUser, setPaymentFromUser] = useState('');
  const [paymentToUser, setPaymentToUser] = useState('');
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('');
  const [paymentMenuAnchor, setPaymentMenuAnchor] = useState<null | HTMLElement>(null);
  const [paymentMenuPayment, setPaymentMenuPayment] = useState<Payment | null>(null);
  const [editingPayment, setEditingPayment] = useState<Payment | null>(null);
  const [deletePaymentId, setDeletePaymentId] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<'date' | 'size' | 'uploadedBy' | null>(null);
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [groupBy, setGroupBy] = useState<'date' | 'uploadedBy' | null>(null);
  const [plannerContent, setPlannerContent] = useState<string>('');
  const [plannerEditMode, setPlannerEditMode] = useState<boolean>(false);
  const plannerRef = useRef<HTMLDivElement | null>(null);
  
  // Edit trip name states
  const [editTripNameOpen, setEditTripNameOpen] = useState(false);
  const [newTripName, setNewTripName] = useState('');
  const [editTripNameError, setEditTripNameError] = useState('');
  
  // Validation states
  const [expenseDescError, setExpenseDescError] = useState('');
  const [expenseAmountError, setExpenseAmountError] = useState('');
  const [expensePaidByError, setExpensePaidByError] = useState('');
  const [expenseSplitWithError, setExpenseSplitWithError] = useState('');
  const [paymentFromError, setPaymentFromError] = useState('');
  const [paymentToError, setPaymentToError] = useState('');
  const [paymentAmountError, setPaymentAmountError] = useState('');
  const [paymentMethodError, setPaymentMethodError] = useState('');

  const getUserName = (email: string) => users[email]?.name || email;

  // Eager one-time fetch to speed up cold loads (direct URL / refresh)
  // Fetch top recent items and trip doc quickly before realtime listeners populate
  useEffect(() => {
    if (!tripId) return;

    (async () => {
      try {
        // don't override if already set from cache
        if (!trip) {
          const tripSnap = await getDoc(doc(db, 'trips', tripId));
          if (tripSnap.exists()) {
            setTrip({ ...(tripSnap.data() as Trip), id: tripSnap.id });
          }
        }

        // load limited recent expenses/photos/payments to render quickly (page-size)
        const expSnap = await getDocs(query(collection(db, 'trips', tripId, 'expenses'), orderBy('timestamp', 'desc'), limit(25)));
        const expensesData: Expense[] = [];
        expSnap.forEach((d) => expensesData.push({ ...(d.data() as Expense), id: d.id }));
        if (expensesData.length) setExpenses(expensesData);

        // fetch top page of photos (page-size) — full collection can be loaded in MediaTab via pagination
        const photosSnap = await getDocs(query(collection(db, 'trips', tripId, 'photos'), orderBy('uploadedAt', 'desc'), limit(50)));
        const photosData: Photo[] = [];
        photosSnap.forEach((d) => photosData.push({ ...(d.data() as Photo), id: d.id }));
        if (photosData.length) setPhotos(photosData);

        const paySnap = await getDocs(query(collection(db, 'trips', tripId, 'payments'), orderBy('timestamp', 'desc'), limit(50)));
        const paymentsData: Payment[] = [];
        paySnap.forEach((d) => paymentsData.push({ ...(d.data() as Payment), id: d.id }));
        if (paymentsData.length) setPayments(paymentsData);
      } catch (err) {
        console.error('Initial trip fetch failed', err);
      }
    })();
  }, [tripId, trip]);

  // Subscriptions to realtime updates
  useEffect(() => {
    if (!tripId) return;

    const unsubscribeTrip = onSnapshot(doc(db, 'trips', tripId), (doc) => {
      if (doc.exists()) {
        setTrip({ ...(doc.data() as Trip), id: doc.id });
      }
    });

    const unsubscribeExpenses = onSnapshot(
      query(collection(db, 'trips', tripId, 'expenses'), orderBy('timestamp', 'desc')),
      (snapshot) => {
        const expensesData: Expense[] = [];
        snapshot.forEach((doc) => {
          expensesData.push({ ...(doc.data() as Expense), id: doc.id });
        });
        setExpenses(expensesData);
      }
    );

    const unsubscribePhotos = onSnapshot(
      query(collection(db, 'trips',tripId,'photos'), orderBy('uploadedAt', 'desc')),
      (snapshot) => {
        const photosData: Photo[] = [];
        snapshot.forEach((doc) => {
          photosData.push({ ...(doc.data() as Photo), id: doc.id });
        });
        setPhotos(photosData);
      }
    );

    const unsubscribePayments = onSnapshot(
      query(collection(db, 'trips', tripId, 'payments'), orderBy('timestamp', 'desc')),
      (snapshot) => {
        const paymentsData: Payment[] = [];
        snapshot.forEach((doc) => {
          paymentsData.push({ ...(doc.data() as Payment), id: doc.id });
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

  // Prefill from DataCache so trips load faster when user opens a trip
  const { ready: cacheReady, getTripData } = useDataCache();
  useEffect(() => {
    if (!tripId) return;
    const cached = getTripData(tripId);
    if (!cached) return;

    // Defer setting state to avoid synchronous cascading renders
    Promise.resolve().then(() => {
      if (cached.trip && !trip) setTrip(cached.trip);
      if (cached.expenses && expenses.length === 0) setExpenses(cached.expenses);
      if (cached.photos && photos.length === 0) setPhotos(cached.photos);
      if (cached.payments && payments.length === 0) setPayments(cached.payments);
    });
  }, [tripId, cacheReady, getTripData, trip, expenses.length, photos.length, payments.length]);

  // sync planner content whenever trip object updates
  useEffect(() => {
    if (trip && trip.planner) {
      let content = trip.planner || '';
      // Strip any RTL direction from the content
      content = content.replace(/dir=["']rtl["']/gi, 'dir="ltr"');
      content = content.replace(/direction:\s*rtl/gi, 'direction: ltr');
      // Sanitize content: ensure all links have target="_blank"
      const tempDiv = document.createElement('div');
      tempDiv.innerHTML = content;
      const links = tempDiv.querySelectorAll('a');
      links.forEach(link => {
        link.target = '_blank';
      });
      content = tempDiv.innerHTML;
      // Defer to avoid synchronous setState inside effect
      Promise.resolve().then(() => setPlannerContent(content));
      // ensure direction is set when content loads
      if (plannerRef.current) {
        plannerRef.current.style.direction = 'ltr';
        plannerRef.current.style.textAlign = 'left';
        plannerRef.current.dir = 'ltr';
      }
    }
  }, [trip]);

  // ensure direction is set when entering edit mode
  useEffect(() => {
    if (plannerEditMode && plannerRef.current) {
      plannerRef.current.style.direction = 'ltr';
      plannerRef.current.style.textAlign = 'left';
      plannerRef.current.dir = 'ltr';
      plannerRef.current.focus();
    }
  }, [plannerEditMode]);

  const handleShare = async () => {
    const inviteUrl = `${window.location.origin}/invite/${tripId}`;
    if (navigator.share) {
      navigator.share({
        title: `Join ${trip?.name}`,
        text: `Join my trip: ${trip?.name}`,
        url: inviteUrl,
      });
    } else {
      navigator.clipboard.writeText(inviteUrl);
      if (!UploadManager.hasActiveUploads()) {
        alert('Invite link copied to clipboard!');
      }
    }
  };

  const handleDownload = async (url: string, filename: string) => {
    try {
      // Use the robust download helper which fetches the resource and forces a download via a blob URL
      const { downloadUrl } = await import('../utils/download');
      await downloadUrl(url, filename);
    } catch (err) {
      console.error('Download failed', err);
      // fallback: open in a new tab so the user can at least view/save
      window.open(url, '_blank');
    }
  };

  const handlePhotoSelect = (photoId: string) => {
    const newSelected = new Set(selectedPhotos);
    if (newSelected.has(photoId)) {
      newSelected.delete(photoId);
    } else {
      newSelected.add(photoId);
    }
    setSelectedPhotos(newSelected);
  };

  const handleSelectAll = (visibleIds?: string[]) => {
    const targetIds = visibleIds && visibleIds.length ? visibleIds : photos.map(photo => photo.id);
    if (selectedPhotos.size === targetIds.length && targetIds.every(id => selectedPhotos.has(id))) {
      setSelectedPhotos(new Set());
    } else {
      setSelectedPhotos(new Set(targetIds));
    }
  };

  const handleBulkDownload = async () => {
    const entries = Array.from(selectedPhotos).map(photoId => {
      const photo = photos.find(p => p.id === photoId);
      const filename = photo ? (photo.type === 'video' ? `trip-video-${photo.id}.mp4` : `trip-photo-${photo.id}.jpg`) : `${photoId}`;
      return { url: photo?.url || '', filename };
    }).filter(e => e.url);

    if (entries.length === 0) return;

    try {
      // try zipping and downloading as one file
      const { downloadAsZip } = await import('../utils/zipDownload');
      // show a simple toast to the user (skip if uploads are active)
      try {
        const UploadManager = (await import('../services/UploadManager')).UploadManager;
        if (!UploadManager.hasActiveUploads()) {
          (await import('react-toastify')).toast.info('Preparing zip file for download...');
        }
      } catch {}

      await downloadAsZip(entries, `${trip?.name || 'trip-media'}.zip`);
    } catch (err) {
      console.error('Zip download failed, falling back to individual downloads', err);
      // fallback to individual downloads
      for (const e of entries) {
        await handleDownload(e.url, e.filename);
      }
    }

    setSelectedPhotos(new Set());
    setSelectionMode(false);
  };

  const handleSort = (sortType: 'date' | 'size' | 'uploadedBy') => {
    if (sortBy === sortType) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortBy(sortType);
      setSortOrder('desc');
    }
  };

  const handleGroup = (groupType: 'date' | 'uploadedBy') => {
    setGroupBy(groupBy === groupType ? null : groupType);
  };

  const handleClearSortAndGroup = () => {
    setSortBy(null);
    setSortOrder('desc');
    setGroupBy(null);
  };

  const handleMenuOpen = (event: React.MouseEvent<HTMLElement>) => {
    setMenuAnchor(event.currentTarget);
  };

  const handleMenuClose = () => {
    setMenuAnchor(null);
  };

  const handleEditTripName = () => {
    if (trip) {
      setNewTripName(trip.name);
      setEditTripNameOpen(true);
      setEditTripNameError('');
    }
    setMenuAnchor(null);
  };

  const handlePaymentMenuOpen = (event: React.MouseEvent<HTMLElement>, payment: Payment) => {
    setPaymentMenuAnchor(event.currentTarget);
    setPaymentMenuPayment(payment);
  };

  const handlePaymentMenuClose = () => {
    setPaymentMenuAnchor(null);
    setPaymentMenuPayment(null);
  };

  const handleEditPayment = (payment: Payment) => {
    setEditingPayment(payment);
    setPaymentFromUser(payment.fromUser);
    setPaymentToUser(payment.toUser);
    setPaymentAmount(payment.amount.toString());
    setPaymentMethod(payment.method || '');
    setPaymentMenuAnchor(null);
    setAddPaymentOpen(true);
  };

  const handleDeletePayment = async () => {
    if (!deletePaymentId || !tripId) return;
    await deleteDoc(doc(db, 'trips', tripId, 'payments', deletePaymentId));
    setDeletePaymentId(null);
  };

  const handleSaveTripName = async () => {
    if (!newTripName.trim()) {
      setEditTripNameError('Trip name cannot be empty');
      return;
    }

    if (!tripId) return;

    try {
      await updateDoc(doc(db, 'trips', tripId), {
        name: newTripName.trim()
      });
      setEditTripNameOpen(false);
      setNewTripName('');
      setEditTripNameError('');
    } catch (error) {
      console.error('Failed to update trip name', error);
      setEditTripNameError('Failed to update trip name. Please try again.');
    }
  };

  const handleSavePlanner = async () => {
    if (!tripId) return;
    let html = plannerRef.current ? plannerRef.current.innerHTML : plannerContent;
    // Strip any RTL direction before saving
    html = html.replace(/dir=["']rtl["']/gi, 'dir="ltr"');
    html = html.replace(/direction:\s*rtl/gi, 'direction: ltr');
    // Sanitize content: ensure all links have target="_blank"
    const tempDiv = document.createElement('div');
    tempDiv.innerHTML = html;
    const links = tempDiv.querySelectorAll('a');
    links.forEach(link => {
      link.target = '_blank';
    });
    html = tempDiv.innerHTML;
    try {
      await updateDoc(doc(db, 'trips', tripId), { planner: html });
      setPlannerContent(html);
      setPlannerEditMode(false);
    } catch (err) {
      console.error('Failed to save planner', err);
      if (!UploadManager.hasActiveUploads()) {
        alert('Failed to save planner.');
      }
    }
  };

  const handleCancelEdit = () => {
    // restore from saved content and strip any RTL direction
    if (plannerRef.current) {
      let content = plannerContent;
      content = content.replace(/dir=["']rtl["']/gi, 'dir="ltr"');
      content = content.replace(/direction:\s*rtl/gi, 'direction: ltr');
      // Sanitize content: ensure all links have target="_blank"
      const tempDiv = document.createElement('div');
      tempDiv.innerHTML = content;
      const links = tempDiv.querySelectorAll('a');
      links.forEach(link => {
        link.target = '_blank';
      });
      content = tempDiv.innerHTML;
      plannerRef.current.innerHTML = content;
      plannerRef.current.style.direction = 'ltr';
      plannerRef.current.style.textAlign = 'left';
      plannerRef.current.dir = 'ltr';
    }
    setPlannerEditMode(false);
  };

  const handleRemoveParticipant = async (email: string) => {
    if (!tripId) return;
    if (!trip) return;
    const currentUserEmail = auth.currentUser?.email;
    if (currentUserEmail !== trip.createdBy) {
      // only creator can remove
      return;
    }

    if (email === trip.createdBy) {
      if (!UploadManager.hasActiveUploads()) {
        alert('Cannot remove the trip creator.');
      }
      return;
    }

    const confirmRemove = window.confirm(`Remove ${getUserName(email)} from this trip?`);
    if (!confirmRemove) return;

    try {
      await updateDoc(doc(db, 'trips', tripId), { users: arrayRemove(email) });
    } catch (err) {
      console.error(err);
      if (!UploadManager.hasActiveUploads()) {
        alert('Failed to remove participant.');
      }
    }
  };

  const handleLeaveTrip = async () => {
    if (!tripId) return;
    if (!trip) return;
    const currentUserEmail = auth.currentUser?.email;
    if (!currentUserEmail) return;

    if (currentUserEmail === trip.createdBy) {
      if (!UploadManager.hasActiveUploads()) {
        alert('Trip creator cannot leave the trip. You can delete the trip instead.');
      }
      return;
    }

    const confirmLeave = window.confirm('Are you sure you want to leave this trip? You will lose access to all trip data.');
    if (!confirmLeave) return;

    try {
      await updateDoc(doc(db, 'trips', tripId), { users: arrayRemove(currentUserEmail) });
      // Navigate back to home page after leaving
      navigate('/');
    } catch (err) {
      console.error(err);
      if (!UploadManager.hasActiveUploads()) {
        alert('Failed to leave trip. Please try again.');
      }
    }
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
    setPaymentMethodError('');
    
    if (!paymentFromUser) {
      setPaymentFromError('Please select who is sending the payment');
      hasErrors = true;
    }
    
    if (!paymentToUser) {
      setPaymentToError('Please select who is receiving the payment');
      hasErrors = true;
    }

    if (!paymentMethod) {
      setPaymentMethodError('Please method of the payment');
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

    if (editingPayment) {
      // update existing payment
      await updateDoc(doc(db, 'trips', tripId, 'payments', editingPayment.id), {
        fromUser: paymentFromUser,
        toUser: paymentToUser,
        amount,
        method: paymentMethod || undefined,
      });
      setEditingPayment(null);
    } else {
      await addDoc(collection(db, 'trips', tripId, 'payments'), {
        fromUser: paymentFromUser,
        toUser: paymentToUser,
        amount,
        method: paymentMethod || undefined,
        timestamp: Timestamp.now(),
      });
    }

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
    <>
      <Box sx={{ flexGrow: 100, backgroundColor: 'background.default', height: '100%' }}>
      <TripHeader
        tripName={trip.name}
        onShare={handleShare}
        onEditTripName={handleEditTripName}
        menuAnchor={menuAnchor}
        onMenuOpen={handleMenuOpen}
        onMenuClose={handleMenuClose}
        tripCreatedBy={trip.createdBy}
      />

      {/* Spacer for fixed AppBar */}
      <Box sx={{ height: 64 }} />

      <Menu anchorEl={expenseMenuAnchor} open={Boolean(expenseMenuAnchor)} onClose={() => setExpenseMenuAnchor(null)}>
        <MenuItem onClick={() => { handleEditExpense(expenseMenuExpense!); setExpenseMenuAnchor(null); }}>
          <EditIcon sx={{ mr: 1 }} /> Edit
        </MenuItem>
        <MenuItem onClick={() => { setDeleteExpenseId(expenseMenuExpense!.id); setExpenseMenuAnchor(null); }}>
          <DeleteIcon sx={{ mr: 1 }} /> Delete
        </MenuItem>
      </Menu>

      <Menu anchorEl={paymentMenuAnchor} open={Boolean(paymentMenuAnchor)} onClose={handlePaymentMenuClose}>
        <MenuItem onClick={() => { handleEditPayment(paymentMenuPayment!); handlePaymentMenuClose(); }}>
          <EditIcon sx={{ mr: 1 }} /> Edit
        </MenuItem>
        <MenuItem onClick={() => { setDeletePaymentId(paymentMenuPayment!.id); handlePaymentMenuClose(); }}>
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
          <Tab icon={<EditIcon />} label="Planner" />
        </Tabs>

        {tabValue === 0 && (
          <FinancesTab
            trip={trip}
            expenses={expenses}
            payments={payments}
            getUserName={getUserName}
            calculateBalances={() => calculateBalances(expenses, payments, trip)}
            calculateSettlementSuggestions={() => calculateSettlementSuggestions(expenses, payments, trip)}
            onExpenseMenuOpen={(e, expense) => { setExpenseMenuAnchor(e.currentTarget); setExpenseMenuExpense(expense); }}
            onPaymentMenuOpen={(e, payment) => { handlePaymentMenuOpen(e, payment); }}
            onSettlementClick={(from, to, amount) => {
              setPaymentFromUser(from);
              setPaymentToUser(to);
              setPaymentAmount(amount.toString());
              setAddPaymentOpen(true);
            }}
            onOpenAddExpense={() => { setExpensePaidBy(auth.currentUser?.email || ''); setExpenseSplitWith(trip.users); setEditingExpense(null); setExpenseDesc(''); setExpenseAmount(''); setExpenseCategory('Food'); setExpenseDescError(''); setExpenseAmountError(''); setExpensePaidByError(''); setExpenseSplitWithError(''); setAddExpenseOpen(true); }}
            onOpenAddPayment={() => { setPaymentFromUser(''); setPaymentToUser(''); setPaymentAmount(''); setPaymentMethod(''); setPaymentFromError(''); setPaymentToError(''); setPaymentAmountError(''); setPaymentMethodError(''); setAddPaymentOpen(true); }}
          />
        )}

        {tabValue === 1 && (
          <MediaTab
            tripId={tripId!}
            photos={photos}
            selectionMode={selectionMode}
            selectedPhotos={selectedPhotos}
            sortBy={sortBy}
            sortOrder={sortOrder}
            groupBy={groupBy}
            onToggleSelectionMode={() => {
              setSelectionMode(!selectionMode);
              setSelectedPhotos(new Set());
            }}
            onSelectAll={handleSelectAll}
            onPhotoSelect={handlePhotoSelect}
            onBulkDownload={handleBulkDownload}
            onSort={handleSort}
            onGroup={handleGroup}
            onClearSortAndGroup={handleClearSortAndGroup}
            onDownload={handleDownload}
          />
        )}

        {tabValue === 2 && (
          <ParticipantsTab
            trip={trip}
            getUserName={getUserName}
            onRemoveParticipant={handleRemoveParticipant}
            onLeaveTrip={handleLeaveTrip}
          />
        )}

        {tabValue === 3 && (
          <PlannerTab
            plannerContent={plannerContent}
            plannerEditMode={plannerEditMode}
            onEditModeToggle={() => setPlannerEditMode(true)}
            onSavePlanner={handleSavePlanner}
            onCancelEdit={handleCancelEdit}
          />
        )}

        {/* Ad banner moved to middle of page, after media section */}

        </Box>
      </Box>

      <AddExpenseDialog
        open={addExpenseOpen}
        onClose={() => { setAddExpenseOpen(false); setEditingExpense(null); setExpenseDesc(''); setExpenseAmount(''); setExpenseCategory('Food'); setExpensePaidBy(''); setExpenseSplitWith([]); setExpenseDescError(''); setExpenseAmountError(''); setExpensePaidByError(''); setExpenseSplitWithError(''); }}
        editingExpense={editingExpense}
        expenseDesc={expenseDesc}
        setExpenseDesc={setExpenseDesc}
        expenseAmount={expenseAmount}
        setExpenseAmount={setExpenseAmount}
        expenseCategory={expenseCategory}
        setExpenseCategory={setExpenseCategory}
        expensePaidBy={expensePaidBy}
        setExpensePaidBy={setExpensePaidBy}
        expenseSplitWith={expenseSplitWith}
        setExpenseSplitWith={setExpenseSplitWith}
        trip={trip}
        getUserName={getUserName}
        expenseDescError={expenseDescError}
        expenseAmountError={expenseAmountError}
        expensePaidByError={expensePaidByError}
        expenseSplitWithError={expenseSplitWithError}
        onAddExpense={handleAddExpense}
      />

      <DeleteExpenseDialog
        open={Boolean(deleteExpenseId)}
        onClose={() => setDeleteExpenseId(null)}
        onDelete={handleDeleteExpense}
      />

      <AddPaymentDialog
        open={addPaymentOpen}
        onClose={() => { setAddPaymentOpen(false); setPaymentFromUser(''); setPaymentToUser(''); setPaymentAmount(''); setPaymentMethod(''); setPaymentFromError(''); setPaymentToError(''); setPaymentAmountError(''); setPaymentMethodError('') }}
        editingPayment={editingPayment}
        paymentFromUser={paymentFromUser}
        setPaymentFromUser={setPaymentFromUser}
        paymentToUser={paymentToUser}
        setPaymentToUser={setPaymentToUser}
        paymentAmount={paymentAmount}
        setPaymentAmount={setPaymentAmount}
        paymentMethod={paymentMethod}
        setPaymentMethod={setPaymentMethod}
        trip={trip}
        getUserName={getUserName}
        paymentFromError={paymentFromError}
        paymentToError={paymentToError}
        paymentAmountError={paymentAmountError}
        paymentMethodError={paymentMethodError}
        onAddPayment={handleAddPayment}
      />

      <DeletePaymentDialog open={Boolean(deletePaymentId)} onClose={() => setDeletePaymentId(null)} onDelete={handleDeletePayment} />

      <EditTripNameDialog
        open={editTripNameOpen}
        onClose={() => { setEditTripNameOpen(false); setNewTripName(''); setEditTripNameError(''); }}
        newTripName={newTripName}
        setNewTripName={setNewTripName}
        editTripNameError={editTripNameError}
        onSave={handleSaveTripName}
      />
    </Box>
    </>
  );
};

export default TripDetails;