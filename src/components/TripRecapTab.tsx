// Dashboard answers use already-loaded trip data and must not add duplicate
// listeners just to power the assistant or finance summary.
/* eslint-disable react-hooks/exhaustive-deps, react-hooks/preserve-manual-memoization */
import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Avatar, Box, Button, Card, CardContent, Chip, Collapse, Dialog, DialogContent, DialogTitle, Divider, IconButton, LinearProgress, Paper, Stack, Typography } from '@mui/material';
import {
  AutoAwesome as RecapIcon,
  AttachMoney as MoneyIcon,
  Checklist as ChecklistIcon,
  Description as DocumentIcon,
  EventNote as ItineraryIcon,
  HealthAndSafety as EmergencyIcon,
  HowToVote as DecisionIcon,
  Chat as ChatIcon,
  Edit as PlannerIcon,
  LocationOn as LocationIcon,
  People as PeopleIcon,
  PhotoLibrary as MediaIcon,
  Timeline as TimelineIcon,
  Add as AddIcon,
  ReceiptLong as ReceiptIcon,
  Close as CloseIcon,
  QuestionAnswer as AssistantIcon,
} from '@mui/icons-material';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase/config';
import { useFeatureFlags, type FeatureFlagKey } from '../contexts/FeatureFlagContext';
import ItineraryAiChat from './ItineraryAiChat';
import { getExpenseContributions, type ExpenseFunding } from '../utils/tripUtils';

type DashboardSection = 'finances' | 'media' | 'docs' | 'people' | 'locations' | 'planner' | 'chat' | 'checklist' | 'itinerary' | 'decisions' | 'emergency' | 'timeline';

interface ItinerarySummary {
  id: string;
  title?: string;
  date?: string;
  startTime?: string;
  location?: string;
  status?: string;
  eventAtMillis?: number;
}

interface DecisionSummary { id: string; status?: string; deadlineAtMillis?: number }
interface ChecklistSummary { id: string; completed?: boolean }
interface EmergencySummary { id: string; category?: string }

interface TripRecapTabProps {
  viewerEmail: string;
  trip: { id: string; name: string; users: string[]; totalAmount?: number; isActive?: boolean; planner?: string };
  expenses: Array<ExpenseFunding & { category?: string; description?: string; timestamp?: { toDate?: () => Date } }>;
  payments: Array<{ amount: number; fromUser?: string; toUser?: string }>;
  photos: Array<{ id: string }>;
  documents: Array<{ id: string; type?: string; deletedAt?: unknown }>;
  getUserName: (email: string) => string;
  settlements?: Array<{ amount: number; from?: string; to?: string }>;
  /** The server has not recalculated the settlements for the newest records yet. */
  balancesUpdating?: boolean;
  activities?: Array<{ id: string }>;
  onNavigate?: (section: DashboardSection) => void;
  onAddExpense?: () => void;
}

const currency = (amount: number) => `₹${Math.round(amount).toLocaleString('en-IN')}`;
const emergencyCategories = ['contact', 'insurance', 'booking', 'address', 'document'];

