// src/pages/TripDetails.tsx
/* eslint-disable no-empty */
import React, { lazy, Suspense, useEffect, useState, useRef, useMemo } from 'react';
import { Typography, Box, Fab, Paper, Button } from '@mui/material';
import { AttachMoney as MoneyIcon } from '@mui/icons-material';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import { doc, onSnapshot, collection, addDoc, Timestamp, query, orderBy, updateDoc, deleteDoc, setDoc, arrayRemove, arrayUnion, getDoc, getDocs, limit, startAfter, where, type QueryDocumentSnapshot } from 'firebase/firestore';
import { db, auth } from '../firebase/config';
import { functions } from '../firebase/config';
import { httpsCallable } from 'firebase/functions';
import { useDataCache } from '../contexts/DataCacheContext';
import { getAdminPreviewEmail, isAdminPreviewMode } from '../utils/adminPreview';
import { runWriteOnce } from '../utils/writeGate';
import PageLoadingSkeleton from '../components/PageLoadingSkeleton';

// New component imports
import TripHeader from '../components/TripHeader';
import AddExpenseDialog from '../components/AddExpenseDialog';
import AddPaymentDialog from '../components/AddPaymentDialog';
import DeleteExpenseDialog from '../components/DeleteExpenseDialog';
import DeletePaymentDialog from '../components/DeletePaymentDialog';
import EditTripNameDialog from '../components/EditTripNameDialog';
import { UploadManager } from '../services/UploadManager';
import { sanitizeHtml } from '../utils/sanitizeHtml';

// Utils
import { calculateBalances, calculateSettlementSuggestions } from '../utils/tripUtils';
import { createNotification, type NotificationType } from '../utils/notificationManager';
import { formatUserNameEmail } from '../utils/userDisplay';
import { findUserByPhoneNumber, looksLikePhoneNumber } from '../utils/profile';
import { changeTransactionWithActivity, changeTripNameWithActivity } from '../utils/transactionActivity';
import type { TripActivity } from '../utils/transactionActivity';
import type { DownloadableMedia, DummyTripUser, TripDocumentRecord as TripDocument, TripExpense as Expense, TripMedia as Photo, TripPayment as Payment, TripUser as User, TripWorkspace as Trip } from '../features/trip/tripWorkspaceTypes';
import TripSectionNavigation, { TRIP_SECTIONS } from '../components/trip/TripSectionNavigation';
import { useFeatureFlags, type FeatureFlagKey } from '../contexts/FeatureFlagContext';
import TripDetailsMenus from '../components/trip/TripDetailsMenus';
import FinanceProgressPanel from '../components/trip/FinanceProgressPanel';

const FinancesTab = lazy(() => import('../components/FinancesTab'));
const MediaTab = lazy(() => import('../components/MediaTab'));
const DocumentsTab = lazy(() => import('../components/DocumentsTab'));
const ParticipantsTab = lazy(() => import('../components/ParticipantsTab'));
const PlannerTab = lazy(() => import('../components/PlannerTab'));
const ChatTab = lazy(() => import('../components/ChatTab'));
const LocationsTab = lazy(() => import('../components/LocationsTab'));
const TripTimelineTab = lazy(() => import('../components/TripTimelineTab'));
const TripRecapTab = lazy(() => import('../components/TripRecapTab'));
const ChecklistTab = lazy(() => import('../components/ChecklistTab'));
const ItineraryTab = lazy(() => import('../components/ItineraryTab'));
const DecisionCenterTab = lazy(() => import('../components/DecisionCenterTab'));
const EmergencyPackTab = lazy(() => import('../components/EmergencyPackTab'));

// 48 is divisible by the 2, 3, and 4-column gallery layouts, so each page begins on a new row.
const MEDIA_PAGE_SIZE = 48;

