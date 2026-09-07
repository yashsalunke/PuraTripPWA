// src/pages/TripDetails.tsx
import React, { useEffect, useState, useRef } from 'react';
import { Typography, Box, Tabs, Tab, Menu, MenuItem, LinearProgress, Paper, Button } from '@mui/material';
import { AttachMoney as AttachMoneyIcon, PermMedia as PermMediaIcon, People as PeopleIcon, Edit as EditIcon, Delete as DeleteIcon, Chat as ChatIcon, LocationOn as LocationIcon, Description as DocumentsIcon, Timeline as TimelineIcon, AutoAwesome as RecapIcon, Checklist as ChecklistIcon, Search as SearchIcon } from '@mui/icons-material';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import { doc, onSnapshot, collection, addDoc, Timestamp, query, orderBy, updateDoc, deleteDoc, arrayRemove, arrayUnion, getDoc, getDocs, limit, startAfter, type QueryDocumentSnapshot } from 'firebase/firestore';
import { db, auth, storage } from '../firebase/config';
import { ref as storageRef, deleteObject } from 'firebase/storage';
import { useDataCache } from '../contexts/DataCacheContext';
import PageBottomAd from '../components/PageBottomAd';
import { AD_SLOTS } from '../config/ads';

// New component imports
import TripHeader from '../components/TripHeader';
import FinancesTab from '../components/FinancesTab';
import MediaTab from '../components/MediaTab';
import DocumentsTab from '../components/DocumentsTab';
import ParticipantsTab from '../components/ParticipantsTab';
import PlannerTab from '../components/PlannerTab';
import ChatTab from '../components/ChatTab';
import LocationsTab from '../components/LocationsTab';
import TripTimelineTab from '../components/TripTimelineTab';
import TripRecapTab from '../components/TripRecapTab';
import ChecklistTab from '../components/ChecklistTab';
import TripSearchTab from '../components/TripSearchTab';
import AddExpenseDialog from '../components/AddExpenseDialog';
import AddPaymentDialog from '../components/AddPaymentDialog';
import DeleteExpenseDialog from '../components/DeleteExpenseDialog';
import DeletePaymentDialog from '../components/DeletePaymentDialog';
import EditTripNameDialog from '../components/EditTripNameDialog';
import { UploadManager } from '../services/UploadManager';
import { sanitizeHtml } from '../utils/sanitizeHtml';

// Utils
import { calculateBalances, calculateSettlementSuggestions } from '../utils/tripUtils';
import { createNotification } from '../utils/notificationManager';
import { formatUserNameEmail } from '../utils/userDisplay';
import { findUserByPhoneNumber, looksLikePhoneNumber } from '../utils/profile';
import { changeTransactionWithActivity } from '../utils/transactionActivity';
import type { TransactionActivity } from '../utils/transactionActivity';

interface User {
  email: string;
  name: string;
  photoURL?: string;
  phoneNumber?: string;
  phoneLinked?: boolean;
  upiId?: string;
  bankName?: string;
  accountHolderName?: string;
  accountNumber?: string;
  ifscCode?: string;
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
  name?: string;
  storagePath?: string;
  thumbnailUrl?: string;
  thumbnailStoragePath?: string;
}

interface TripDocument {
  id: string;
  url: string;
  uploadedBy?: string | null;
  uploadedAt?: Timestamp;
  type?: string;
  contentType?: string | null;
  size?: number;
  name?: string;
  storagePath?: string;
}

interface DownloadableMedia {
  id: string;
  url: string;
  type: string;
  name?: string;
  storagePath?: string;
  thumbnailStoragePath?: string;
}

// 48 is divisible by the 2, 3, and 4-column gallery layouts, so each page begins on a new row.
const MEDIA_PAGE_SIZE = 48;

