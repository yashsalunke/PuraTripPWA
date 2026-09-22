import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Avatar, Box, Button, Card, CardContent, Chip, Collapse, LinearProgress, Stack, Typography } from '@mui/material';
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
} from '@mui/icons-material';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase/config';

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
  trip: { id: string; name: string; users: string[]; totalAmount?: number; isActive?: boolean; planner?: string };
  expenses: Array<{ amount: number; category?: string; paidBy: string }>;
  payments: Array<{ amount: number }>;
  photos: Array<{ id: string }>;
  documents: Array<{ id: string; type?: string; deletedAt?: unknown }>;
  getUserName: (email: string) => string;
  settlements?: Array<{ amount: number }>;
  activities?: Array<{ id: string }>;
  onNavigate?: (section: DashboardSection) => void;
  onAddExpense?: () => void;
}

const currency = (amount: number) => `₹${Math.round(amount).toLocaleString('en-IN')}`;
const emergencyCategories = ['contact', 'insurance', 'booking', 'address', 'document'];

const TripRecapTab: React.FC<TripRecapTabProps> = ({ trip, expenses, photos, documents, getUserName, settlements = [], activities = [], onNavigate, onAddExpense }) => {
  const [itinerary, setItinerary] = useState<ItinerarySummary[]>([]);
  const [decisions, setDecisions] = useState<DecisionSummary[]>([]);
  const [checklist, setChecklist] = useState<ChecklistSummary[]>([]);
  const [emergencyItems, setEmergencyItems] = useState<EmergencySummary[]>([]);
  const [overviewError, setOverviewError] = useState('');
  const [clock, setClock] = useState(() => Date.now());
  const [statsOpen, setStatsOpen] = useState(false);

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
    acc[expense.paidBy] = (acc[expense.paidBy] || 0) + Number(expense.amount || 0);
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

  const stats = [
    { label: 'Members', value: trip.users.length, icon: <PeopleIcon />, section: 'people' as const },
    { label: 'Spent', value: currency(totalExpense || trip.totalAmount || 0), icon: <MoneyIcon />, section: 'finances' as const },
    { label: 'Media', value: photos.length, icon: <MediaIcon />, section: 'media' as const },
    { label: 'Docs', value: activeDocuments.length, icon: <DocumentIcon />, section: 'docs' as const },
    { label: 'Activities', value: itinerary.length, icon: <ItineraryIcon />, section: 'itinerary' as const },
  ];

  const openSection = (section: DashboardSection) => onNavigate?.(section);
  const sectionButton = (section: DashboardSection, label: string) => <Button size="small" sx={{ mt: 1.25 }} onClick={() => openSection(section)}>Open {label}</Button>;
  const quickLinks = [
    { label: 'Planner', icon: <PlannerIcon />, section: 'planner' as const },
    { label: 'Locations', icon: <LocationIcon />, section: 'locations' as const },
    { label: 'Chat', icon: <ChatIcon />, section: 'chat' as const },
  ];

  return <Box>
    <Box sx={{ mb: { xs: 2, md: 3 } }}>
      <Typography variant="overline" color="primary" sx={{ fontWeight: 800 }}>Trip overview</Typography>
      <Typography variant="h5" sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><RecapIcon color="primary" />Trip Dashboard</Typography>
      {onAddExpense && <Button size="small" variant="contained" startIcon={<AddIcon />} onClick={onAddExpense} sx={{ display: { xs: 'none', sm: 'inline-flex' }, mt: 1 }}>Add expense</Button>}
    </Box>

    {overviewError && <Alert severity="warning" sx={{ mb: 2 }}>{overviewError}</Alert>}

    <Stack spacing={2.25}>
      <Typography variant="h6">Next up</Typography>
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 2fr) minmax(280px, 1fr)' }, gap: 2 }}>
        <Card variant="outlined"><CardContent><Stack direction="row" alignItems="center" gap={1}><Avatar sx={{ bgcolor: 'primary.main' }}><ItineraryIcon /></Avatar><Box><Typography variant="h6">Next activities</Typography><Typography variant="body2" color="text.secondary">Your upcoming trip schedule</Typography></Box></Stack><Stack spacing={1} sx={{ mt: 2 }}>{upcomingItinerary.length === 0 ? <Typography color="text.secondary">No upcoming activities. Add the next stop to your itinerary.</Typography> : upcomingItinerary.map((item) => <Box key={item.id} sx={{ p: 1.25, bgcolor: 'action.hover', borderRadius: 1.5 }}><Typography sx={{ fontWeight: 800 }}>{item.title || 'Trip activity'}</Typography><Typography variant="body2" color="text.secondary">{new Date(item.when).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}{item.location ? ` · ${item.location}` : ''}</Typography></Box>)}</Stack>{sectionButton('itinerary', 'itinerary')}</CardContent></Card>
        <Card variant="outlined"><CardContent><Stack direction="row" alignItems="center" gap={1}><Avatar sx={{ bgcolor: 'secondary.main' }}><MoneyIcon /></Avatar><Box><Typography variant="h6">Settlements</Typography><Typography variant="body2" color="text.secondary">{settlements.length} payment{settlements.length === 1 ? '' : 's'} remaining</Typography></Box></Stack><Typography variant="h4" sx={{ mt: 2 }}>{currency(settlements.reduce((sum, item) => sum + Number(item.amount || 0), 0))}</Typography><Typography variant="body2" color="text.secondary">Total suggested settlement amount</Typography>{sectionButton('finances', 'finances')}</CardContent></Card>
      </Box>

      <Card><CardContent sx={{ p: { xs: 2, md: 2.5 } }}><Stack direction="row" justifyContent="space-between" gap={1} alignItems="center"><Typography variant="h6">Trip overview</Typography><Chip size="small" color={trip.isActive === false ? 'default' : 'success'} label={trip.isActive === false ? 'Completed' : 'Active'} /></Stack><Box role="button" tabIndex={0} onClick={() => setStatsOpen((open) => !open)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setStatsOpen((open) => !open); } }} sx={{ display: { xs: 'flex', sm: 'none' }, mt: 1.25, color: 'primary.main', cursor: 'pointer', fontWeight: 700, fontSize: '0.8rem' }}>{statsOpen ? 'Hide trip statistics' : 'Show trip statistics'}</Box><Collapse in={statsOpen || true} sx={{ display: { xs: statsOpen ? 'block' : 'none', sm: 'block' } }}><Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', sm: 'repeat(5, minmax(0, 1fr))' }, gap: 1, mt: 1.5 }}>{stats.map((stat) => <Box key={stat.label} sx={{ p: 1, borderRadius: 1.5, bgcolor: 'action.hover', cursor: onNavigate ? 'pointer' : 'default' }} onClick={() => openSection(stat.section)}><Box sx={{ color: 'primary.main', display: 'flex' }}>{stat.icon}</Box><Typography variant="subtitle1" sx={{ fontWeight: 800, mt: 0.25 }}>{stat.value}</Typography><Typography variant="caption" color="text.secondary">{stat.label}</Typography></Box>)}</Box></Collapse><Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 2, mb: 0.75, fontWeight: 700 }}>Quick access</Typography><Stack direction={{ xs: 'column', sm: 'row' }} spacing={0.75} sx={{ flexWrap: 'wrap' }}>{quickLinks.map((item) => <Button key={item.section} variant="outlined" size="small" startIcon={item.icon} onClick={() => openSection(item.section)} sx={{ justifyContent: { xs: 'flex-start', sm: 'center' }, alignSelf: { xs: 'stretch', sm: 'flex-start' }, width: { xs: '100%', sm: 'auto' }, px: 1.25 }}>{item.label}<Box component="span" sx={{ ml: { xs: 'auto', sm: 0.75 }, color: 'text.secondary' }}>Open</Box></Button>)}</Stack></CardContent></Card>

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))', lg: 'repeat(4, minmax(0, 1fr))' }, gap: 2 }}>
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
