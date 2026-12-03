import { useState, type MouseEvent } from 'react';
import { Badge, BottomNavigation, BottomNavigationAction, Box, Button, ListItemIcon, ListItemText, Menu, MenuItem, Paper, Typography } from '@mui/material';
import { AttachMoney, PermMedia, People, Edit, Chat, LocationOn, Description, Timeline, Dashboard, Checklist, EventNote, HowToVote, HealthAndSafety, GridView } from '@mui/icons-material';
import { useFeatureFlags, type FeatureFlagKey } from '../../contexts/FeatureFlagContext';

export const TRIP_SECTIONS = [
  { label: 'Dashboard', slug: 'dashboard', icon: <Dashboard />, value: 0 },
  { label: 'Expenses & payments', slug: 'finances', icon: <AttachMoney />, value: 1 },
  { label: 'Media', slug: 'media', icon: <PermMedia />, value: 2 },
  { label: 'Docs', slug: 'docs', icon: <Description />, value: 3 },
  { label: 'People', slug: 'people', icon: <People />, value: 4 },
  { label: 'Itinerary', slug: 'itinerary', icon: <EventNote />, value: 5 },
  { label: 'Locations', slug: 'locations', icon: <LocationOn />, value: 6 },
  { label: 'Planner', slug: 'planner', icon: <Edit />, value: 7 },
  { label: 'Chat', slug: 'chat', icon: <Chat />, value: 8 },
  { label: 'Timeline', slug: 'timeline', icon: <Timeline />, value: 9 },
  { label: 'Checklist', slug: 'checklist', icon: <Checklist />, value: 10 },
  { label: 'Decisions', slug: 'decisions', icon: <HowToVote />, value: 12 },
  { label: 'Emergency Pack', slug: 'emergency', icon: <HealthAndSafety />, value: 13 },
] as const;

const GROUPS = [
  { label: 'Dashboard', icon: <Dashboard />, value: 0, children: [0] },
  { label: 'Expenses & payments', icon: <AttachMoney />, value: 1, children: [1] },
  { label: 'Plan', icon: <EventNote />, value: 5, children: [5, 7, 10, 12] },
  { label: 'Files', icon: <PermMedia />, value: 2, children: [2, 3] },
  { label: 'Updates', icon: <Chat />, value: 8, children: [8, 9] },
  { label: 'Trip info', icon: <People />, value: 4, children: [4, 6, 13] },
] as const;

interface Props { value: number; onChange: (value: number) => void; attention?: Partial<Record<'finances' | 'chat' | 'checklist' | 'decisions', number>> }