const TripDetails: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const { tripId } = useParams<{ tripId: string }>();
  const [trip, setTrip] = useState<Trip | null>(null);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const mediaCursorRef = useRef<QueryDocumentSnapshot | null>(null);
  const [hasMoreMedia, setHasMoreMedia] = useState(true);
  const [loadingMoreMedia, setLoadingMoreMedia] = useState(false);
  const [documents, setDocuments] = useState<TripDocument[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [transactionHistory, setTransactionHistory] = useState<{ tripId: string; activities: TransactionActivity[] } | null>(null);
  const transactionActivities = transactionHistory && transactionHistory.tripId === tripId ? transactionHistory.activities : [];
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
  const [financeProgressLabel, setFinanceProgressLabel] = useState('');
  const financeSubmitInProgressRef = useRef(false);

  const getUserName = (email: string) => users[email]?.name || email;
  const getUserLabel = (email: string) => formatUserNameEmail(email, getUserName);
  const validateEmail = (email: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  const formatRupeeAmount = (amount: number): string => `₹${Math.round(amount).toLocaleString('en-IN')}`;
  const tripSections = [
    { label: 'Finances', shortLabel: 'Money', slug: 'finances', icon: <AttachMoneyIcon />, value: 0 },
    { label: 'Media', shortLabel: 'Media', slug: 'media', icon: <PermMediaIcon />, value: 1 },
    { label: 'Docs', shortLabel: 'Docs', slug: 'docs', icon: <DocumentsIcon />, value: 2 },
    { label: 'People', shortLabel: 'People', slug: 'people', icon: <PeopleIcon />, value: 3 },
    { label: 'Locations', shortLabel: 'Map', slug: 'locations', icon: <LocationIcon />, value: 4 },
    { label: 'Planner', shortLabel: 'Plan', slug: 'planner', icon: <EditIcon />, value: 5 },
    { label: 'Chat', shortLabel: 'Chat', slug: 'chat', icon: <ChatIcon />, value: 6 },
    { label: 'Timeline', shortLabel: 'Timeline', slug: 'timeline', icon: <TimelineIcon />, value: 7 },
    { label: 'Recap', shortLabel: 'Recap', slug: 'recap', icon: <RecapIcon />, value: 8 },
    { label: 'Checklist', shortLabel: 'Tasks', slug: 'checklist', icon: <ChecklistIcon />, value: 9 },
    { label: 'Search', shortLabel: 'Search', slug: 'search', icon: <SearchIcon />, value: 10 },
  ];
  const activeSection = tripSections.find((section) => section.value === tabValue) || tripSections[0];
  const setTripSection = (nextValue: number, replace = false) => {
    const section = tripSections.find((item) => item.value === nextValue) || tripSections[0];
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('section', section.slug);
    nextParams.delete('document');
    setTabValue(section.value);
    setSearchParams(nextParams, { replace });
  };

  useEffect(() => {
    const sectionParam = searchParams.get('section');
    const section = tripSections.find((item) => item.slug === sectionParam);
    if (section && section.value !== tabValue) {
      setTabValue(section.value);
      return;
    }
    if (!sectionParam) {
      setTripSection(tabValue, true);
    }
  }, [searchParams]);

  // Create a filtered users object containing only trip participants
  const tripUsers = trip?.users ? trip.users.reduce((acc, email) => {
    if (users[email]) {
      acc[email] = users[email];
    }
    return acc;
  }, {} as Record<string, User>) : {};

  /**
   * Helper function to notify all users in a trip except the current user
   */
  const notifyTrip = async (
    otherUsers: string[],
    type: string,
    title: string,
    message: string,
    relatedData?: Record<string, string>
  ) => {
    const currentUserEmail = auth.currentUser?.email;
    if (!tripId || !currentUserEmail) return;

    // Notify all trip users except current user
    for (const userEmail of otherUsers) {
      if (userEmail !== currentUserEmail) {
        try {
          await createNotification(userEmail, tripId, type as any, title, message, relatedData);
        } catch (err) {
          console.error('Failed to create notification:', err);
        }
      }
    }
  };

  const getUniqueTripUsers = (emails: Array<string | undefined | null>) => {
    const tripUserSet = new Set(trip?.users || []);
    return Array.from(new Set(emails.filter((email): email is string => Boolean(email))))
      .filter((email) => tripUserSet.has(email));
  };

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

        // Load all media metadata so selection, filtering, sorting, and grouping apply to the full collection.
        const expSnap = await getDocs(query(collection(db, 'trips', tripId, 'expenses'), orderBy('timestamp', 'desc')));
        const expensesData: Expense[] = [];
        expSnap.forEach((d) => expensesData.push({ ...(d.data() as Expense), id: d.id }));
        if (expensesData.length) setExpenses(expensesData);

        const photosSnap = await getDocs(query(collection(db, 'trips', tripId, 'photos'), orderBy('uploadedAt', 'desc')));
        const photosData: Photo[] = [];
        photosSnap.forEach((d) => photosData.push({ ...(d.data() as Photo), id: d.id }));
        mediaCursorRef.current = null;
        setHasMoreMedia(false);
        setPhotos(photosData);

        const documentsSnap = await getDocs(query(collection(db, 'trips', tripId, 'documents'), orderBy('uploadedAt', 'desc'), limit(50)));
        const documentsData: TripDocument[] = [];
        documentsSnap.forEach((d) => documentsData.push({ ...(d.data() as TripDocument), id: d.id }));
        if (documentsData.length) setDocuments(documentsData);

        const paySnap = await getDocs(query(collection(db, 'trips', tripId, 'payments'), orderBy('timestamp', 'desc'), limit(50)));
        const paymentsData: Payment[] = [];
        paySnap.forEach((d) => paymentsData.push({ ...(d.data() as Payment), id: d.id }));
        if (paymentsData.length) setPayments(paymentsData);
      } catch (err) {
        console.error('Initial trip fetch failed', err);
      }
    })();
  }, [tripId]);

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
        mediaCursorRef.current = null;
        setHasMoreMedia(false);
        setPhotos((current) => {
          const byId = new Map(current.map((photo) => [photo.id, photo]));
          snapshot.docChanges().forEach((change) => {
            if (change.type === 'removed') byId.delete(change.doc.id);
          });
          photosData.forEach((photo) => byId.set(photo.id, photo));
          return Array.from(byId.values()).sort((a, b) => (
            (b.uploadedAt?.toDate().getTime() || 0) - (a.uploadedAt?.toDate().getTime() || 0)
          ));
        });
      }
    );

    const unsubscribeDocuments = onSnapshot(
      query(collection(db, 'trips', tripId, 'documents'), orderBy('uploadedAt', 'desc')),
      (snapshot) => {
        const documentsData: TripDocument[] = [];
        snapshot.forEach((doc) => {
          documentsData.push({ ...(doc.data() as TripDocument), id: doc.id });
        });
        setDocuments(documentsData);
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
          usersData[userData.email] = {
            email: userData.email,
            name: userData.name || userData.email,
            photoURL: userData.photoURL,
            phoneNumber: userData.phoneNumber,
            phoneLinked: userData.phoneLinked,
          };
        }
      });
      setUsers(usersData);
    });

    return () => {
      unsubscribeTrip();
      unsubscribeExpenses();
      unsubscribePhotos();
      unsubscribeDocuments();
      unsubscribePayments();
      unsubscribeUsers();
    };
  }, [tripId]);

  useEffect(() => {
    if (!tripId) return;
    return onSnapshot(
      query(collection(db, 'trips', tripId, 'transactionActivity'), orderBy('timestamp', 'desc')),
      (snapshot) => setTransactionHistory({
        tripId,
        activities: snapshot.docs.map((entry) => ({
          ...entry.data({ serverTimestamps: 'estimate' }),
          id: entry.id,
        } as TransactionActivity)),
      }),
      (error) => {
        console.error('Failed to load transaction history:', error);
        toast.error('Could not load transaction history. Please refresh to try again.', { toastId: 'transaction-history-error' });
      },
    );
  }, [tripId]);

  // Prefill from DataCache so trips load faster when user opens a trip
  const { ready: cacheReady, getTripData, trips: cachedTrips } = useDataCache();
  const currentUserEmail = auth.currentUser?.email?.toLowerCase();
  const lookupUserEmails = Array.from(new Set(
    Object.entries(cachedTrips)
      .filter(([cachedTripId]) => cachedTripId !== tripId)
      .flatMap(([, cachedTripData]) => cachedTripData.trip?.users || [])
      .filter((email): email is string => Boolean(email) && email.toLowerCase() !== currentUserEmail)
  ));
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

  useEffect(() => {
    mediaCursorRef.current = null;
    setHasMoreMedia(true);
    setLoadingMoreMedia(false);
  }, [tripId]);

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

  const shareTripLink = async (invite: boolean) => {
    if (!tripId || !trip) return;
    const url = `${window.location.origin}/${invite ? 'invite' : 'trip'}/${tripId}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: invite ? `Join ${trip.name}` : trip.name,
          text: `${invite ? 'Join' : 'View'} trip: ${trip.name}`,
          url,
        });
        return;
      } catch (error) {
        if ((error as Error).name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      toast.success(`${invite ? 'Invite' : 'Trip'} link copied to clipboard!`);
    } catch {
      toast.error('Could not share or copy the link. Please try again.');
    }
  };

  const handleShare = () => shareTripLink(false);
  const handleInviteMember = () => shareTripLink(true);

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

  const handleLoadMoreMedia = async () => {
    if (!tripId || !hasMoreMedia || loadingMoreMedia || !mediaCursorRef.current) return;
    setLoadingMoreMedia(true);
    try {
      const nextSnapshot = await getDocs(query(
        collection(db, 'trips', tripId, 'photos'),
        orderBy('uploadedAt', 'desc'),
        startAfter(mediaCursorRef.current),
        limit(MEDIA_PAGE_SIZE),
      ));
      mediaCursorRef.current = nextSnapshot.docs[nextSnapshot.docs.length - 1] || mediaCursorRef.current;
      setHasMoreMedia(nextSnapshot.size === MEDIA_PAGE_SIZE);
      const nextPhotos = nextSnapshot.docs.map((photoDoc) => ({ ...(photoDoc.data() as Photo), id: photoDoc.id }));
      setPhotos((current) => {
        const byId = new Map(current.map((photo) => [photo.id, photo]));
        nextPhotos.forEach((photo) => byId.set(photo.id, photo));
        return Array.from(byId.values()).sort((a, b) => (
          (b.uploadedAt?.toDate().getTime() || 0) - (a.uploadedAt?.toDate().getTime() || 0)
        ));
      });
    } catch (error) {
      console.error('Failed to load more media', error);
      toast.error('Could not load more media. Please try again.');
    } finally {
      setLoadingMoreMedia(false);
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
    const targetIds = visibleIds ?? photos.map(photo => photo.id);
    const allTargetSelected = targetIds.length > 0 && targetIds.every(id => selectedPhotos.has(id));
    const nextSelected = new Set(selectedPhotos);

    if (allTargetSelected) {
      targetIds.forEach((id) => nextSelected.delete(id));
    } else {
      targetIds.forEach((id) => nextSelected.add(id));
    }

    setSelectedPhotos(nextSelected);
  };

  const resolveSelectedMedia = async (selectedMedia?: DownloadableMedia[]) => {
    if (!tripId || selectedPhotos.size === 0) return [];

    const selectedIds = Array.from(selectedPhotos);
    const mediaById = new Map(
      [...photos, ...(selectedMedia ?? [])].map((photo) => [photo.id, photo])
    );

    if (selectedIds.every((photoId) => mediaById.has(photoId))) {
      return selectedIds
        .map((photoId) => mediaById.get(photoId))
        .filter((photo): photo is DownloadableMedia => Boolean(photo));
    }

    const snapshot = await getDocs(collection(db, 'trips', tripId, 'photos'));
    snapshot.forEach((docSnap) => {
      if (selectedPhotos.has(docSnap.id)) {
        mediaById.set(docSnap.id, { ...(docSnap.data() as DownloadableMedia), id: docSnap.id });
      }
    });

    return selectedIds
      .map((photoId) => mediaById.get(photoId))
      .filter((photo): photo is DownloadableMedia => Boolean(photo));
  };

  const handleBulkDownload = async (selectedMedia?: DownloadableMedia[]) => {
    const selectedItems = await resolveSelectedMedia(selectedMedia);
    const entries = selectedItems.map(photo => {
      const filename = photo.name || (photo.type === 'video' ? `trip-video-${photo.id}.mp4` : `trip-photo-${photo.id}.jpg`);
      return { url: photo.url || '', filename };
    }).filter((entry) => entry.url);

    if (entries.length === 0) {
      try {
        if (!UploadManager.hasActiveUploads()) {
          (await import('react-toastify')).toast.warn('No downloadable media found for the selected items yet. Please try again in a moment.');
        }
      } catch {}
      return;
    }

    if (entries.length < selectedPhotos.size) {
      try {
        if (!UploadManager.hasActiveUploads()) {
          (await import('react-toastify')).toast.warn(`Preparing ${entries.length} of ${selectedPhotos.size} selected media files. Some items are still loading.`);
        }
      } catch {}
    }

    try {
      const { downloadAsZip } = await import('../utils/zipDownload');
      try {
        if (!UploadManager.hasActiveUploads()) {
          (await import('react-toastify')).toast.info('Preparing zip file for download...');
        }
      } catch {}

      await downloadAsZip(entries, `${trip?.name || 'trip-media'}.zip`);
      if (tripId && auth.currentUser) {
        await addDoc(collection(db, 'trips', tripId, 'mediaAuditLogs'), {
          action: 'bulk_download',
          mediaIds: selectedItems.map((photo) => photo.id),
          count: selectedItems.length,
          actor: auth.currentUser.email || auth.currentUser.uid,
          createdAt: Timestamp.now(),
        });
      }
    } catch (err) {
      console.error('Zip download failed, falling back to individual downloads', err);
      for (const entry of entries) {
        await handleDownload(entry.url, entry.filename);
      }
    }

    setSelectedPhotos(new Set());
    setSelectionMode(false);
  };

  const handleBulkDelete = async (selectedMedia?: DownloadableMedia[]) => {
    if (!tripId || selectedPhotos.size === 0) return;

    const selectedItems = await resolveSelectedMedia(selectedMedia);

    if (selectedItems.length === 0) {
      try {
        if (!UploadManager.hasActiveUploads()) {
          (await import('react-toastify')).toast.warn('No deletable media found for the selected items yet. Please try again in a moment.');
        }
      } catch {}
      return;
    }

    const label = selectedItems.length === 1 ? 'this media item' : `${selectedItems.length} media items`;
    const confirmDelete = window.confirm(`Delete ${label}? This cannot be undone.`);
    if (!confirmDelete) return;

    try {
      await Promise.all(selectedItems.map(async (photo) => {
        const pathOrUrl = photo.storagePath || photo.url;
        if (pathOrUrl) {
          try {
            await deleteObject(storageRef(storage, pathOrUrl));
          } catch (error) {
            const code = (error as { code?: string })?.code;
            if (code !== 'storage/object-not-found') {
              console.warn('Failed to delete media object from storage', error);
            }
          }
        }

        if (photo.thumbnailStoragePath) {
          try {
            await deleteObject(storageRef(storage, photo.thumbnailStoragePath));
          } catch (error) {
            const code = (error as { code?: string })?.code;
            if (code !== 'storage/object-not-found') {
              console.warn('Failed to delete media thumbnail from storage', error);
            }
          }
        }

        await deleteDoc(doc(db, 'trips', tripId, 'photos', photo.id));
      }));
      if (auth.currentUser) {
        await addDoc(collection(db, 'trips', tripId, 'mediaAuditLogs'), {
          action: 'bulk_delete',
          mediaIds: selectedItems.map((photo) => photo.id),
          count: selectedItems.length,
          actor: auth.currentUser.email || auth.currentUser.uid,
          createdAt: Timestamp.now(),
        });
      }

      setSelectedPhotos(new Set());
      setSelectionMode(false);

      try {
        if (!UploadManager.hasActiveUploads()) {
          (await import('react-toastify')).toast.success(`Deleted ${selectedItems.length} media item${selectedItems.length === 1 ? '' : 's'}.`);
        }
      } catch {}
    } catch (error) {
      console.error('Failed to delete selected media', error);
      try {
        if (!UploadManager.hasActiveUploads()) {
          (await import('react-toastify')).toast.error('Failed to delete selected media. Please try again.');
        }
      } catch {}
    }
  };

  const handleSort = (sortType: 'date' | 'size' | 'uploadedBy') => {
    setSortOrder((currentSortOrder) => sortBy === sortType && currentSortOrder === 'desc' ? 'asc' : 'desc');
    setSortBy(sortType);
  };

  const handleGroup = (groupType: 'date' | 'uploadedBy') => {
    setGroupBy((currentGroupBy) => currentGroupBy === groupType ? null : groupType);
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
    if (!deletePaymentId || !tripId || !trip) return;
    const actor = auth.currentUser?.email;
    if (!actor || financeSubmitInProgressRef.current) return;
    const payment = payments.find(p => p.id === deletePaymentId);
    if (!payment) return;
    const recipients = trip.users ? [...trip.users] : [];
    financeSubmitInProgressRef.current = true;
    setFinanceProgressLabel('Deleting payment...');

    try {
      await changeTransactionWithActivity(db, tripId, {
        transactionType: 'payment',
        transactionId: deletePaymentId,
        actor,
        after: null,
      }, trip.users);
      setDeletePaymentId(null);
      await notifyTrip(
        recipients,
        'payment_deleted',
        'Payment Deleted',
        `${getUserLabel(actor)} deleted a payment of ${formatRupeeAmount(payment.amount)}`
      );
    } catch (error) {
      console.error('Error deleting payment:', error);
      toast.error((error as Error).message || 'Could not delete payment. Please try again.');
    } finally {
      financeSubmitInProgressRef.current = false;
      setFinanceProgressLabel('');
    }
  };

  const handleSaveTripName = async () => {
    if (!newTripName.trim()) {
      setEditTripNameError('Trip name cannot be empty');
      return;
    }

    if (!tripId || !trip) return;

    try {
      const oldName = trip.name;
      const recipients = trip.users ? [...trip.users] : [];
      await updateDoc(doc(db, 'trips', tripId), {
        name: newTripName.trim()
      });

      // Notify other users about trip name change
      await notifyTrip(
        recipients,
        'trip_name_changed',
        'Trip Name Changed',
        `Trip name changed from "${oldName}" to "${newTripName.trim()}"`
      );

      setEditTripNameOpen(false);
      setNewTripName('');
      setEditTripNameError('');
    } catch (error) {
      console.error('Failed to update trip name', error);
      setEditTripNameError('Failed to update trip name. Please try again.');
    }
  };

  const handleSavePlanner = async (htmlFromChild?: string) => {
    if (!tripId || !trip) return;
    const recipients = trip.users ? [...trip.users] : [];
    let html = htmlFromChild ?? (plannerRef.current ? plannerRef.current.innerHTML : plannerContent);
    html = sanitizeHtml(html);
    try {
      await updateDoc(doc(db, 'trips', tripId), { planner: html });

      // Notify other users about planner update
      await notifyTrip(
        recipients,
        'planner_updated',
        'Trip Plan Updated',
        `${formatUserNameEmail(auth.currentUser?.email, getUserName)} updated the trip plan`
      );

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

  const handleAddParticipant = async (contact: string): Promise<string | void> => {
    if (!tripId || !trip) return;

    const currentUserEmail = auth.currentUser?.email;
    if (!currentUserEmail || (!trip.users.includes(currentUserEmail) && currentUserEmail !== trip.createdBy)) {
      throw new Error('Only trip members can add participants.');
    }

    const value = contact.trim();
    let emailToAdd = value;

    if (looksLikePhoneNumber(value) && !validateEmail(value)) {
      const linkedUser = await findUserByPhoneNumber(value);

      if (!linkedUser?.email) {
        throw new Error('This number is not linked to any account.');
      }

      emailToAdd = linkedUser.email;
    } else if (!validateEmail(value)) {
      throw new Error('Please enter a valid email address or linked mobile number.');
    }

    if (trip.users.includes(emailToAdd)) {
      throw new Error('This user is already in the trip.');
    }

    await updateDoc(doc(db, 'trips', tripId), {
      users: arrayUnion(emailToAdd),
    });

    await notifyTrip(
      [...trip.users, emailToAdd],
      'user_added_to_trip',
      'Member Added',
      `${getUserLabel(emailToAdd)} was added to ${trip.name}`
    );

    return emailToAdd;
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

      // Notify remaining users that someone was removed
      await notifyTrip(
        trip.users.filter(u => u !== email),
        'user_removed_from_trip',
        'Member Removed',
        `${getUserLabel(email)} was removed from the trip`
      );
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
      // Notify remaining users that someone left
      await notifyTrip(
        trip.users.filter(u => u !== currentUserEmail),
        'user_removed_from_trip',
        'Member Left',
        `${getUserLabel(currentUserEmail)} left the trip`
      );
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
    if (!tripId || !trip) return;
    
    const user = auth.currentUser;
    if (!user) return;
    if (financeSubmitInProgressRef.current) return;
    financeSubmitInProgressRef.current = true;

    const amount = Math.round(parseFloat(expenseAmount));
    const recipients = getUniqueTripUsers([expensePaidBy, ...expenseSplitWith]);
    const wasEditingExpense = Boolean(editingExpense);
    setFinanceProgressLabel(wasEditingExpense ? 'Saving expense...' : 'Adding expense...');
    setAddExpenseOpen(false);

    try {
      if (editingExpense) {
        // Edit existing
        await changeTransactionWithActivity(db, tripId, {
          transactionType: 'expense',
          transactionId: editingExpense.id,
          actor: user.email || '',
          after: {
            description: expenseDesc,
            amount,
            paidBy: expensePaidBy,
            splitWith: expenseSplitWith,
            category: expenseCategory,
          },
        }, trip.users);

        // Notify other users about expense update
        await notifyTrip(
          recipients,
          'expense_updated',
          'Expense Updated',
          `${getUserLabel(user.email || '')} updated expense: ${expenseDesc} (${formatRupeeAmount(amount)})`
        );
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

        // Notify other users about new expense
        await notifyTrip(
          recipients,
          'expense_added',
          'New Expense Added',
          `${getUserLabel(expensePaidBy)} added expense: ${expenseDesc} (${formatRupeeAmount(amount)})`
        );
      }

      // Update trip counts (handled by Cloud Function)
      // Note: totalAmount and expenseCount are now updated server-side to avoid race conditions

      setExpenseDesc('');
      setExpenseAmount('');
      setExpenseCategory('Food');
      setExpensePaidBy('');
      setExpenseSplitWith([]);
      setEditingExpense(null);
    } catch (error) {
      console.error('Error saving expense:', error);
      toast.error((error as Error).message || 'Could not save expense. Please try again.');
      setAddExpenseOpen(true);
    } finally {
      financeSubmitInProgressRef.current = false;
      setFinanceProgressLabel('');
    }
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
    if (!deleteExpenseId || !tripId || !trip) return;
    const actor = auth.currentUser?.email;
    if (!actor || financeSubmitInProgressRef.current) return;
    const expense = expenses.find(e => e.id === deleteExpenseId);
    if (!expense) return;

    const recipients = trip.users ? [...trip.users] : [];
    financeSubmitInProgressRef.current = true;
    setFinanceProgressLabel('Deleting expense...');

    try {
      await changeTransactionWithActivity(db, tripId, {
        transactionType: 'expense',
        transactionId: deleteExpenseId,
        actor,
        after: null,
      }, trip.users);
      setDeleteExpenseId(null);
      await notifyTrip(
        recipients,
        'expense_deleted',
        'Expense Deleted',
        `${getUserLabel(actor)} deleted expense: ${expense.description} (${formatRupeeAmount(expense.amount)})`
      );
    } catch (error) {
      console.error('Error deleting expense:', error);
      toast.error((error as Error).message || 'Could not delete expense. Please try again.');
    } finally {
      financeSubmitInProgressRef.current = false;
      setFinanceProgressLabel('');
    }
  };
  
  const handleAddPayment = async () => {
    if (!validatePaymentForm()) return;
    if (!tripId || !trip) return;

    const user = auth.currentUser;
    if (!user) return;
    if (financeSubmitInProgressRef.current) return;
    financeSubmitInProgressRef.current = true;

    const amount = Math.round(parseFloat(paymentAmount));
    const recipients = getUniqueTripUsers([paymentFromUser, paymentToUser]);
    const wasEditingPayment = Boolean(editingPayment);
    setFinanceProgressLabel(wasEditingPayment ? 'Saving payment...' : 'Adding payment...');
    setAddPaymentOpen(false);

    try {
      if (editingPayment) {
        // update existing payment
        await changeTransactionWithActivity(db, tripId, {
          transactionType: 'payment',
          transactionId: editingPayment.id,
          actor: user.email || '',
          after: {
            fromUser: paymentFromUser,
            toUser: paymentToUser,
            amount,
            method: paymentMethod || '',
          },
        }, trip.users);
        setEditingPayment(null);
        // Notify other users about payment update
        await notifyTrip(
          recipients,
          'payment_updated',
          'Payment Updated',
          `${getUserLabel(user.email || '')} updated a payment: ${formatRupeeAmount(amount)}`
        );
      } else {
        await addDoc(collection(db, 'trips', tripId, 'payments'), {
          fromUser: paymentFromUser,
          toUser: paymentToUser,
          amount,
          method: paymentMethod || undefined,
          timestamp: Timestamp.now(),
        });
        // Notify other users about new payment
        await notifyTrip(
          recipients,
          'payment_added',
          'Payment Added',
          `${getUserLabel(paymentFromUser)} paid ${getUserLabel(paymentToUser)} ${formatRupeeAmount(amount)}`
        );
      }

      setPaymentFromUser('');
      setPaymentToUser('');
      setPaymentAmount('');
      setPaymentMethod('');
      setEditingPayment(null);
    } catch (error) {
      console.error('Error saving payment:', error);
      toast.error((error as Error).message || 'Could not save payment. Please try again.');
      setAddPaymentOpen(true);
    } finally {
      financeSubmitInProgressRef.current = false;
      setFinanceProgressLabel('');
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
    <>
      <Box sx={{ minHeight: '100%', backgroundColor: 'background.default' }}>
      <TripHeader
        tripId={tripId}
        tripName={trip.name}
        onShare={handleShare}
        onEditTripName={handleEditTripName}
        menuAnchor={menuAnchor}
        onMenuOpen={handleMenuOpen}
        onMenuClose={handleMenuClose}
        tripCreatedBy={trip.createdBy}
        onOpenAnalytics={() => navigate(`/trip/${tripId}/analytics`)}
      />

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

      <Box sx={{ px: { xs: 1.25, sm: 2, md: 4 }, py: { xs: 1.25, md: 3 }, maxWidth: 1440, mx: 'auto' }}>
        <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'stretch' }}>
          <Box
            sx={{
              bgcolor: 'background.paper',
              border: 1,
              borderColor: 'divider',
              borderRadius: { xs: 1.25, md: 2 },
              mb: { xs: 1.5, md: 3 },
              px: { xs: 0.75, md: 1 },
              position: { xs: 'sticky', md: 'static' },
              top: { xs: 60, md: 'auto' },
              zIndex: 1000,
              boxShadow: { xs: 2, md: 0 },
            }}
          >
            <Box
              sx={{
                display: { xs: 'block', md: 'none' },
                py: 0.75,
              }}
            >
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, px: 0.25, mb: 0.5 }}>
                <Typography variant="caption" sx={{ fontWeight: 800, color: 'text.secondary' }}>
                  Sections
                </Typography>
                <Typography variant="caption" sx={{ fontWeight: 800, color: 'primary.main' }}>
                  {activeSection.label}
                </Typography>
              </Box>
              <Box
                sx={{
                  display: 'flex',
                  gap: 0.75,
                  overflowX: 'auto',
                  pb: 0.25,
                  scrollSnapType: 'x proximity',
                  WebkitOverflowScrolling: 'touch',
                  scrollbarWidth: 'none',
                  '&::-webkit-scrollbar': { display: 'none' },
                }}
              >
                {tripSections.map((section) => {
                  const selected = tabValue === section.value;
                  return (
                    <Button
                      key={section.value}
                      variant={selected ? 'contained' : 'text'}
                      color={selected ? 'primary' : 'inherit'}
                      onClick={() => setTripSection(section.value)}
                      aria-label={section.label}
                      aria-pressed={selected}
                      title={section.label}
                      sx={{
                        flex: '0 0 auto',
                        minWidth: section.shortLabel.length > 6 ? 104 : 82,
                        minHeight: 44,
                        px: 1,
                        py: 0.5,
                        borderRadius: 1,
                        bgcolor: selected ? 'primary.main' : 'action.hover',
                        color: selected ? 'primary.contrastText' : 'text.primary',
                        scrollSnapAlign: 'start',
                        display: 'inline-flex',
                        flexDirection: 'column',
                        gap: 0.25,
                        fontSize: '0.72rem',
                        lineHeight: 1.1,
                        fontWeight: 800,
                        '& .MuiSvgIcon-root': { fontSize: 20 },
                        '&:hover': {
                          bgcolor: selected ? 'primary.dark' : 'action.selected',
                        },
                      }}
                    >
                      {section.icon}
                      <Box component="span" sx={{ maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {section.shortLabel}
                      </Box>
                    </Button>
                  );
                })}
              </Box>
            </Box>

            <Tabs
              value={tabValue}
              onChange={(_, newValue) => setTripSection(newValue)}
              variant="scrollable"
              scrollButtons="auto"
              allowScrollButtonsMobile
              sx={{
                display: { xs: 'none', md: 'flex' },
                minHeight: 56,
                '& .MuiTabs-indicator': { height: 3, borderRadius: 3 },
                '& .MuiTab-root': {
                  minHeight: 56,
                  minWidth: 116,
                  px: 2,
                  fontSize: '0.875rem',
                },
                '& .MuiTab-iconWrapper': {
                  mr: 1,
                },
              }}
            >
              {tripSections.map((section) => (
                <Tab key={section.value} icon={section.icon} iconPosition="start" label={section.label} />
              ))}
            </Tabs>
          </Box>

        {tabValue === 0 && (
          <FinancesTab
            trip={trip}
            expenses={expenses}
            payments={payments}
            users={tripUsers}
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
            totalMediaCount={Math.max(trip.photoCount || 0, photos.length)}
            selectionMode={selectionMode}
            selectedPhotos={selectedPhotos}
            sortBy={sortBy}
            sortOrder={sortOrder}
            groupBy={groupBy}
            onToggleSelectionMode={() => {
              setSelectionMode(!selectionMode);
              setSelectedPhotos(new Set());
            }}
            onClearSelection={() => setSelectedPhotos(new Set())}
            onSelectAll={handleSelectAll}
            onPhotoSelect={handlePhotoSelect}
            onBulkDownload={handleBulkDownload}
            onBulkDelete={handleBulkDelete}
            onSort={handleSort}
            onGroup={handleGroup}
            onClearSortAndGroup={handleClearSortAndGroup}
            onDownload={handleDownload}
            getUserName={getUserName}
            hasMoreMedia={hasMoreMedia}
            loadingMoreMedia={loadingMoreMedia}
            onLoadMore={handleLoadMoreMedia}
          />
        )}

        {tabValue === 2 && (
          <DocumentsTab
            tripId={tripId!}
            documents={documents}
            users={tripUsers}
          />
        )}

        {tabValue === 3 && (
          <ParticipantsTab
            trip={trip}
            users={users}
            lookupUserEmails={lookupUserEmails}
            getUserName={getUserName}
            onAddParticipant={handleAddParticipant}
            onInviteMember={handleInviteMember}
            onRemoveParticipant={handleRemoveParticipant}
            onLeaveTrip={handleLeaveTrip}
          />
        )}

        {tabValue === 4 && (
          <LocationsTab
            tripId={tripId!}
            users={tripUsers}
            getUserName={getUserName}
          />
        )}

        {tabValue === 5 && (
          <PlannerTab
            plannerContent={plannerContent}
            plannerEditMode={plannerEditMode}
            onEditModeToggle={() => setPlannerEditMode(true)}
            onSavePlanner={handleSavePlanner}
            onCancelEdit={handleCancelEdit}
          />
        )}

        {tabValue === 6 && (
          <ChatTab
            tripId={tripId!}
            users={tripUsers}
            getUserName={getUserName}
          />
        )}

        {tabValue === 7 && (
          <TripTimelineTab
            activities={transactionActivities}
            expenses={expenses}
            payments={payments}
            photos={photos}
            documents={documents}
            getUserName={getUserName}
          />
        )}

        {tabValue === 8 && (
          <TripRecapTab
            trip={trip}
            expenses={expenses}
            payments={payments}
            photos={photos}
            documents={documents}
            getUserName={getUserName}
          />
        )}

        {tabValue === 9 && (
          <ChecklistTab tripId={tripId!} users={tripUsers} />
        )}

        {tabValue === 10 && (
          <TripSearchTab
            tripId={tripId!}
            planner={plannerContent}
            expenses={expenses}
            documents={documents}
            getUserName={getUserName}
          />
        )}

        <PageBottomAd adSlot={AD_SLOTS.tripBottom} />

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
        submitting={Boolean(financeProgressLabel)}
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
        submitting={Boolean(financeProgressLabel)}
      />

      <DeletePaymentDialog open={Boolean(deletePaymentId)} onClose={() => setDeletePaymentId(null)} onDelete={handleDeletePayment} />

      {financeProgressLabel && (
        <Paper
          elevation={4}
          sx={{
            position: 'fixed',
            right: { xs: 16, sm: 24 },
            bottom: { xs: 84, sm: 24 },
            width: { xs: 'calc(100% - 32px)', sm: 360 },
            p: 2,
            zIndex: 1500,
          }}
        >
          <Typography variant="body2" sx={{ fontWeight: 600, mb: 1 }}>
            {financeProgressLabel}
          </Typography>
          <LinearProgress />
        </Paper>
      )}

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