const TripRecapTab: React.FC<TripRecapTabProps> = ({ viewerEmail, trip, expenses, payments, photos, documents, getUserName, settlements = [], balancesUpdating = false, activities = [], onNavigate, onAddExpense }) => {
  const [itinerary, setItinerary] = useState<ItinerarySummary[]>([]);
  const [decisions, setDecisions] = useState<DecisionSummary[]>([]);
  const [checklist, setChecklist] = useState<ChecklistSummary[]>([]);
  const [emergencyItems, setEmergencyItems] = useState<EmergencySummary[]>([]);
  const [overviewError, setOverviewError] = useState('');
  const [clock, setClock] = useState(() => Date.now());
  const [statsOpen, setStatsOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [assistantQuestion, setAssistantQuestion] = useState<string | null>(null);
  const { isEnabled } = useFeatureFlags();
  const currentUserEmail = viewerEmail.toLowerCase();
  const isCurrentUser = (email?: string) => email?.toLowerCase() === currentUserEmail;
  const assistantDisplayName = (email: string) => {
    const name = getUserName(email);
    if (name && name.toLowerCase() !== email.toLowerCase()) return name;
    const localPart = email.split('@')[0].replace(/[._-]+/g, ' ').trim();
    return localPart ? localPart.replace(/\b\w/g, (letter) => letter.toUpperCase()) : 'Trip member';
  };

  useEffect(() => {
    const timer = window.setInterval(() => setClock(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const subscribe = <T,>(path: string, setter: React.Dispatch<React.SetStateAction<T[]>>) => onSnapshot(
      collection(db, 'trips', trip.id, path),
      (snapshot) => {
        setter(snapshot.docs.map((item) => ({ id: item.id, ...item.data() } as T)));
      },
      () => setOverviewError('Some live overview details are unavailable right now.'),
    );
    const unsubscribers = [
      subscribe<ItinerarySummary>('itinerary', setItinerary),
      subscribe<DecisionSummary>('decisions', setDecisions),
      subscribe<ChecklistSummary>('checklist', setChecklist),
      subscribe<EmergencySummary>('emergencyPack', setEmergencyItems),
    ];
    return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
  }, [trip.id]);

  const totalExpense = expenses.reduce((sum, expense) => sum + Number(expense.amount || 0), 0);
  const topCategory = Object.entries(expenses.reduce<Record<string, number>>((acc, expense) => {
    const category = expense.category || 'Other';
    acc[category] = (acc[category] || 0) + Number(expense.amount || 0);
    return acc;
  }, {})).sort((a, b) => b[1] - a[1])[0];
  const topContributor = Object.entries(expenses.reduce<Record<string, number>>((acc, expense) => {
    getExpenseContributions(expense).forEach(({ email, amount }) => {
      acc[email] = (acc[email] || 0) + amount;
    });
    return acc;
  }, {})).sort((a, b) => b[1] - a[1])[0];

  const upcomingItinerary = useMemo(() => itinerary
    .filter((item) => item.status !== 'done' && item.status !== 'cancelled')
    .map((item) => ({ ...item, when: item.eventAtMillis || new Date(`${item.date || ''}T${item.startTime || '00:00'}:00`).getTime() }))
    .filter((item) => Number.isFinite(item.when) && item.when >= clock - 60 * 60_000)
    .sort((a, b) => a.when - b.when)
    .slice(0, 3), [itinerary, clock]);
  const openDecisions = decisions.filter((decision) => decision.status !== 'confirmed' && Number(decision.deadlineAtMillis || 0) > clock).length;
  const confirmedDecisions = decisions.filter((decision) => decision.status === 'confirmed').length;
  const completedTasks = checklist.filter((item) => item.completed).length;
  const taskProgress = checklist.length ? (completedTasks / checklist.length) * 100 : 0;
  const readyEmergencyCategories = new Set(emergencyItems.map((item) => item.category).filter((category) => category && emergencyCategories.includes(category))).size;
  const activeDocuments = documents.filter((item) => item.type !== 'folder' && !item.deletedAt);
  const myOwed = settlements
    .filter((item) => isCurrentUser(item.from))
    .reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const myReceiving = settlements
    .filter((item) => isCurrentUser(item.to))
    .reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const assistantAnswer = useMemo((): React.ReactNode => {
    if (!assistantQuestion) return '';
    if (assistantQuestion === 'owe') {
      const total = settlements.reduce((sum, item) => sum + Number(item.amount || 0), 0);
      return <Stack spacing={1}><Typography variant="h5" color="primary" sx={{ fontWeight: 600 }}>{currency(total)}</Typography><Typography>{total ? `${settlements.length} suggested settlement${settlements.length === 1 ? '' : 's'} remain.` : balancesUpdating ? 'Balances are updating after the latest change.' : 'Everyone is settled up based on the recorded expenses.'}</Typography></Stack>;
    }
    if (assistantQuestion === 'personal-balance') {
      const mySettlements = settlements.filter((item) => isCurrentUser(item.from) || isCurrentUser(item.to));
      const owed = mySettlements.filter((item) => isCurrentUser(item.from)).reduce((sum, item) => sum + Number(item.amount || 0), 0);
      const receiving = mySettlements.filter((item) => isCurrentUser(item.to)).reduce((sum, item) => sum + Number(item.amount || 0), 0);
      if (owed) return <Stack spacing={0.5}><Typography variant="overline" color="error">You owe</Typography><Typography variant="h4" sx={{ fontWeight: 600 }}>{currency(owed)}</Typography><Typography color="text.secondary">Open Finances to see who you need to pay.</Typography></Stack>;
      if (receiving) return <Stack spacing={0.5}><Typography variant="overline" color="success.main">You get</Typography><Typography variant="h4" color="success.main" sx={{ fontWeight: 600 }}>{currency(receiving)}</Typography><Typography color="text.secondary">Open Finances to see who needs to pay you.</Typography></Stack>;
      if (balancesUpdating) return <Typography>Balances are updating after the latest change.</Typography>;
      return <Stack spacing={0.5}><Typography variant="h5" sx={{ fontWeight: 600 }}>You’re settled</Typography><Typography color="text.secondary">No outstanding amount is assigned to you.</Typography></Stack>;
    }
    if (assistantQuestion === 'paid-most') return topContributor ? <Stack spacing={0.5}><Typography variant="h5" sx={{ fontWeight: 600 }}>{assistantDisplayName(topContributor[0])}</Typography><Typography>has paid the most so far: <strong>{currency(topContributor[1])}</strong></Typography></Stack> : <Typography>No expenses have been recorded yet.</Typography>;
    if (assistantQuestion === 'total-cost') return <Stack spacing={0.5}><Typography variant="h4" sx={{ fontWeight: 600 }}>{currency(totalExpense)}</Typography><Typography color="text.secondary">Total recorded trip expenses.</Typography></Stack>;
    if (assistantQuestion === 'my-share') return <Stack spacing={0.5}><Typography variant="h4" sx={{ fontWeight: 600 }}>{currency(totalExpense / Math.max(trip.users.length, 1))}</Typography><Typography color="text.secondary">Approximate equal share per person.</Typography></Stack>;
    if (assistantQuestion === 'biggest-expense') { const item = expenses.slice().sort((a, b) => Number(b.amount) - Number(a.amount))[0]; return item ? <Stack spacing={0.5}><Typography sx={{ fontWeight: 600 }}>{item.description || item.category || 'Largest expense'}</Typography><Typography variant="h5">{currency(item.amount)}</Typography></Stack> : <Typography>No expenses have been recorded yet.</Typography>; }
    if (assistantQuestion === 'largest-category') return topCategory ? <Typography><strong>{topCategory[0]}</strong> is the largest category at <strong>{currency(topCategory[1])}</strong>.</Typography> : <Typography>No expense categories are available yet.</Typography>;
    if (assistantQuestion === 'pending-decisions') return <Typography>{openDecisions ? `${openDecisions} decision${openDecisions === 1 ? '' : 's'} still need${openDecisions === 1 ? 's' : ''} attention.` : 'There are no pending decisions.'}</Typography>;
    if (assistantQuestion === 'incomplete-tasks') return <Typography>{checklist.length - completedTasks} checklist item{checklist.length - completedTasks === 1 ? '' : 's'} remain incomplete.</Typography>;
    if (assistantQuestion === 'members') return <Typography>{trip.users.length} people are part of this trip.</Typography>;
    if (assistantQuestion === 'documents') return <Typography>{activeDocuments.length} active document{activeDocuments.length === 1 ? '' : 's'} are available.</Typography>;
    if (assistantQuestion === 'my-expenses') {
      const mine = expenses.flatMap(getExpenseContributions).filter(({ email }) => isCurrentUser(email));
      return <Typography>You paid for <strong>{mine.length}</strong> expense{mine.length === 1 ? '' : 's'}, totalling <strong>{currency(mine.reduce((sum, item) => sum + item.amount, 0))}</strong>.</Typography>;
    }
    if (assistantQuestion === 'payments') return <Typography>{payments.length} payment{payments.length === 1 ? '' : 's'} recorded, totalling <strong>{currency(payments.reduce((sum, item) => sum + Number(item.amount || 0), 0))}</strong>.</Typography>;
    if (assistantQuestion === 'recent') return <Typography>{activities.length ? `${activities.length} recent transaction update${activities.length === 1 ? '' : 's'} are recorded in the timeline.` : 'No recent transaction updates are available.'}</Typography>;
    if (assistantQuestion === 'paid-where') {
      const byPerson = Object.entries(expenses.reduce<Record<string, Record<string, number>>>((all, expense) => {
        const category = expense.category || 'Other';
        getExpenseContributions(expense).forEach(({ email, amount }) => {
          const person = all[email] ??= {};
          person[category] = (person[category] || 0) + amount;
        });
        return all;
      }, {}));
      return byPerson.length ? <Stack divider={<Divider flexItem />} spacing={1}>{byPerson.map(([email, categories]) => <Box key={email}><Typography sx={{ fontWeight: 600 }}>{assistantDisplayName(email)}</Typography><Typography variant="body2" color="text.secondary">{Object.entries(categories).sort((a, b) => b[1] - a[1]).map(([category, amount]) => `${category}: ${currency(amount)}`).join('  •  ')}</Typography></Box>)}</Stack> : <Typography>No expense details have been recorded yet.</Typography>;
    }
    if (assistantQuestion === 'next') return upcomingItinerary[0] ? <Stack spacing={0.5}><Typography variant="h6" sx={{ fontWeight: 600 }}>{upcomingItinerary[0].title || 'Next activity'}</Typography><Typography color="text.secondary">{upcomingItinerary[0].location ? `Location: ${upcomingItinerary[0].location}` : 'No location added yet.'}</Typography></Stack> : <Typography>There is nothing upcoming in the itinerary yet.</Typography>;
    if (assistantQuestion === 'checklist') return checklist.length ? <Stack spacing={1}><Typography variant="h5" sx={{ fontWeight: 600 }}>{Math.round(taskProgress)}%</Typography><Typography>{completedTasks} of {checklist.length} checklist items completed.</Typography><LinearProgress variant="determinate" value={taskProgress} sx={{ height: 8, borderRadius: 4 }} /></Stack> : <Typography>The trip checklist is empty.</Typography>;
    return <Stack spacing={0.75}><Typography><strong>{trip.users.length}</strong> people</Typography><Typography><strong>{expenses.length}</strong> expenses recorded</Typography><Typography><strong>{itinerary.length}</strong> itinerary items planned</Typography></Stack>;
  }, [assistantQuestion, balancesUpdating, checklist.length, completedTasks, currentUserEmail, expenses, getUserName, itinerary.length, settlements, taskProgress, topContributor, trip.users.length, upcomingItinerary]);

  const assistantQuestions = [
    { key: 'owe', label: 'How much do we owe?', icon: <MoneyIcon fontSize="small" /> },
    { key: 'personal-balance', label: 'How much do I owe/get?', icon: <MoneyIcon fontSize="small" /> },
    { key: 'paid-most', label: 'Who paid the most?', icon: <PeopleIcon fontSize="small" /> },
    { key: 'paid-where', label: 'Who paid for what?', icon: <ReceiptIcon fontSize="small" /> },
    { key: 'next', label: "What's next?", icon: <ItineraryIcon fontSize="small" /> },
    { key: 'checklist', label: 'Checklist progress', icon: <ChecklistIcon fontSize="small" /> },
    { key: 'summary', label: 'Give me a summary', icon: <AssistantIcon fontSize="small" /> },
    { key: 'total-cost', label: 'What is the total trip cost?', icon: <MoneyIcon fontSize="small" /> },
    { key: 'my-share', label: 'What is my share?', icon: <MoneyIcon fontSize="small" /> },
    { key: 'biggest-expense', label: 'What was the biggest expense?', icon: <ReceiptIcon fontSize="small" /> },
    { key: 'largest-category', label: 'Which category cost the most?', icon: <ReceiptIcon fontSize="small" /> },
    { key: 'pending-decisions', label: 'What decisions are pending?', icon: <ChecklistIcon fontSize="small" /> },
    { key: 'incomplete-tasks', label: 'What tasks are incomplete?', icon: <ChecklistIcon fontSize="small" /> },
    { key: 'members', label: 'Who is joining?', icon: <PeopleIcon fontSize="small" /> },
    { key: 'documents', label: 'What documents are available?', icon: <DocumentIcon fontSize="small" /> },
    { key: 'my-expenses', label: 'Show expenses paid by me', icon: <ReceiptIcon fontSize="small" /> },
    { key: 'payments', label: 'What payments were made?', icon: <MoneyIcon fontSize="small" /> },
    { key: 'recent', label: 'What changed recently?', icon: <TimelineIcon fontSize="small" /> },
  ];

  const sectionFlag: Record<DashboardSection, FeatureFlagKey> = { finances: 'finances', media: 'media', docs: 'documents', people: 'people', locations: 'locations', planner: 'planner', chat: 'chat', checklist: 'checklist', itinerary: 'itinerary', decisions: 'decisions', emergency: 'emergency', timeline: 'timeline' };
  const stats = [
    { label: 'Members', value: trip.users.length, icon: <PeopleIcon />, section: 'people' as const },
    { label: 'Spent', value: currency(totalExpense), icon: <MoneyIcon />, section: 'finances' as const },
    { label: 'Media', value: photos.length, icon: <MediaIcon />, section: 'media' as const },
    { label: 'Docs', value: activeDocuments.length, icon: <DocumentIcon />, section: 'docs' as const },
    { label: 'Activities', value: itinerary.length, icon: <ItineraryIcon />, section: 'itinerary' as const },
  ].filter((stat) => isEnabled(sectionFlag[stat.section]));

  const openSection = (section: DashboardSection) => onNavigate?.(section);
  const sectionButton = (section: DashboardSection, label: string) => <Button size="small" sx={{ mt: 1.25 }} onClick={() => openSection(section)}>Open {label}</Button>;
  const quickLinks = [
    { label: 'Planner', icon: <PlannerIcon />, section: 'planner' as const },
    { label: 'Locations', icon: <LocationIcon />, section: 'locations' as const },
    { label: 'Chat', icon: <ChatIcon />, section: 'chat' as const },
  ].filter((item) => isEnabled(sectionFlag[item.section]));

  return <Box>
    {overviewError && <Alert severity="warning" sx={{ mb: 2 }}>{overviewError}</Alert>}

    <Box sx={{ display: { xs: 'none', md: 'block' }, mb: 2.5 }}>
      <Stack direction="row" alignItems="flex-end" justifyContent="space-between" gap={2} sx={{ mb: 2.5 }}>
        <Box><Typography variant="overline" color="primary" sx={{ fontWeight: 700 }}>Today in your trip</Typography><Typography variant="h4" sx={{ fontWeight: 700, letterSpacing: '-0.02em' }}>Keep {trip.name} moving</Typography><Typography color="text.secondary" sx={{ mt: 0.5 }}>The next plan, shared balance, and group progress in one view.</Typography></Box>
        {onAddExpense && <Button variant="contained" startIcon={<AddIcon />} onClick={onAddExpense}>Add expense</Button>}
      </Stack>
      <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 2fr) minmax(280px, 1fr)', gap: 2 }}>
        <Card variant="outlined" sx={{ borderRadius: 2.5 }}><CardContent sx={{ p: 3, '&:last-child': { pb: 3 } }}><Stack direction="row" justifyContent="space-between" alignItems="flex-start" gap={2}><Box><Typography variant="overline" color="text.secondary">Your route</Typography><Typography variant="h6" sx={{ fontWeight: 700 }}>Next activities</Typography></Box><Button size="small" onClick={() => openSection('itinerary')}>Open itinerary</Button></Stack><Stack spacing={0} sx={{ mt: 2.5 }}>{upcomingItinerary.length === 0 ? <Box sx={{ py: 2 }}><Typography sx={{ fontWeight: 600 }}>No upcoming activities</Typography><Typography variant="body2" color="text.secondary">Add the next stop to start your route.</Typography></Box> : upcomingItinerary.map((item, index) => <Box key={item.id} sx={{ display: 'grid', gridTemplateColumns: '28px 1fr', gap: 1.5, position: 'relative', pb: index === upcomingItinerary.length - 1 ? 0 : 2.25, '&::after': index === upcomingItinerary.length - 1 ? undefined : { content: '""', position: 'absolute', left: 13, top: 24, bottom: 0, borderLeft: 1, borderColor: 'divider' } }}><Box sx={{ width: 24, height: 24, borderRadius: '50%', border: 2, borderColor: 'primary.main', bgcolor: 'background.paper', zIndex: 1 }} /><Box><Typography sx={{ fontWeight: 650 }}>{new Date(item.when).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · {item.title || 'Trip activity'}</Typography><Typography variant="body2" color="text.secondary">{item.location || 'Location not added'}</Typography></Box></Box>)}</Stack></CardContent></Card>
        <Card variant="outlined" onClick={() => openSection('finances')} sx={{ borderRadius: 2.5, cursor: onNavigate ? 'pointer' : 'default' }}><CardContent sx={{ p: 3, '&:last-child': { pb: 3 } }}><Typography variant="overline" color="text.secondary">Your balance</Typography>{myOwed > 0 ? <Typography variant="h4" color="error.main" sx={{ fontWeight: 700 }}>You owe {currency(myOwed)}</Typography> : myReceiving > 0 ? <Typography variant="h4" color="success.main" sx={{ fontWeight: 700 }}>You get {currency(myReceiving)}</Typography> : <Typography variant="h4" sx={{ fontWeight: 700 }}>{balancesUpdating ? 'Updating balances…' : 'You’re settled'}</Typography>}<Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>{currency(totalExpense)} total group spend</Typography><Divider sx={{ my: 2.5 }} /><Typography sx={{ fontWeight: 650 }}>Next action</Typography><Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>{settlements.length ? `Review ${settlements.length} unsettled balance${settlements.length === 1 ? '' : 's'}.` : balancesUpdating ? 'Updating after the latest change…' : 'No settlement action is needed.'}</Typography><Button size="small" sx={{ mt: 1.5, px: 0 }} onClick={(event) => { event.stopPropagation(); openSection('finances'); }}>Review finances</Button></CardContent></Card>
      </Box>
      <Paper variant="outlined" sx={{ mt: 2, borderRadius: 2.5, p: 2 }}><Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))' }}>{stats.map((stat, index) => <Box key={stat.label} onClick={() => openSection(stat.section)} sx={{ textAlign: 'center', cursor: onNavigate ? 'pointer' : 'default', borderLeft: index ? 1 : 0, borderColor: 'divider' }}><Typography variant="h6" sx={{ fontWeight: 700 }}>{stat.value}</Typography><Typography variant="caption" color="text.secondary">{stat.label}</Typography></Box>)}</Box></Paper>
    </Box>

    <Box sx={{ display: { xs: 'block', md: 'none' }, mb: 2.25 }}>
      <Stack direction="row" alignItems="flex-start" justifyContent="space-between" gap={1}><Box><Typography variant="h5" sx={{ fontWeight: 700 }}>Trip dashboard</Typography><Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>{settlements.length + Math.max(checklist.length - completedTasks, 0) + openDecisions} things may need attention.</Typography></Box><IconButton aria-label="Plan with AI" onClick={() => setAiOpen(true)} sx={{ width: 44, height: 44, border: 1, borderColor: 'divider', borderRadius: 1.5 }}><RecapIcon color="primary" /></IconButton></Stack>
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 1.25, mt: 2 }}><Card onClick={() => openSection('finances')} sx={{ bgcolor: 'primary.main', color: 'primary.contrastText', cursor: 'pointer', borderRadius: 2.25 }}><CardContent sx={{ p: 2, '&:last-child': { pb: 2 } }}><Typography variant="caption" sx={{ opacity: 0.82 }}>Your balance</Typography><Typography variant="h6" sx={{ mt: 0.75, fontWeight: 700 }}>{myOwed ? `Owe ${currency(myOwed)}` : myReceiving ? `Get ${currency(myReceiving)}` : balancesUpdating ? 'Updating…' : 'Settled'}</Typography><Typography variant="caption" sx={{ opacity: 0.82 }}>{settlements.length} unsettled</Typography></CardContent></Card><Card variant="outlined" onClick={() => openSection('itinerary')} sx={{ cursor: 'pointer', borderRadius: 2.25 }}><CardContent sx={{ p: 2, '&:last-child': { pb: 2 } }}><Typography variant="caption" color="text.secondary">Next activity</Typography><Typography sx={{ mt: 0.75, fontWeight: 700, lineHeight: 1.25 }}>{upcomingItinerary[0]?.title || 'Add an activity'}</Typography><Typography variant="caption" color="text.secondary">{upcomingItinerary[0] ? new Date(upcomingItinerary[0].when).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' }) : 'Start the plan'}</Typography></CardContent></Card></Box>
      <Typography variant="h6" sx={{ mt: 2.5, mb: 1.25, fontWeight: 700 }}>Needs attention</Typography>
      <Paper variant="outlined" sx={{ borderRadius: 2.25, overflow: 'hidden' }}>{[
        { show: settlements.length > 0, icon: <MoneyIcon />, title: `${settlements.length} balance${settlements.length === 1 ? '' : 's'} unsettled`, detail: 'Review who pays whom', section: 'finances' as const },
        { show: checklist.length - completedTasks > 0, icon: <ChecklistIcon />, title: `${checklist.length - completedTasks} checklist item${checklist.length - completedTasks === 1 ? '' : 's'} open`, detail: 'Finish group preparations', section: 'checklist' as const },
        { show: openDecisions > 0, icon: <DecisionIcon />, title: `${openDecisions} decision${openDecisions === 1 ? '' : 's'} pending`, detail: 'Help the group decide', section: 'decisions' as const },
      ].filter((item) => item.show && isEnabled(sectionFlag[item.section])).map((item, index, list) => <Button key={item.section} fullWidth onClick={() => openSection(item.section)} startIcon={<Box sx={{ display: 'grid', placeItems: 'center', width: 40, height: 40, borderRadius: '50%', bgcolor: 'action.hover', color: 'primary.main' }}>{item.icon}</Box>} sx={{ minHeight: 72, justifyContent: 'flex-start', px: 2, py: 1.25, color: 'text.primary', borderRadius: 0, borderBottom: index < list.length - 1 ? 1 : 0, borderColor: 'divider', textAlign: 'left' }}><Box><Typography variant="body2" sx={{ fontWeight: 700 }}>{item.title}</Typography><Typography variant="caption" color="text.secondary">{item.detail}</Typography></Box></Button>)}{!settlements.length && completedTasks === checklist.length && !openDecisions && <Box sx={{ p: 2 }}><Typography sx={{ fontWeight: 650 }}>You’re all caught up</Typography><Typography variant="body2" color="text.secondary">Nothing needs immediate attention.</Typography></Box>}</Paper>
    </Box>

    <Card variant="outlined" sx={{ mb: 2.25, bgcolor: 'action.hover' }}>
      <CardContent sx={{ p: { xs: 2, md: 2.5 } }}>
        <Stack direction="row" spacing={1.25} alignItems="center" justifyContent="space-between">
          <Stack direction="row" spacing={1.25} alignItems="center">
          <Avatar sx={{ bgcolor: 'primary.main' }}><AssistantIcon /></Avatar>
          <Box sx={{ minWidth: 0 }}><Typography variant="h6">Trip assistant</Typography><Typography variant="body2" color="text.secondary">Ask about this trip and I’ll find the answer from your shared records.</Typography></Box>
          </Stack>
          <Button size="small" variant={assistantOpen ? 'outlined' : 'contained'} onClick={() => setAssistantOpen((open) => !open)}>{assistantOpen ? 'Hide' : 'Ask'}</Button>
        </Stack>
        {assistantOpen && <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" sx={{ mt: 1.75 }}>
          {assistantQuestions.map((question) => <Chip key={question.key} icon={question.icon} label={question.label} clickable onClick={() => setAssistantQuestion(question.key)} sx={{ bgcolor: 'background.paper' }} />)}
        </Stack>}
      </CardContent>
    </Card>

    <Card variant="outlined" sx={{ mb: 2.25, bgcolor: 'action.hover' }}>
      <CardContent><Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems={{ sm: 'center' }} justifyContent="space-between"><Box><Typography variant="h6">AI trip planner</Typography><Typography variant="body2" color="text.secondary">Ask for itinerary ideas and practical travel guidance for this trip.</Typography></Box><Button variant="contained" startIcon={<RecapIcon />} onClick={() => setAiOpen(true)}>Plan with AI</Button></Stack></CardContent>
    </Card>

    <Dialog open={aiOpen} onClose={() => setAiOpen(false)} fullWidth maxWidth="md" scroll="paper">
      <DialogTitle>AI trip planner</DialogTitle><DialogContent dividers><ItineraryAiChat tripId={trip.id} /></DialogContent>
    </Dialog>

    <Dialog open={Boolean(assistantQuestion)} onClose={() => setAssistantQuestion(null)} fullWidth maxWidth="sm">
      <DialogTitle sx={{ pr: 6 }}>Trip assistant<IconButton aria-label="Close assistant" onClick={() => setAssistantQuestion(null)} sx={{ position: 'absolute', right: 8, top: 8 }}><CloseIcon /></IconButton></DialogTitle>
      <DialogContent><Paper variant="outlined" sx={{ p: { xs: 2, sm: 2.5 }, mb: 2, borderRadius: 2, bgcolor: 'action.hover' }}>{assistantAnswer}</Paper><Button variant="outlined" onClick={() => { setAssistantQuestion(null); if (assistantQuestion === 'owe' || assistantQuestion === 'personal-balance' || assistantQuestion === 'paid-where') onNavigate?.('finances'); else if (assistantQuestion === 'next') onNavigate?.('itinerary'); else if (assistantQuestion === 'checklist') onNavigate?.('checklist'); }}>Open related section</Button></DialogContent>
    </Dialog>

    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))' }, gap: 1.25, mb: 2.25 }}>
      {[
        { title: upcomingItinerary.length ? 'Review your itinerary' : 'Add the first activity', text: upcomingItinerary.length ? `${upcomingItinerary.length} upcoming item${upcomingItinerary.length === 1 ? '' : 's'} need a quick review.` : 'Add places, times, owners, and reminders for the group.', section: 'itinerary' as const, label: 'Open itinerary', icon: <ItineraryIcon color="primary" /> },
        { title: checklist.length && completedTasks < checklist.length ? 'Finish the checklist' : 'Start the checklist', text: checklist.length ? `${completedTasks} of ${checklist.length} items completed.` : 'Track packing, bookings, shopping, and responsibilities.', section: 'checklist' as const, label: 'Open checklist', icon: <ChecklistIcon color="primary" /> },
        { title: activeDocuments.length ? 'Review trip documents' : 'Add trip documents', text: activeDocuments.length ? `${activeDocuments.length} document${activeDocuments.length === 1 ? '' : 's'} available to the group.` : 'Keep tickets, bookings, and confirmations together.', section: 'docs' as const, label: 'Open documents', icon: <DocumentIcon color="primary" /> },
        { title: openDecisions ? 'Vote on group decisions' : 'Create a group decision', text: openDecisions ? `${openDecisions} vote${openDecisions === 1 ? '' : 's'} still need attention.` : 'Compare options and decide together.', section: 'decisions' as const, label: 'Open decisions', icon: <DecisionIcon color="primary" /> },
      ].filter((action) => isEnabled(sectionFlag[action.section])).map((action) => (
        <Card key={action.section} variant="outlined" sx={{ bgcolor: 'action.hover' }}>
          <CardContent sx={{ p: { xs: 1.5, sm: 2 }, '&:last-child': { pb: { xs: 1.5, sm: 2 } } }}>
            <Stack direction="row" spacing={1} alignItems="flex-start"><Box sx={{ mt: 0.25 }}>{action.icon}</Box><Box sx={{ minWidth: 0, flex: 1 }}><Typography sx={{ fontWeight: 600 }}>{action.title}</Typography><Typography variant="body2" color="text.secondary">{action.text}</Typography><Button size="small" onClick={() => openSection(action.section)} sx={{ mt: 0.75, px: 0 }}>{action.label}</Button></Box></Stack>
          </CardContent>
        </Card>
      ))}
    </Box>

    

    <Stack spacing={2.25}>
      <Typography variant="h6">Next up</Typography>
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 2fr) minmax(280px, 1fr)' }, gap: 2 }}>
        <Card variant="outlined"><CardContent><Stack direction="row" alignItems="center" gap={1}><Avatar sx={{ bgcolor: 'primary.main' }}><ItineraryIcon /></Avatar><Box><Typography variant="h6">Next activities</Typography><Typography variant="body2" color="text.secondary">Your upcoming trip schedule</Typography></Box></Stack><Stack spacing={1} sx={{ mt: 2 }}>{upcomingItinerary.length === 0 ? <Typography color="text.secondary">No upcoming activities. Add the next stop to your itinerary.</Typography> : upcomingItinerary.map((item) => <Box key={item.id} sx={{ p: 1.25, bgcolor: 'action.hover', borderRadius: 1.5 }}><Typography sx={{ fontWeight: 600 }}>{item.title || 'Trip activity'}</Typography><Typography variant="body2" color="text.secondary">{new Date(item.when).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}{item.location ? ` · ${item.location}` : ''}</Typography></Box>)}</Stack>{sectionButton('itinerary', 'itinerary')}</CardContent></Card>
        <Card variant="outlined"><CardContent><Stack direction="row" alignItems="center" gap={1}><Avatar sx={{ bgcolor: 'secondary.main' }}><MoneyIcon /></Avatar><Box><Typography variant="h6">Group settlements</Typography><Typography variant="body2" color="text.secondary">{settlements.length} payment{settlements.length === 1 ? '' : 's'} remaining</Typography></Box></Stack><Typography variant="h4" sx={{ mt: 2 }}>{currency(settlements.reduce((sum, item) => sum + Number(item.amount || 0), 0))}</Typography><Typography variant="body2" color="text.secondary">Total suggested settlement amount</Typography>{sectionButton('finances', 'finances')}</CardContent></Card>
      </Box>

      <Card><CardContent sx={{ p: { xs: 2, md: 2.5 } }}><Stack direction="row" justifyContent="space-between" gap={1} alignItems="center"><Typography variant="h6">Trip overview</Typography><Chip size="small" color={trip.isActive === false ? 'default' : 'success'} label={trip.isActive === false ? 'Completed' : 'Active'} /></Stack><Box role="button" tabIndex={0} onClick={() => setStatsOpen((open) => !open)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setStatsOpen((open) => !open); } }} sx={{ display: { xs: 'flex', sm: 'none' }, mt: 1.25, color: 'primary.main', cursor: 'pointer', fontWeight: 700, fontSize: '0.8rem' }}>{statsOpen ? 'Hide trip statistics' : 'Show trip statistics'}</Box><Collapse in={statsOpen || true} sx={{ display: { xs: statsOpen ? 'block' : 'none', sm: 'block' } }}><Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', sm: 'repeat(5, minmax(0, 1fr))' }, gap: 1, mt: 1.5 }}>{stats.map((stat) => <Box key={stat.label} sx={{ p: 1, borderRadius: 1.5, bgcolor: 'action.hover', cursor: onNavigate ? 'pointer' : 'default' }} onClick={() => openSection(stat.section)}><Box sx={{ color: 'primary.main', display: 'flex' }}>{stat.icon}</Box><Typography variant="subtitle1" sx={{ fontWeight: 600, mt: 0.25 }}>{stat.value}</Typography><Typography variant="caption" color="text.secondary">{stat.label}</Typography></Box>)}</Box></Collapse><Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 2, mb: 0.75, fontWeight: 700 }}>Quick access</Typography><Stack direction={{ xs: 'column', sm: 'row' }} spacing={0.75} sx={{ flexWrap: 'wrap' }}>{quickLinks.map((item) => <Button key={item.section} variant="outlined" size="small" startIcon={item.icon} onClick={() => openSection(item.section)} sx={{ justifyContent: { xs: 'flex-start', sm: 'center' }, alignSelf: { xs: 'stretch', sm: 'flex-start' }, width: { xs: '100%', sm: 'auto' }, px: 1.25 }}>{item.label}<Box component="span" sx={{ ml: { xs: 'auto', sm: 0.75 }, color: 'text.secondary' }}>Open</Box></Button>)}</Stack></CardContent></Card>

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))', lg: 'repeat(4, minmax(0, 1fr))' }, gap: 2, '& > :nth-of-type(1)': { display: isEnabled('decisions') ? undefined : 'none' }, '& > :nth-of-type(2)': { display: isEnabled('checklist') ? undefined : 'none' }, '& > :nth-of-type(3)': { display: isEnabled('emergency') ? undefined : 'none' }, '& > :nth-of-type(4)': { display: isEnabled('timeline') ? undefined : 'none' } }}>
        <Card variant="outlined"><CardContent><DecisionIcon color="primary" /><Typography variant="h6" sx={{ mt: 1 }}>Group decisions</Typography><Typography color="text.secondary">{openDecisions} open vote{openDecisions === 1 ? '' : 's'} · {confirmedDecisions} confirmed</Typography>{sectionButton('decisions', 'decisions')}</CardContent></Card>
        <Card variant="outlined"><CardContent><ChecklistIcon color="primary" /><Typography variant="h6" sx={{ mt: 1 }}>Checklist</Typography><Typography color="text.secondary">{completedTasks} of {checklist.length} completed</Typography><LinearProgress variant="determinate" value={taskProgress} sx={{ mt: 1.5, height: 7, borderRadius: 4 }} />{sectionButton('checklist', 'checklist')}</CardContent></Card>
        <Card variant="outlined"><CardContent><EmergencyIcon color={readyEmergencyCategories === emergencyCategories.length ? 'success' : 'error'} /><Typography variant="h6" sx={{ mt: 1 }}>Emergency pack</Typography><Typography color="text.secondary">{readyEmergencyCategories} of {emergencyCategories.length} essential sections ready</Typography>{sectionButton('emergency', 'emergency pack')}</CardContent></Card>
        <Card variant="outlined"><CardContent><TimelineIcon color="primary" /><Typography variant="h6" sx={{ mt: 1 }}>Recent activity</Typography><Typography color="text.secondary">{activities.length} transaction update{activities.length === 1 ? '' : 's'} recorded</Typography>{sectionButton('timeline', 'timeline')}</CardContent></Card>
      </Box>

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(2, minmax(0, 1fr))' }, gap: 2 }}>
        <Card><CardContent><Stack direction="row" spacing={1.5} alignItems="center"><Avatar sx={{ bgcolor: 'primary.main' }}><MoneyIcon /></Avatar><Box><Typography variant="h6">Top spending category</Typography><Typography color="text.secondary">{topCategory ? `${topCategory[0]} — ${currency(topCategory[1])}` : 'No expenses yet'}</Typography></Box></Stack></CardContent></Card>
        <Card><CardContent><Stack direction="row" spacing={1.5} alignItems="center"><Avatar sx={{ bgcolor: 'secondary.main' }}><PeopleIcon /></Avatar><Box><Typography variant="h6">Top contributor</Typography><Typography color="text.secondary">{topContributor ? `${getUserName(topContributor[0])} — ${currency(topContributor[1])}` : 'No contributors yet'}</Typography></Box></Stack></CardContent></Card>
      </Box>

    </Stack>
  </Box>;
};

export default TripRecapTab;
/* eslint-disable react-hooks/exhaustive-deps, react-hooks/preserve-manual-memoization */