const TripSectionNavigation = ({ value, onChange, attention = {} }: Props) => {
  const { isEnabled } = useFeatureFlags();
  const [mobileMenu, setMobileMenu] = useState<'plan' | 'updates' | 'more' | null>(null);
  const [mobileAnchor, setMobileAnchor] = useState<HTMLElement | null>(null);
  const flags: Record<string, FeatureFlagKey> = { finances: 'finances', media: 'media', docs: 'documents', people: 'people', itinerary: 'itinerary', locations: 'locations', planner: 'planner', chat: 'chat', timeline: 'timeline', checklist: 'checklist', decisions: 'decisions', emergency: 'emergency' };
  const sections = TRIP_SECTIONS.filter((section) => !flags[section.slug] || isEnabled(flags[section.slug]));
  const visibleValues = new Set(sections.map((section) => section.value));
  const groups = GROUPS.map((group) => ({ ...group, children: group.children.filter((child) => visibleValues.has(child)) })).filter((group) => group.children.length);
  const activeGroup = groups.find((group) => (group.children as readonly number[]).includes(value)) || groups[0];

  const openMenu = (event: MouseEvent<HTMLElement>, menu: 'plan' | 'updates' | 'more') => { setMobileAnchor(event.currentTarget); setMobileMenu(menu); };
  const closeMenu = () => { setMobileAnchor(null); setMobileMenu(null); };
  const menuSections = mobileMenu === 'plan'
    ? sections.filter((section) => [5, 7, 10, 12].includes(section.value))
    : mobileMenu === 'updates'
      ? sections.filter((section) => [8, 9].includes(section.value))
      : sections.filter((section) => [2, 3, 4, 6, 13].includes(section.value));

  return <>
    <Paper variant="outlined" component="nav" aria-label="Trip sections" sx={{ display: { xs: 'none', md: 'block' }, width: 220, flexShrink: 0, alignSelf: 'flex-start', position: 'sticky', top: 'calc(var(--app-header-offset) + 24px)', maxHeight: 'calc(100dvh - var(--app-header-offset) - 48px)', overflowY: 'auto', overscrollBehavior: 'contain', borderRadius: 2.5, p: 1.25 }}>
      <Typography variant="overline" color="text.secondary" sx={{ display: 'block', px: 1.25, py: 0.5, fontWeight: 700 }}>Trip sections</Typography>
      <Box sx={{ display: 'grid', gap: 0.5 }}>
        {groups.map((group) => {
          const selected = activeGroup?.value === group.value;
          const badge = group.value === 1 ? attention.finances : group.value === 8 ? attention.chat : undefined;
          return <Box key={group.value}>
            <Button fullWidth startIcon={<Badge badgeContent={badge || undefined} color="error">{group.icon}</Badge>} onClick={() => onChange((group.children as readonly number[]).includes(value) ? value : group.children[0])} sx={{ minHeight: 44, justifyContent: 'flex-start', px: 1.25, borderRadius: 1.5, color: selected ? 'primary.contrastText' : 'text.primary', bgcolor: selected ? 'primary.main' : 'transparent', '&:hover': { bgcolor: selected ? 'primary.dark' : 'action.hover' }, '& .MuiButton-startIcon': { mr: 1.25 } }}>{group.label}</Button>
            {group.children.length > 1 && <Box sx={{ display: 'grid', gap: 0.25, mt: 0.5, mb: 0.75, ml: 2.25, pl: 1.5, borderLeft: 1, borderColor: 'divider' }}>
              {sections.filter((section) => group.children.includes(section.value)).map((section) => <Button key={section.value} size="small" onClick={() => onChange(section.value)} sx={{ minHeight: 40, justifyContent: 'flex-start', px: 1, color: section.value === value ? 'primary.main' : 'text.secondary', fontWeight: section.value === value ? 700 : 500 }}>{section.label}</Button>)}
            </Box>}
          </Box>;
        })}
      </Box>
    </Paper>

    <Menu anchorEl={mobileAnchor} open={Boolean(mobileMenu && mobileAnchor)} onClose={closeMenu} anchorOrigin={{ vertical: 'top', horizontal: 'center' }} transformOrigin={{ vertical: 'bottom', horizontal: 'center' }} slotProps={{ paper: { sx: { mb: 1, minWidth: 250, maxWidth: 'calc(100vw - 24px)', borderRadius: 2.5 } } }}>
      {menuSections.map((section) => <MenuItem key={section.value} selected={section.value === value} onClick={() => { onChange(section.value); closeMenu(); }} sx={{ minHeight: 48 }}><ListItemIcon sx={{ color: section.value === value ? 'primary.main' : 'inherit' }}>{section.icon}</ListItemIcon><ListItemText primary={section.label} primaryTypographyProps={{ fontWeight: section.value === value ? 700 : 500 }} /></MenuItem>)}
    </Menu>

    <Paper elevation={8} component="nav" aria-label="Mobile trip sections" sx={{ display: { xs: 'block', md: 'none' }, position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 1200, pb: 'env(safe-area-inset-bottom, 0px)', borderTop: 1, borderColor: 'divider' }}>
      <BottomNavigation showLabels value={activeGroup?.value === 0 ? 0 : activeGroup?.value === 5 ? 5 : activeGroup?.value === 1 ? 1 : activeGroup?.value === 8 ? 8 : -1} sx={{ height: 64, bgcolor: 'background.paper', '& .MuiBottomNavigationAction-root': { minWidth: 0, minHeight: 64, px: 0.25, fontSize: '0.66rem' }, '& .MuiSvgIcon-root': { fontSize: 21 } }}>
        <BottomNavigationAction label="Home" value={0} icon={<Dashboard />} onClick={() => onChange(0)} />
        <BottomNavigationAction label="Plan" value={5} icon={<EventNote />} onClick={(event) => openMenu(event, 'plan')} />
        {visibleValues.has(1) && <BottomNavigationAction label="Money" value={1} icon={<Badge badgeContent={attention.finances || undefined} color="error"><AttachMoney /></Badge>} onClick={() => onChange(1)} />}
        {visibleValues.has(8) && <BottomNavigationAction label="Updates" value={8} icon={<Badge badgeContent={attention.chat || undefined} color="error"><Chat /></Badge>} onClick={(event) => openMenu(event, 'updates')} />}
        <BottomNavigationAction label="More" value={-1} icon={<GridView />} onClick={(event) => openMenu(event, 'more')} />
      </BottomNavigation>
    </Paper>
  </>;
};

export default TripSectionNavigation;