const TripDetails: React.FC = () => {
  const { isEnabled } = useFeatureFlags();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const { tripId } = useParams<{ tripId: string }>();
  useEffect(() => {
    if ('scrollRestoration' in window.history) window.history.scrollRestoration = 'manual';
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [tripId]);
  const [trip, setTrip] = useState<Trip | null>(null);
  const [accessDenied, setAccessDenied] = useState(false);
  const [creatorName, setCreatorName] = useState('');
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const activePhotos = useMemo(() => photos.filter((photo) => !photo.deletedAt), [photos]);
  const deletedPhotos = useMemo(() => photos.filter((photo) => Boolean(photo.deletedAt)), [photos]);
  const mediaCursorRef = useRef<QueryDocumentSnapshot | null>(null);
  const [hasMoreMedia, setHasMoreMedia] = useState(true);
  const [loadingMoreMedia, setLoadingMoreMedia] = useState(false);
  const [documents, setDocuments] = useState<TripDocument[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [chatUnreadCount, setChatUnreadCount] = useState(0);
  const [pendingChecklistCount, setPendingChecklistCount] = useState(0);
  const [openDecisionCount, setOpenDecisionCount] = useState(0);
  const [transactionHistory, setTransactionHistory] = useState<{ tripId: string; activities: TripActivity[] } | null>(null);
  const [mediaAuditLogs, setMediaAuditLogs] = useState<Array<{ id: string; action: string; count?: number; actor?: string; createdAt?: Timestamp }>>([]);
  const transactionActivities = transactionHistory && transactionHistory.tripId === tripId ? transactionHistory.activities : [];
  const [users, setUsers] = useState<Record<string, User>>({});
  const [directoryEmails, setDirectoryEmails] = useState<string[]>([]);
  const [dummyUsers, setDummyUsers] = useState<DummyTripUser[]>([]);
  const previewMode = isAdminPreviewMode();
  const perspectiveEmail = getAdminPreviewEmail() || auth.currentUser?.email || '';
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
  const [expenseSplitMode, setExpenseSplitMode] = useState<'equal' | 'percentage' | 'amount'>('equal');
  const [expenseSplitValues, setExpenseSplitValues] = useState<Record<string, number>>({});
  const [expenseMenuAnchor, setExpenseMenuAnchor] = useState<null | HTMLElement>(null);
  const [expenseMenuExpense, setExpenseMenuExpense] = useState<Expense | null>(null);
  const [paymentFromUser, setPaymentFromUser] = useState('');
  const [paymentToUser, setPaymentToUser] = useState('');
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('');
  const [paymentPrefilledFromSettlement, setPaymentPrefilledFromSettlement] = useState(false);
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

  const getUserName = (email: string) => {
    const profile = users[email] || users[email.toLowerCase()];
    return profile?.name || (profile as User & { displayName?: string } | undefined)?.displayName || dummyUsers.find((user) => user.id === email)?.username || email;
  };
  const getUserLabel = (email: string) => formatUserNameEmail(email, getUserName);
  const participantIds = useMemo(() => [...trip?.users || [], ...dummyUsers.filter((user) => !user.mergedInto).map((user) => user.id)], [trip?.users, dummyUsers]);
  const financeTrip = useMemo(() => ({ ...(trip || {}), users: participantIds } as Trip), [trip, participantIds]);
  const validateEmail = (email: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  const formatRupeeAmount = (amount: number): string => `₹${Math.round(amount).toLocaleString('en-IN')}`;
  const sectionFlags: Record<string, FeatureFlagKey> = { finances: 'finances', media: 'media', docs: 'documents', people: 'people', itinerary: 'itinerary', locations: 'locations', planner: 'planner', chat: 'chat', timeline: 'timeline', checklist: 'checklist', decisions: 'decisions', emergency: 'emergency' };
  const canAccessTrip = (candidate: Trip) => {
    const email = (getAdminPreviewEmail() || auth.currentUser?.email || '').toLowerCase();
    return Boolean(email && ([...(candidate.users || []), candidate.createdBy].some((member) => String(member || '').toLowerCase() === email)));
  };
  const applyTripAccess = (candidate: Trip) => {
    const allowed = canAccessTrip(candidate);
    setAccessDenied(!allowed);
    if (!allowed && candidate.createdBy) {
      getDocs(query(collection(db, 'users'), where('email', '==', candidate.createdBy))).then((snapshot) => {
        const profile = snapshot.docs[0]?.data() as { name?: string; displayName?: string } | undefined;
        setCreatorName(profile?.name || profile?.displayName || '');
      }).catch((error) => console.error('Failed to load trip creator profile', error));
    }
  };
  const setTripSection = (nextValue: number, replace = false) => {
    const section = TRIP_SECTIONS.find((item) => item.value === nextValue) || TRIP_SECTIONS[0];
    const flag = sectionFlags[section.slug];
    if (flag && !isEnabled(flag)) { replace ? navigate(`/trip/${tripId}`, { replace: true }) : navigate(`/trip/${tripId}`); return; }
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('section', section.slug);
    nextParams.delete('document');
    setTabValue(section.value);
    if (section.slug === 'chat' && tripId) {
      localStorage.setItem(`puratrip:chat-seen:${tripId}`, String(Date.now()));
      setChatUnreadCount(0);
    }
    setSearchParams(nextParams, { replace });
  };

  useEffect(() => {
    const section = TRIP_SECTIONS.find((item) => item.value === tabValue);
    const flag = section ? sectionFlags[section.slug] : undefined;
    if (flag && !isEnabled(flag)) setTripSection(0, true);
  }, [tabValue, isEnabled]);

  useEffect(() => {
    if (!tripId) return undefined;
    const lastSeenKey = `puratrip:chat-seen:${tripId}`;
    const seenAt = Number(localStorage.getItem(lastSeenKey) || 0);
    const unsubscribeMessages = onSnapshot(query(collection(db, 'trips', tripId, 'messages'), orderBy('timestamp', 'desc'), limit(50)), (snapshot) => {
      const currentEmail = perspectiveEmail.toLowerCase();
      setChatUnreadCount(snapshot.docs.filter((item) => {
        const data = item.data() as { sender?: string; timestamp?: Timestamp };
        const timestamp = data.timestamp?.toMillis?.() || 0;
        return timestamp > seenAt && data.sender?.toLowerCase() !== currentEmail;
      }).length);
    });
    const unsubscribeChecklist = onSnapshot(collection(db, 'trips', tripId, 'checklist'), (snapshot) => {
      setPendingChecklistCount(snapshot.docs.filter((item) => item.data().completed !== true).length);
    });
    const unsubscribeDecisions = onSnapshot(collection(db, 'trips', tripId, 'decisions'), (snapshot) => {
      setOpenDecisionCount(snapshot.docs.filter((item) => item.data().status === 'open').length);
    });
    return () => { unsubscribeMessages(); unsubscribeChecklist(); unsubscribeDecisions(); };
  }, [tripId]);

  useEffect(() => {
    const sectionParam = searchParams.get('section');
    const section = TRIP_SECTIONS.find((item) => item.slug === sectionParam);
    if (section && section.value !== tabValue) {
      setTabValue(section.value);
      return;
    }
    if (!section) {
      setTripSection(0, true);
    }
  }, [searchParams]);

  useEffect(() => {
    if (searchParams.get('addExpense') === '1' && trip) {
      openAddExpenseDialog();
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete('addExpense');
      setSearchParams(nextParams, { replace: true });
    }
  }, [searchParams, trip]);

  useEffect(() => {
    const expenseId = searchParams.get('expense');
    const paymentId = searchParams.get('payment');
    if (expenseId && expenses.length) {
      const expense = expenses.find((item) => item.id === expenseId);
      if (expense) {
        setTripSection(TRIP_SECTIONS.find((section) => section.slug === 'finances')?.value || 1, true);
        setEditingExpense(expense);
        setExpenseDesc(expense.description);
        setExpenseAmount(expense.amount.toString());
        setExpenseCategory(expense.category || 'Food');
        setExpensePaidBy(expense.paidBy);
        setExpenseSplitWith(expense.splitWith || participantIds);
        setExpenseSplitMode(expense.splitMode || 'equal');
        setExpenseSplitValues(expense.splitValues || {});
        setAddExpenseOpen(true);
      }
    }
    if (paymentId && payments.length) {
      const payment = payments.find((item) => item.id === paymentId);
      if (payment) {
        setTripSection(TRIP_SECTIONS.find((section) => section.slug === 'finances')?.value || 1, true);
        setEditingPayment(payment);
        setPaymentFromUser(payment.fromUser);
        setPaymentToUser(payment.toUser);
        setPaymentAmount(payment.amount.toString());
        setPaymentMethod(payment.method || '');
        setAddPaymentOpen(true);
      }
    }
  }, [expenses, payments, searchParams, trip?.users]);

  // Create a filtered users object containing only trip participants
  const tripUsers = trip?.users ? trip.users.reduce((acc, email) => {
    const profile = users[email] || users[email.toLowerCase()];
    if (profile) {
      acc[email] = profile;
    }
    return acc;
  }, {} as Record<string, User>) : {};
  dummyUsers.filter((user) => !user.mergedInto).forEach((user) => {
    tripUsers[user.id] = { email: user.id, name: user.username };
  });

  /** Create per-recipient notification records; rename events can include the actor. */
  const notifyTrip = async (
    otherUsers: string[],
    type: NotificationType,
    title: string,
    message: string,
    relatedData?: Record<string, string>,
    includeCurrentUser = false,
  ) => {
      const currentUserEmail = perspectiveEmail;
    if (!tripId || !currentUserEmail) return;

    // Most actions exclude the actor; selected group-wide events include everyone.
    for (const userEmail of otherUsers) {
      if (includeCurrentUser || userEmail !== currentUserEmail) {
        try {
          await createNotification(userEmail, tripId, type, title, message, relatedData);
        } catch (err) {
          console.error('Failed to create notification:', err);
        }
      }
    }
  };

  const getUniqueTripUsers = (emails: Array<string | undefined | null>) => {
    const tripUserSet = new Set(participantIds);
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
            const loadedTrip = { ...(tripSnap.data() as Trip), id: tripSnap.id };
            setTrip(loadedTrip);
            applyTripAccess(loadedTrip);
            if (!canAccessTrip(loadedTrip)) return;
          }
        }
        if (trip && !canAccessTrip(trip)) return;

        // Load all media metadata so selection, filtering, sorting, and grouping apply to the full collection.
        const expSnap = await getDocs(query(collection(db, 'trips', tripId, 'expenses'), orderBy('timestamp', 'desc')));
        const expensesData: Expense[] = [];
        expSnap.forEach((d) => expensesData.push({ ...(d.data() as Expense), id: d.id }));
        if (expensesData.length) setExpenses(expensesData);

        const photosSnap = await getDocs(query(collection(db, 'trips', tripId, 'photos'), orderBy('uploadedAt', 'desc')));
        const photosData: Photo[] = [];
        photosSnap.forEach((d) => { const data = d.data() as Photo; photosData.push({ ...data, id: d.id }); });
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

  useEffect(() => {
    if (!tripId || !trip || accessDenied) return;
    return onSnapshot(
      query(collection(db, 'trips', tripId, 'mediaAuditLogs'), orderBy('createdAt', 'desc')),
      (snapshot) => setMediaAuditLogs(snapshot.docs.map((entry) => ({ id: entry.id, ...(entry.data() as Omit<typeof mediaAuditLogs[number], 'id'>) }))),
      (error) => console.error('Failed to load media timeline events:', error),
    );
  }, [tripId, Boolean(trip), accessDenied]);

  // Subscriptions to realtime updates
  useEffect(() => {
    if (!tripId || !trip || accessDenied) return;

    const unsubscribeTrip = onSnapshot(doc(db, 'trips', tripId), (doc) => {
      if (doc.exists()) {
        const updatedTrip = { ...(doc.data() as Trip), id: doc.id };
        setTrip(updatedTrip);
        applyTripAccess(updatedTrip);
      }
    });
    const unsubscribeDummyUsers = onSnapshot(
      collection(db, 'trips', tripId, 'dummyUsers'),
      (snapshot) => {
        const loadedDummyUsers = snapshot.docs.map((entry) => ({ id: entry.id, ...(entry.data() as Omit<DummyTripUser, 'id'>) }));
        setDummyUsers(loadedDummyUsers);
      },
      (error) => console.error('[TripDetails] Dummy users listener failed', {
        path: `trips/${tripId}/dummyUsers`,
        code: error.code,
        message: error.message,
        auth: auth.currentUser ? { uid: auth.currentUser.uid, email: auth.currentUser.email } : null,
      }),
    );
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
          const data = doc.data() as Photo;
          photosData.push({ ...data, id: doc.id });
        });
        mediaCursorRef.current = null;
        setHasMoreMedia(false);
        // The complete snapshot is authoritative. Re-merging with local state
        // can resurrect a permanently deleted item when an older snapshot wins
        // a race with the optimistic UI update.
        setPhotos(photosData.sort((a, b) => (
          (b.uploadedAt?.toDate().getTime() || 0) - (a.uploadedAt?.toDate().getTime() || 0)
        )));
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

    const memberEmails = trip?.users || [];
    if (memberEmails.length) {
      const lookupEmails = Array.from(new Set(memberEmails.flatMap((email) => [email, email.toLowerCase()])));
      Promise.all(Array.from({ length: Math.ceil(lookupEmails.length / 30) }, (_, index) =>
        getDocs(query(collection(db, 'users'), where('email', 'in', lookupEmails.slice(index * 30, index * 30 + 30))))
      )).then((snapshots) => {
        const usersData: Record<string, User> = {};
        snapshots.forEach((snapshot) => snapshot.forEach((userDoc) => { const userData = userDoc.data(); if (userData.email) usersData[String(userData.email).toLowerCase()] = userData as User; }));
        setUsers(usersData);
      }).catch((error) => console.error('Failed to load trip member profiles', error));
    }

    return () => {
      unsubscribeTrip();
      unsubscribeDummyUsers();
      unsubscribeExpenses();
      unsubscribePhotos();
      unsubscribeDocuments();
      unsubscribePayments();
    };
  }, [tripId, trip?.users?.join('|')]);

  useEffect(() => {
    if (!tripId) return;
    return onSnapshot(
      query(collection(db, 'trips', tripId, 'transactionActivity'), orderBy('timestamp', 'desc')),
      (snapshot) => setTransactionHistory({
        tripId,
        activities: snapshot.docs.map((entry) => ({
          ...entry.data({ serverTimestamps: 'estimate' }),
          id: entry.id,
        } as TripActivity)),
      }),
      (error) => {
        console.error('Failed to load transaction history:', error);
        toast.error('Could not load transaction history. Please refresh to try again.', { toastId: 'transaction-history-error' });
      },
    );
  }, [tripId, Boolean(trip), accessDenied]);

  // Prefill from DataCache so trips load faster when user opens a trip
  const { ready: cacheReady, getTripData, trips: cachedTrips } = useDataCache();
  const currentUserEmail = perspectiveEmail.toLowerCase();
  useEffect(() => {
    getDocs(query(collection(db, 'users'), limit(100)))
      .then((snapshot) => setDirectoryEmails(snapshot.docs.map((item) => String(item.data().email || '').trim()).filter(Boolean)))
      .catch((error) => console.error('[PuraTrip Users] Could not load suggestions', error));
  }, []);
  const lookupUserEmails = Array.from(new Set(
    [...directoryEmails, ...(trip?.users || []), ...Object.entries(cachedTrips)
      .filter(([cachedTripId]) => cachedTripId !== tripId)
      .flatMap(([, cachedTripData]) => cachedTripData.trip?.users || [])
    ].filter((email): email is string => Boolean(email) && email.toLowerCase() !== currentUserEmail)
  ));
  useEffect(() => {
    const emails = lookupUserEmails.filter(Boolean);
    if (!emails.length) return;
    Promise.all(Array.from({ length: Math.ceil(emails.length / 30) }, (_, index) =>
      getDocs(query(collection(db, 'users'), where('email', 'in', emails.slice(index * 30, index * 30 + 30))))
    )).then((snapshots) => {
      const profiles: Record<string, User> = {};
      snapshots.forEach((snapshot) => snapshot.forEach((item) => {
        const data = item.data() as User;
        if (data.email) profiles[data.email.toLowerCase()] = data;
      }));
      setUsers((previous) => ({ ...previous, ...profiles }));
    }).catch((error) => console.error('[PuraTrip Users] Could not load shared suggestion names', error));
  }, [lookupUserEmails.join('|')]);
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
  }, [tripId, Boolean(trip), accessDenied]);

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
    if (!tripId || !trip) {
      financeSubmitInProgressRef.current = false;
      return;
    }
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

  const handleRestoreMedia = async (photo: { id: string }) => {
    if (!tripId) return;
    const previous = photos.find((item) => item.id === photo.id);
    setPhotos((current) => current.map((item) => item.id === photo.id ? { ...item, deletedAt: null, deletedBy: null } : item));
    try {
      await runWriteOnce(`media-restore:${tripId}:${photo.id}`, () => updateDoc(doc(db, 'trips', tripId, 'photos', photo.id), { deletedAt: null, deletedBy: null }));
      if (auth.currentUser) await addDoc(collection(db, 'trips', tripId, 'mediaAuditLogs'), { action: 'restore', mediaIds: [photo.id], count: 1, actor: auth.currentUser.email || auth.currentUser.uid, createdAt: Timestamp.now() });
      toast.success('Media restored from the recycle bin.');
    } catch (error) {
      if (previous) setPhotos((current) => current.map((item) => item.id === photo.id ? previous : item));
      console.error('Failed to restore media', error);
      toast.error('Could not restore this media item.');
    }
  };

  const handlePermanentDeleteMedia = async (photosToDelete: Array<{ id: string }>) => {
    if (!tripId || photosToDelete.length === 0) return;
    if (!window.confirm(`Permanently delete ${photosToDelete.length} media item${photosToDelete.length === 1 ? '' : 's'}? This cannot be undone.`)) return;
    const ids = new Set(photosToDelete.map((photo) => photo.id));
    const previous = photos.filter((photo) => ids.has(photo.id));
    setPhotos((current) => current.filter((photo) => !ids.has(photo.id)));
    try {
      await runWriteOnce(`media-delete:${tripId}:${photosToDelete.map((photo) => photo.id).sort().join(',')}`, () => Promise.all(photosToDelete.map((photo) => deleteDoc(doc(db, 'trips', tripId, 'photos', photo.id)))));
      if (auth.currentUser) await addDoc(collection(db, 'trips', tripId, 'mediaAuditLogs'), { action: 'permanent_delete', mediaIds: photosToDelete.map((photo) => photo.id), count: photosToDelete.length, actor: auth.currentUser.email || auth.currentUser.uid, createdAt: Timestamp.now() });
      toast.success('Selected media permanently deleted.');
    } catch (error) {
      setPhotos((current) => [...current, ...previous.filter((photo) => !current.some((item) => item.id === photo.id))]);
      console.error('Failed to permanently delete media', error);
      toast.error('Could not permanently delete the selected media.');
    }
  };

  const handleRestoreMediaBulk = async (photosToRestore: Array<{ id: string }>) => {
    if (!tripId || photosToRestore.length === 0) return;
    const restoredAt = Timestamp.now();
    setPhotos((current) => current.map((item) => photosToRestore.some((photo) => photo.id === item.id) ? { ...item, deletedAt: null, deletedBy: null } : item));
    try {
      await runWriteOnce(`media-restore-bulk:${tripId}:${photosToRestore.map((photo) => photo.id).sort().join(',')}`, () => Promise.all(photosToRestore.map((photo) => updateDoc(doc(db, 'trips', tripId, 'photos', photo.id), { deletedAt: null, deletedBy: null }))));
      if (auth.currentUser) await addDoc(collection(db, 'trips', tripId, 'mediaAuditLogs'), { action: 'bulk_restore', mediaIds: photosToRestore.map((photo) => photo.id), count: photosToRestore.length, actor: auth.currentUser.email || auth.currentUser.uid, createdAt: restoredAt });
      toast.success('Selected media restored.');
    } catch (error) {
      console.error('Failed to restore selected media', error);
      toast.error('Could not restore all selected media.');
    }
  };

  const handleSelectAll = (visibleIds?: string[]) => {
    const targetIds = visibleIds ?? activePhotos.map(photo => photo.id);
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

  const handleBulkDownload = async (selectedMedia?: DownloadableMedia[], onProgress?: (progress: import('../utils/zipDownload').DownloadProgress) => void, onControls?: (controls: import('../utils/zipDownload').DownloadControls | null) => void) => {
    const selectedItems = await resolveSelectedMedia(selectedMedia);
    const entries = selectedItems.map(photo => {
      const filename = photo.name || (photo.type === 'video' ? `trip-video-${photo.id}.mp4` : `trip-photo-${photo.id}.jpg`);
      return { url: photo.url || '', filename, size: (photo as { size?: number }).size || 0 };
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
      if (entries.length === 1) {
        onProgress?.({ stage: 'saving', done: 1, total: 1, percent: 100 });
        await handleDownload(entries[0].url, entries[0].filename);
      } else {
        const { downloadAsZip, shareAsFiles, createDownloadControls } = await import('../utils/zipDownload');
        const controls = createDownloadControls();
        onControls?.(controls);
        const mobileLike = window.matchMedia('(pointer: coarse)').matches;
        if (mobileLike && await shareAsFiles(entries, `${trip?.name || 'trip'} media`, onProgress, controls)) {
          if (tripId && auth.currentUser) {
            await addDoc(collection(db, 'trips', tripId, 'mediaAuditLogs'), {
              action: 'bulk_share_download', mediaIds: selectedItems.map((photo) => photo.id), count: selectedItems.length,
              actor: auth.currentUser.email || auth.currentUser.uid, createdAt: Timestamp.now(),
            });
          }
          setSelectedPhotos(new Set());
          setSelectionMode(false);
          onControls?.(null);
          return;
        }
      try {
        if (!UploadManager.hasActiveUploads()) {
          (await import('react-toastify')).toast.info('Preparing zip file for download...');
        }
      } catch {}

        const result = await downloadAsZip(entries, `${trip?.name || 'trip-media'}.zip`, onProgress, controls);
        onControls?.(null);
        if (result?.failedEntries.length) return { failedMediaIds: selectedItems.filter((photo) => result.failedEntries.some((entry) => entry.url === photo.url)).map((photo) => photo.id) };
      }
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
      if ((err as DOMException)?.name === 'AbortError') {
        onControls?.(null);
        return;
      }
      console.error('Media download failed', err);
      const mobileLike = window.matchMedia('(pointer: coarse)').matches;
      if (mobileLike) {
        toast.error('Download could not be prepared. Your selection was kept so you can retry with fewer items.');
        throw err;
      }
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
    const confirmDelete = window.confirm(`Move ${label} to the recycle bin? You can restore it later.`);
    if (!confirmDelete) return;

    const deletedAt = Timestamp.now();
    const deletedBy = auth.currentUser?.email || auth.currentUser?.uid || 'unknown';
    const previous = photos.filter((photo) => selectedItems.some((item) => item.id === photo.id));
    // Update both derived views immediately; the snapshot will reconcile with Firestore.
    setPhotos((current) => current.map((photo) => selectedItems.some((item) => item.id === photo.id)
      ? { ...photo, deletedAt, deletedBy }
      : photo));
    try {
      await Promise.all(selectedItems.map(async (photo) => {
        await updateDoc(doc(db, 'trips', tripId, 'photos', photo.id), {
          deletedAt,
          deletedBy,
        });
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
      setPhotos((current) => current.map((photo) => previous.find((item) => item.id === photo.id) || photo));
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
    setPaymentPrefilledFromSettlement(false);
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
        `${getUserLabel(actor)} deleted a payment of ${formatRupeeAmount(payment.amount)}`,
        { relatedPaymentId: payment.id }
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

    if (!tripId || !trip) {
      financeSubmitInProgressRef.current = false;
      return;
    }

    try {
      const actor = auth.currentUser?.email;
      if (!actor) throw new Error('Sign in again to rename this trip.');
      const result = await changeTripNameWithActivity(db, tripId, actor, newTripName);

      if (result.changed) {
        await notifyTrip(
          result.users,
          'trip_name_changed',
          'Trip Name Changed',
          `${getUserLabel(actor)} changed the trip name from "${result.beforeName}" to "${result.afterName}"`,
          undefined,
          true,
        );
      }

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

    const currentUserEmail = perspectiveEmail;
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
    const currentUserEmail = perspectiveEmail;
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

  const handleAddDummyUser = async (username: string) => {
    if (!tripId || !trip || perspectiveEmail !== trip.createdBy) throw new Error('Only the trip creator can add dummy users.');
    const existing = dummyUsers.some((user) => user.username.toLowerCase() === username.toLowerCase() && !user.mergedInto);
    if (existing) throw new Error('A dummy user with this username already exists.');
    const id = `dummy_${crypto.randomUUID().replaceAll('-', '').slice(0, 20)}`;
    await setDoc(doc(db, 'trips', tripId, 'dummyUsers', id), { username, createdBy: perspectiveEmail, createdAt: Timestamp.now() });
  };

  const handleRemoveDummyUser = async (id: string) => {
    if (!tripId || !trip || perspectiveEmail !== trip.createdBy) return;
    const dummy = dummyUsers.find((user) => user.id === id);
    if (!dummy) return;
    if (expenses.some((expense) => expense.paidBy === id || expense.splitWith?.includes(id)) || payments.some((payment) => payment.fromUser === id || payment.toUser === id)) {
      toast.error('This dummy user has financial records. Merge it into a real user instead.');
      return;
    }
    await deleteDoc(doc(db, 'trips', tripId, 'dummyUsers', id));
  };

  const handleMergeDummyUser = async (id: string, email: string) => {
    if (!tripId || !trip || perspectiveEmail !== trip.createdBy) return;
    const target = trip.users.find((member) => member.toLowerCase() === email.trim().toLowerCase());
    if (!target) throw new Error('The target must be an existing real trip member email.');
    await httpsCallable(functions, 'mergeDummyTripUser')({ tripId, dummyId: id, targetEmail: target });
    toast.success('Dummy user merged. Financial records now belong to the real user.');
  };

  const handleLeaveTrip = async () => {
    if (!tripId) return;
    if (!trip) return;
    const currentUserEmail = perspectiveEmail;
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

  const handleToggleArchive = async () => {
    if (!tripId || !trip || previewMode || perspectiveEmail.toLowerCase() !== String(trip.createdBy || '').toLowerCase()) return;
    const nextActive = trip.isActive === false;
    if (!nextActive && !window.confirm('Archive this trip? Members will keep read-only access, and you can reactivate it later.')) return;
    try {
      await updateDoc(doc(db, 'trips', tripId), { isActive: nextActive });
      setTrip((current) => current ? { ...current, isActive: nextActive } : current);
      toast.success(nextActive ? 'Trip reactivated.' : 'Trip archived. You can reactivate it from this trip.' );
    } catch (error) {
      toast.error((error as Error).message || 'Could not update trip status.');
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
      if (isNaN(amount) || amount <= 0 || !Number.isInteger(amount)) {
        setExpenseAmountError('Enter a positive whole-rupee amount');
        hasErrors = true;
      }
    }
    
    if (!expensePaidBy) {
      setExpensePaidByError('Please select who paid for this expense');
      hasErrors = true;
    }
    
    if (expenseSplitMode === 'equal' && expenseSplitWith.length === 0) {
      setExpenseSplitWithError('Please select at least one person to split with');
      hasErrors = true;
    }

    if (expenseSplitMode !== 'equal') {
      const values = (expenseSplitMode === 'amount' ? trip?.users || [] : expenseSplitWith)
        .map((email) => Number(expenseSplitValues[email] || 0));
      const total = values.reduce((sum, value) => sum + value, 0);
      const target = expenseSplitMode === 'percentage' ? 100 : Math.round(parseFloat(expenseAmount || '0'));
      const hasParticipant = (expenseSplitMode === 'amount' || expenseSplitMode === 'percentage') && values.some((value) => value > 0);
      if (values.some((value) => value < 0 || (expenseSplitMode === 'amount' && !Number.isInteger(value)))
        || ((expenseSplitMode === 'amount' || expenseSplitMode === 'percentage') && !hasParticipant)
        || Math.abs(total - target) > 0.01) {
        setExpenseSplitWithError(expenseSplitMode === 'percentage'
          ? 'Percentages for selected people must total exactly 100%.'
          : 'Custom amounts for selected people must total the expense amount.');
        hasErrors = true;
      }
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
      if (isNaN(amount) || amount <= 0 || !Number.isInteger(amount)) {
        setPaymentAmountError('Enter a positive whole-rupee amount');
        hasErrors = true;
      }
    }
    
    return !hasErrors;
  };

  const handleAddExpense = async () => {
    // Lock before validation so rapid clicks cannot enter while React is rendering the disabled state.
    if (financeSubmitInProgressRef.current) return;
    financeSubmitInProgressRef.current = true;

    if (!validateExpenseForm()) {
      financeSubmitInProgressRef.current = false;
      return;
    }
    if (!tripId || !trip) return;
    
    const user = auth.currentUser;
    if (!user) {
      financeSubmitInProgressRef.current = false;
      return;
    }

    const amount = Math.round(parseFloat(expenseAmount));
    const persistedSplitWith = expenseSplitMode === 'amount' || expenseSplitMode === 'percentage'
      ? (trip.users || []).filter((email) => Number(expenseSplitValues[email] || 0) > 0)
      : expenseSplitWith;
    const persistedSplitValues = expenseSplitMode === 'equal'
      ? {}
      : Object.fromEntries(persistedSplitWith.map((email) => [email, Number(expenseSplitValues[email] || 0)]));
    const recipients = getUniqueTripUsers([expensePaidBy, ...persistedSplitWith]);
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
            splitWith: persistedSplitWith,
            splitMode: expenseSplitMode,
            splitValues: persistedSplitValues,
            category: expenseCategory,
          },
        }, trip.users);

        setExpenses((current) => current.map((expense) => expense.id === editingExpense.id ? {
          ...expense,
          description: expenseDesc,
          amount,
          paidBy: expensePaidBy,
          splitWith: persistedSplitWith,
          splitMode: expenseSplitMode,
          splitValues: persistedSplitValues,
          category: expenseCategory,
        } : expense));

        // Notify other users about expense update
        await notifyTrip(
          recipients,
          'expense_updated',
          'Expense Updated',
          `${getUserLabel(user.email || '')} updated expense: ${expenseDesc} (${formatRupeeAmount(amount)})`,
          { relatedExpenseId: editingExpense.id }
        );
      } else {
        // Add new
        const timestamp = Timestamp.now();
        const expenseRef = await addDoc(collection(db, 'trips', tripId, 'expenses'), {
          description: expenseDesc,
          amount,
          paidBy: expensePaidBy,
          splitWith: persistedSplitWith,
          splitMode: expenseSplitMode,
          splitValues: persistedSplitValues,
          timestamp,
          category: expenseCategory,
        });
        setExpenses((current) => [{
          id: expenseRef.id,
          description: expenseDesc,
          amount,
          paidBy: expensePaidBy,
          splitWith: persistedSplitWith,
          splitMode: expenseSplitMode,
          splitValues: persistedSplitValues,
          timestamp,
          category: expenseCategory,
        }, ...current]);

        // Notify other users about new expense
        await notifyTrip(
          recipients,
          'expense_added',
          'New Expense Added',
          `${getUserLabel(expensePaidBy)} added expense: ${expenseDesc} (${formatRupeeAmount(amount)})`,
          { relatedExpenseId: expenseRef.id }
        );
      }

      // Update trip counts (handled by Cloud Function)
      // Note: totalAmount and expenseCount are now updated server-side to avoid race conditions

      setExpenseDesc('');
      setExpenseAmount('');
      setExpenseCategory('Food');
      setExpensePaidBy('');
      setExpenseSplitWith([]);
      setExpenseSplitMode('equal');
      setExpenseSplitValues({});
      setEditingExpense(null);
      setTripSection(TRIP_SECTIONS.find((section) => section.slug === 'finances')?.value || 1);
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
    setExpenseSplitWith(expense.splitWith || participantIds);
    setExpenseSplitMode(expense.splitMode || 'equal');
    setExpenseSplitValues(expense.splitValues || {});
    setAddExpenseOpen(true);
  };

  const openAddExpenseDialog = () => {
    setExpensePaidBy(perspectiveEmail);
    setExpenseSplitWith(participantIds);
    setExpenseSplitMode('equal');
    setExpenseSplitValues({});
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
          `${getUserLabel(actor)} deleted expense: ${expense.description} (${formatRupeeAmount(expense.amount)})`,
          { relatedExpenseId: expense.id }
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
    // Lock before validation so rapid clicks cannot enter while React is rendering the disabled state.
    if (financeSubmitInProgressRef.current) return;
    financeSubmitInProgressRef.current = true;

    if (!validatePaymentForm()) {
      financeSubmitInProgressRef.current = false;
      return;
    }
    if (!tripId || !trip) return;

    const user = auth.currentUser;
    if (!user) {
      financeSubmitInProgressRef.current = false;
      return;
    }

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
          `${getUserLabel(user.email || '')} updated a payment: ${formatRupeeAmount(amount)}`,
          { relatedPaymentId: editingPayment.id }
        );
      } else {
        const paymentRef = await addDoc(collection(db, 'trips', tripId, 'payments'), {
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
          `${getUserLabel(paymentFromUser)} paid ${getUserLabel(paymentToUser)} ${formatRupeeAmount(amount)}`,
          { relatedPaymentId: paymentRef.id }
        );
      }

      setPaymentFromUser('');
      setPaymentToUser('');
      setPaymentAmount('');
      setPaymentMethod('');
      setPaymentPrefilledFromSettlement(false);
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

  if (accessDenied && trip) {
    const creatorLabel = creatorName ? `${creatorName} (${trip.createdBy})` : trip.createdBy;
    return <Box sx={{ minHeight: '100vh', display: 'grid', placeItems: 'center', px: 2, bgcolor: 'background.default' }}><Paper sx={{ maxWidth: 620, p: { xs: 2.5, sm: 4 }, textAlign: 'center' }}><Typography variant="h5" sx={{ fontWeight: 800 }}>You cannot access this trip</Typography><Typography color="text.secondary" sx={{ mt: 1.5 }}>You are not a member of this trip.</Typography><Typography sx={{ mt: 2 }}>Please connect with the trip creator <strong>{creatorLabel}</strong> to be added or to receive an invite.</Typography><Button variant="contained" sx={{ mt: 2 }} onClick={() => navigate('/')}>Back to home</Button></Paper></Box>;
  }
  if (!trip) {
    return <PageLoadingSkeleton />;
  }

  const isArchived = trip.isActive === false;
  const currentUserEmailForBadge = perspectiveEmail.toLowerCase();
  const personalSettlementCount = calculateSettlementSuggestions(expenses, payments, financeTrip)
    .filter((settlement) => settlement.from?.toLowerCase() === currentUserEmailForBadge || settlement.to?.toLowerCase() === currentUserEmailForBadge)
    .length;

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
        onToggleArchive={handleToggleArchive}
        isActive={trip.isActive !== false}
      />
      {trip.isActive === false && <Paper sx={{ mx: { xs: 1.25, sm: 2, md: 4 }, mt: 1.5, p: 1.5, border: 1, borderColor: 'warning.main', bgcolor: 'warning.50' }}><Typography variant="body2" sx={{ fontWeight: 700 }}>Archived trip · Editing disabled</Typography><Typography variant="body2">You can review the complete history. Only the trip creator can reactivate this trip.</Typography></Paper>}

      <TripDetailsMenus
        expenseAnchor={expenseMenuAnchor}
        paymentAnchor={paymentMenuAnchor}
        expense={expenseMenuExpense}
        payment={paymentMenuPayment}
        onCloseExpense={() => setExpenseMenuAnchor(null)}
        onClosePayment={handlePaymentMenuClose}
        onEditExpense={(expense) => { const value = expenses.find((item) => item.id === expense.id); if (value) handleEditExpense(value); }}
        onEditPayment={(payment) => { const value = payments.find((item) => item.id === payment.id); if (value) handleEditPayment(value); }}
        onDeleteExpense={setDeleteExpenseId}
        onDeletePayment={setDeletePaymentId}
      />

      <Box sx={{ px: { xs: 1.25, sm: 2, md: 4 }, py: { xs: 1.25, md: 3 }, maxWidth: 1440, mx: 'auto' }}>
        <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'stretch' }}>
          <TripSectionNavigation value={tabValue} onChange={setTripSection} attention={{ finances: personalSettlementCount, chat: chatUnreadCount, checklist: pendingChecklistCount, decisions: openDecisionCount }} />
          {tabValue === 0 && isEnabled('finances') && (
            <Fab color="primary" variant="extended" aria-label="Add an expense" onClick={openAddExpenseDialog} sx={{ display: { xs: 'flex', sm: 'none' }, position: 'fixed', right: 16, bottom: 'calc(76px + env(safe-area-inset-bottom))', zIndex: (theme) => theme.zIndex.speedDial, minHeight: 60, px: 3, boxShadow: 4 }}>
              <MoneyIcon sx={{ mr: 1 }} /> Add expense
            </Fab>
          )}

        <Suspense fallback={<Box sx={{ display: 'grid', placeItems: 'center', minHeight: 240 }}><Typography>Loading section...</Typography></Box>}>
        <Box sx={{ pb: { xs: 9, md: 0 }, ...((isArchived || previewMode) && tabValue !== 1 && tabValue !== 3 ? {
          position: 'relative',
          '& button, & [role="button"]': { display: 'none' },
          '& input, & textarea, & select': { pointerEvents: 'none', opacity: 0.55 },
          '& a': { pointerEvents: 'none', opacity: 0.55 },
        } : {}) }}>
        {tabValue === 1 && isEnabled('finances') && (
          <FinancesTab
            trip={financeTrip}
            expenses={expenses}
            payments={payments}
            users={tripUsers}
            getUserName={getUserName}
            calculateBalances={() => calculateBalances(expenses, payments, financeTrip)}
            calculateSettlementSuggestions={() => calculateSettlementSuggestions(expenses, payments, financeTrip)}
            onExpenseMenuOpen={(e, expense) => { setExpenseMenuAnchor(e.currentTarget); setExpenseMenuExpense(expense); }}
            onPaymentMenuOpen={(e, payment) => { handlePaymentMenuOpen(e, payment); }}
            onSettlementClick={(from, to, amount) => {
              setPaymentPrefilledFromSettlement(true);
              setPaymentFromUser(from);
              setPaymentToUser(to);
              setPaymentAmount(amount.toString());
              setPaymentMethod('');
              setPaymentFromError('');
              setPaymentToError('');
              setPaymentAmountError('');
              setPaymentMethodError('');
              setAddPaymentOpen(true);
            }}
            onOpenAddExpense={openAddExpenseDialog}
            onOpenAddPayment={() => { setPaymentPrefilledFromSettlement(false); setEditingPayment(null); setPaymentFromUser(''); setPaymentToUser(''); setPaymentAmount(''); setPaymentMethod(''); setPaymentFromError(''); setPaymentToError(''); setPaymentAmountError(''); setPaymentMethodError(''); setAddPaymentOpen(true); }}
            actionsHidden={addExpenseOpen || addPaymentOpen || Boolean(financeProgressLabel)}
            readOnly={isArchived || previewMode}
          />
        )}

        {tabValue === 2 && isEnabled('media') && (
          <MediaTab
            tripId={tripId!}
            photos={activePhotos}
            deletedPhotos={deletedPhotos}
            totalMediaCount={Math.max(trip.photoCount || 0, activePhotos.length)}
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
            onRestoreMedia={handleRestoreMedia}
            onRestoreMediaBulk={handleRestoreMediaBulk}
            onPermanentDeleteMedia={handlePermanentDeleteMedia}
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

        {tabValue === 3 && isEnabled('documents') && (
          <DocumentsTab
            tripId={tripId!}
            documents={documents}
            users={tripUsers}
            readOnly={isArchived || previewMode}
          />
        )}

        {tabValue === 4 && isEnabled('people') && (
          <ParticipantsTab
            trip={trip}
            users={users}
            lookupUserEmails={lookupUserEmails}
            getUserName={getUserName}
            onAddParticipant={handleAddParticipant}
            onInviteMember={handleInviteMember}
            onRemoveParticipant={handleRemoveParticipant}
            onLeaveTrip={handleLeaveTrip}
            dummyUsers={dummyUsers}
            onAddDummyUser={handleAddDummyUser}
            onRemoveDummyUser={handleRemoveDummyUser}
            onMergeDummyUser={handleMergeDummyUser}
          />
        )}

        {tabValue === 5 && isEnabled('itinerary') && (
          <ItineraryTab tripId={tripId!} tripName={trip.name} users={tripUsers} />
        )}

        {tabValue === 6 && isEnabled('locations') && (
          <LocationsTab
            tripId={tripId!}
            users={tripUsers}
            getUserName={getUserName}
          />
        )}

        {tabValue === 7 && isEnabled('planner') && (
          <PlannerTab
            plannerContent={plannerContent}
            plannerEditMode={plannerEditMode}
            onEditModeToggle={() => setPlannerEditMode(true)}
            onSavePlanner={handleSavePlanner}
            onCancelEdit={handleCancelEdit}
          />
        )}

        {tabValue === 8 && isEnabled('chat') && (
          <ChatTab
            tripId={tripId!}
            users={tripUsers}
            getUserName={getUserName}
          />
        )}

        {tabValue === 9 && isEnabled('timeline') && (
          <TripTimelineTab
            activities={transactionActivities}
            expenses={expenses}
            payments={payments}
            photos={photos}
            documents={documents}
            getUserName={getUserName}
            mediaAuditLogs={mediaAuditLogs}
          />
        )}

        {tabValue === 0 && (
          <TripRecapTab
            trip={trip}
            expenses={expenses}
            payments={payments}
            photos={photos}
            documents={documents}
            getUserName={getUserName}
            settlements={calculateSettlementSuggestions(expenses, payments, financeTrip)}
            activities={transactionActivities}
            onNavigate={(section) => {
              const target = TRIP_SECTIONS.find((item) => item.slug === section);
              if (target) setTripSection(target.value);
            }}
            onAddExpense={openAddExpenseDialog}
          />
        )}

        {tabValue === 10 && isEnabled('checklist') && (
          <ChecklistTab tripId={tripId!} users={tripUsers} />
        )}

        {tabValue === 12 && isEnabled('decisions') && (
          <DecisionCenterTab tripId={tripId!} users={tripUsers} />
        )}

        {tabValue === 13 && isEnabled('emergency') && (
          <EmergencyPackTab tripId={tripId!} tripName={trip.name} documents={documents} />
        )}

        </Box>
        </Suspense>

        </Box>
      </Box>

      <AddExpenseDialog
        open={addExpenseOpen}
        onClose={() => { setAddExpenseOpen(false); setEditingExpense(null); setExpenseDesc(''); setExpenseAmount(''); setExpenseCategory('Food'); setExpensePaidBy(''); setExpenseSplitWith([]); setExpenseSplitMode('equal'); setExpenseSplitValues({}); setExpenseDescError(''); setExpenseAmountError(''); setExpensePaidByError(''); setExpenseSplitWithError(''); }}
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
        expenseSplitMode={expenseSplitMode}
        setExpenseSplitMode={setExpenseSplitMode}
        expenseSplitValues={expenseSplitValues}
        setExpenseSplitValues={setExpenseSplitValues}
        trip={financeTrip}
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
        onClose={() => { setAddPaymentOpen(false); setPaymentPrefilledFromSettlement(false); setEditingPayment(null); setPaymentFromUser(''); setPaymentToUser(''); setPaymentAmount(''); setPaymentMethod(''); setPaymentFromError(''); setPaymentToError(''); setPaymentAmountError(''); setPaymentMethodError('') }}
        editingPayment={editingPayment}
        settlementPrefill={paymentPrefilledFromSettlement}
        paymentFromUser={paymentFromUser}
        setPaymentFromUser={setPaymentFromUser}
        paymentToUser={paymentToUser}
        setPaymentToUser={setPaymentToUser}
        paymentAmount={paymentAmount}
        setPaymentAmount={setPaymentAmount}
        paymentMethod={paymentMethod}
        setPaymentMethod={setPaymentMethod}
        trip={financeTrip}
        getUserName={getUserName}
        paymentFromError={paymentFromError}
        paymentToError={paymentToError}
        paymentAmountError={paymentAmountError}
        paymentMethodError={paymentMethodError}
        onAddPayment={handleAddPayment}
        submitting={Boolean(financeProgressLabel)}
      />

      <DeletePaymentDialog open={Boolean(deletePaymentId)} onClose={() => setDeletePaymentId(null)} onDelete={handleDeletePayment} />

      {financeProgressLabel && <FinanceProgressPanel label={financeProgressLabel} />}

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
/* eslint-disable no-empty */
