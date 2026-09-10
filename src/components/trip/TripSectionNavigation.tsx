import { Box, Button, Tab, Tabs, Typography } from '@mui/material';
import { AttachMoney, PermMedia, People, Edit, Chat, LocationOn, Description, Timeline, AutoAwesome, Checklist, EventNote, HowToVote, HealthAndSafety } from '@mui/icons-material';

export const TRIP_SECTIONS = [
  { label: 'Dashboard', shortLabel: 'Dashboard', slug: 'dashboard', icon: <AutoAwesome />, value: 0 },
  { label: 'Finances', shortLabel: 'Money', slug: 'finances', icon: <AttachMoney />, value: 1 },
  { label: 'Media', shortLabel: 'Media', slug: 'media', icon: <PermMedia />, value: 2 },
  { label: 'Docs', shortLabel: 'Docs', slug: 'docs', icon: <Description />, value: 3 },
  { label: 'People', shortLabel: 'People', slug: 'people', icon: <People />, value: 4 },
  { label: 'Itinerary', shortLabel: 'Days', slug: 'itinerary', icon: <EventNote />, value: 5 },
  { label: 'Locations', shortLabel: 'Map', slug: 'locations', icon: <LocationOn />, value: 6 },
  { label: 'Planner', shortLabel: 'Plan', slug: 'planner', icon: <Edit />, value: 7 },
  { label: 'Chat', shortLabel: 'Chat', slug: 'chat', icon: <Chat />, value: 8 },
  { label: 'Timeline', shortLabel: 'Timeline', slug: 'timeline', icon: <Timeline />, value: 9 },
  { label: 'Checklist', shortLabel: 'Tasks', slug: 'checklist', icon: <Checklist />, value: 10 },
  { label: 'Decisions', shortLabel: 'Vote', slug: 'decisions', icon: <HowToVote />, value: 12 },
  { label: 'Emergency Pack', shortLabel: 'SOS', slug: 'emergency', icon: <HealthAndSafety />, value: 13 },
] as const;

const TRIP_SECTION_GROUPS = [
  { label: 'Dashboard', shortLabel: 'Home', icon: <AutoAwesome />, value: 0, children: [0] },
  { label: 'Plan', shortLabel: 'Plan', icon: <EventNote />, value: 5, children: [5, 7, 10, 12] },
  { label: 'Finances', shortLabel: 'Money', icon: <AttachMoney />, value: 1, children: [1] },
  { label: 'Files', shortLabel: 'Files', icon: <PermMedia />, value: 2, children: [2, 3] },
  { label: 'Updates', shortLabel: 'Updates', icon: <Chat />, value: 8, children: [8, 9] },
  { label: 'Trip Info', shortLabel: 'Info', icon: <People />, value: 4, children: [4, 6, 13] },
] as const;

interface Props { value: number; onChange: (value: number) => void }

const TripSectionNavigation = ({ value, onChange }: Props) => {
  const active = TRIP_SECTIONS.find((section) => section.value === value) || TRIP_SECTIONS[0];
  const activeGroup = TRIP_SECTION_GROUPS.find((group) => (group.children as readonly number[]).includes(active.value)) || TRIP_SECTION_GROUPS[0];
  const childSections = TRIP_SECTIONS.filter((section) => (activeGroup.children as readonly number[]).includes(section.value));
  return (
    <Box sx={{ bgcolor: 'background.paper', border: 1, borderColor: 'divider', borderRadius: { xs: 1.25, md: 2 }, mb: { xs: 1.5, md: 3 }, px: { xs: 0.75, md: 1 }, position: { xs: 'sticky', md: 'static' }, top: { xs: 60, md: 'auto' }, zIndex: 1000, boxShadow: { xs: 2, md: 0 } }}>
      <Box sx={{ display: { xs: 'block', md: 'none' }, py: 0.75 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, px: 0.25, mb: 0.5 }}>
          <Typography variant="caption" sx={{ fontWeight: 800, color: 'text.secondary' }}>Sections</Typography>
          <Typography variant="caption" sx={{ fontWeight: 800, color: 'primary.main' }}>{childSections.length > 1 ? `${activeGroup.label} · ${active.label}` : active.label}</Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 0.75, overflowX: 'auto', pb: 0.25, scrollSnapType: 'x proximity', WebkitOverflowScrolling: 'touch', scrollbarWidth: 'none', '&::-webkit-scrollbar': { display: 'none' } }}>
          {TRIP_SECTION_GROUPS.map((group) => {
            const selected = group.value === activeGroup.value;
            return <Button key={group.value} variant={selected ? 'contained' : 'text'} color={selected ? 'primary' : 'inherit'} onClick={() => onChange(group.value)} aria-label={group.label} aria-pressed={selected} title={group.label} sx={{ flex: '0 0 auto', minWidth: group.shortLabel.length > 6 ? 104 : 82, minHeight: 44, px: 1, py: 0.5, borderRadius: 1, bgcolor: selected ? 'primary.main' : 'action.hover', color: selected ? 'primary.contrastText' : 'text.primary', scrollSnapAlign: 'start', display: 'inline-flex', flexDirection: 'column', gap: 0.25, fontSize: '0.72rem', lineHeight: 1.1, fontWeight: 800, '& .MuiSvgIcon-root': { fontSize: 20 }, '&:hover': { bgcolor: selected ? 'primary.dark' : 'action.selected' } }}>{group.icon}<Box component="span" sx={{ maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis' }}>{group.shortLabel}</Box></Button>;
          })}
        </Box>
      </Box>
      <Tabs value={activeGroup.value} onChange={(_, nextValue) => onChange(nextValue)} variant="fullWidth" sx={{ display: { xs: 'none', md: 'flex' }, minHeight: 56, '& .MuiTabs-indicator': { height: 3, borderRadius: 3 }, '& .MuiTab-root': { minHeight: 56, minWidth: 0, px: 1, fontSize: '0.82rem' }, '& .MuiTab-iconWrapper': { mr: 0.75 } }}>
        {TRIP_SECTION_GROUPS.map((group) => <Tab key={group.value} value={group.value} icon={group.icon} iconPosition="start" label={group.label} />)}
      </Tabs>
      {childSections.length > 1 && (
        <Box sx={{ display: 'flex', gap: 0.75, overflowX: 'auto', py: 0.75, px: 0.25, borderTop: 1, borderColor: 'divider', scrollbarWidth: 'none', '&::-webkit-scrollbar': { display: 'none' } }}>
          {childSections.map((section) => {
            const selected = section.value === active.value;
            return <Button key={section.value} size="small" startIcon={section.icon} variant={selected ? 'contained' : 'text'} color={selected ? 'primary' : 'inherit'} onClick={() => onChange(section.value)} aria-pressed={selected} sx={{ flex: '0 0 auto', minHeight: 36, px: 1.25, fontWeight: 700, whiteSpace: 'nowrap', '& .MuiSvgIcon-root': { fontSize: 18 } }}>{section.label}</Button>;
          })}
        </Box>
      )}
    </Box>
  );
};

export default TripSectionNavigation;
