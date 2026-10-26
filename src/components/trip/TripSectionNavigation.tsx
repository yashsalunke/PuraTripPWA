// Plan and More are menu-only mobile controls; navigation occurs after a child
// section is selected to avoid duplicate destinations.
import { useCallback, useEffect, useRef, useState, type MouseEvent } from 'react';
import { Badge, BottomNavigation, BottomNavigationAction, Box, Button, IconButton, ListItemIcon, ListItemText, Menu, MenuItem, Paper, Tab, Tabs } from '@mui/material';
import { AttachMoney, PermMedia, People, Edit, Chat, LocationOn, Description, Timeline, AutoAwesome, Checklist, EventNote, HowToVote, HealthAndSafety, ChevronLeft, ChevronRight, ExpandMore } from '@mui/icons-material';
import { useFeatureFlags, type FeatureFlagKey } from '../../contexts/FeatureFlagContext';

export const TRIP_SECTIONS = [
  { label: 'Dashboard', slug: 'dashboard', icon: <AutoAwesome />, value: 0 },
  { label: 'Finances', slug: 'finances', icon: <AttachMoney />, value: 1 },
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

const TRIP_SECTION_GROUPS = [
  { label: 'Dashboard', icon: <AutoAwesome />, value: 0, children: [0] },
  { label: 'Finances', icon: <AttachMoney />, value: 1, children: [1] },
  { label: 'Plan', icon: <EventNote />, value: 5, children: [5, 7, 10, 12] },
  { label: 'Files', icon: <PermMedia />, value: 2, children: [2, 3] },
  { label: 'Updates', icon: <Chat />, value: 8, children: [8, 9] },
  { label: 'Trip Info', icon: <People />, value: 4, children: [4, 6, 13] },
] as const;

interface Props { value: number; onChange: (value: number) => void; attention?: Partial<Record<'finances' | 'chat' | 'checklist' | 'decisions', number>> }

interface ScrollAvailability { left: boolean; right: boolean }

const scrollFadeSx = {
  overflowX: 'auto',
  scrollSnapType: 'x proximity',
  WebkitOverflowScrolling: 'touch',
  scrollbarWidth: 'none',
  maskImage: 'linear-gradient(to right, transparent, #000 14px, #000 calc(100% - 14px), transparent)',
  WebkitMaskImage: 'linear-gradient(to right, transparent, #000 14px, #000 calc(100% - 14px), transparent)',
  '&::-webkit-scrollbar': { display: 'none' },
} as const;

const TripSectionNavigation = ({ value, onChange, attention = {} }: Props) => {
  const { isEnabled } = useFeatureFlags();
  const flagForSection: Record<string, FeatureFlagKey> = { finances: 'finances', media: 'media', docs: 'documents', people: 'people', itinerary: 'itinerary', locations: 'locations', planner: 'planner', chat: 'chat', timeline: 'timeline', checklist: 'checklist', decisions: 'decisions', emergency: 'emergency' };
  const visibleSections = TRIP_SECTIONS.filter((section) => !flagForSection[section.slug] || isEnabled(flagForSection[section.slug]));
  const visibleSectionValues = new Set(visibleSections.map((section) => section.value));
  const visibleGroups = TRIP_SECTION_GROUPS.map((group) => ({ ...group, children: group.children.filter((value) => visibleSectionValues.has(value)) })).filter((group) => group.children.length > 0) as Array<{ label: string; icon: React.ReactElement; value: number; children: number[] }>;
  const [compact, setCompact] = useState(false);
  const [groupScroll, setGroupScroll] = useState<ScrollAvailability>({ left: false, right: false });
  const [childScroll, setChildScroll] = useState<ScrollAvailability>({ left: false, right: false });
  const [mobileGroupValue, setMobileGroupValue] = useState<number | null>(null);
  const [mobileGroupAnchor, setMobileGroupAnchor] = useState<HTMLElement | null>(null);
  const [mobileMoreAnchor, setMobileMoreAnchor] = useState<HTMLElement | null>(null);
  const groupScrollerRef = useRef<HTMLDivElement | null>(null);
  const childScrollerRef = useRef<HTMLDivElement | null>(null);
  const groupRefs = useRef<Record<number, HTMLButtonElement | null>>({});
  const childRefs = useRef<Record<number, HTMLButtonElement | null>>({});
  const active = visibleSections.find((section) => section.value === value) || visibleSections[0];
  const activeGroup = visibleGroups.find((group) => (group.children as readonly number[]).includes(active.value)) || visibleGroups[0];
  const childSections = visibleSections.filter((section) => (activeGroup.children as readonly number[]).includes(section.value));
  const mobileGroup = visibleGroups.find((group) => group.value === mobileGroupValue);
  const mobileGroupSections = mobileGroup
    ? visibleSections.filter((section) => (mobileGroup.children as readonly number[]).includes(section.value))
    : [];

  const handleMobileGroup = (event: MouseEvent<HTMLElement>, group: (typeof visibleGroups)[number]) => {
    if (group.children.length === 1) {
      onChange(group.value);
      return;
    }
    setMobileGroupValue(group.value);
    setMobileGroupAnchor(event.currentTarget);
  };

  const closeMobileGroup = () => {
    setMobileGroupValue(null);
    setMobileGroupAnchor(null);
  };

  const updateScrollIndicators = useCallback(() => {
    const readAvailability = (element: HTMLDivElement | null): ScrollAvailability => {
      if (!element) return { left: false, right: false };
      return {
        left: element.scrollLeft > 2,
        right: element.scrollLeft + element.clientWidth < element.scrollWidth - 2,
      };
    };
    setGroupScroll(readAvailability(groupScrollerRef.current));
    setChildScroll(readAvailability(childScrollerRef.current));
  }, []);

  const scrollRow = (element: HTMLDivElement | null, direction: -1 | 1) => {
    if (!element) return;
    const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
    element.scrollBy({ left: direction * Math.max(180, element.clientWidth * 0.75), behavior });
  };

  useEffect(() => {
    const handleScroll = () => setCompact((current) => window.scrollY > (current ? 48 : 120));
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
    groupRefs.current[activeGroup.value]?.scrollIntoView({ behavior, block: 'nearest', inline: 'center' });
    childRefs.current[active.value]?.scrollIntoView({ behavior, block: 'nearest', inline: 'center' });
    const frame = window.requestAnimationFrame(updateScrollIndicators);
    return () => window.cancelAnimationFrame(frame);
  }, [active.value, activeGroup.value, updateScrollIndicators]);

  useEffect(() => {
    window.addEventListener('resize', updateScrollIndicators);
    const frame = window.requestAnimationFrame(updateScrollIndicators);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('resize', updateScrollIndicators);
    };
  }, [activeGroup.value, updateScrollIndicators]);

  return (
    <Box sx={{ bgcolor: { xs: 'transparent', md: 'background.paper' }, border: { xs: 0, md: 1 }, borderColor: 'divider', borderRadius: { xs: 0, md: 2 }, mb: { xs: 0, md: 3 }, mt: { xs: 0.5, md: 1 }, px: { xs: 0, md: 1 }, position: 'static', top: 'auto', zIndex: 1000, boxShadow: { xs: 0, md: 0 } }}>
      <Box sx={{ display: 'none', py: compact ? 0.5 : 0.75, transition: 'padding 160ms ease' }}>
        <Box sx={{ display: 'flex', alignItems: 'center', minWidth: 0 }}>
          {groupScroll.left && <IconButton aria-label="Scroll trip sections left" onClick={() => scrollRow(groupScrollerRef.current, -1)} sx={{ width: 44, height: 44, flexShrink: 0 }}><ChevronLeft /></IconButton>}
          <Box ref={groupScrollerRef} onScroll={updateScrollIndicators} aria-label="Trip sections" sx={{ display: 'flex', flex: 1, minWidth: 0, gap: 0.75, pb: 0.25, ...scrollFadeSx }}>
            {visibleGroups.map((group) => {
              const selected = group.value === activeGroup.value;
              return (
                <Button
                  ref={(element) => { groupRefs.current[group.value] = element; }}
                  key={group.value}
                  variant={selected ? 'contained' : 'text'}
                  color={selected ? 'primary' : 'inherit'}
                  onClick={(event) => handleMobileGroup(event, group)}
                  aria-label={group.label}
                  aria-haspopup={group.children.length > 1 ? 'menu' : undefined}
                  aria-expanded={mobileGroupValue === group.value ? 'true' : undefined}
                  aria-pressed={selected}
                  title={group.label}
                  sx={{ flex: '0 0 auto', minWidth: group.label.length > 6 ? 104 : 82, minHeight: 44, px: 1, py: 0.5, borderRadius: 1, bgcolor: selected ? 'primary.main' : 'action.hover', color: selected ? 'primary.contrastText' : 'text.primary', scrollSnapAlign: 'center', display: 'inline-flex', flexDirection: compact ? 'row' : 'column', gap: compact ? 0.75 : 0.25, fontSize: '0.72rem', lineHeight: 1.1, fontWeight: 800, transition: 'gap 160ms ease', '& .MuiSvgIcon-root': { fontSize: 20 }, '&:hover': { bgcolor: selected ? 'primary.dark' : 'action.selected' } }}
                >
                  {group.icon}
                  <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.25, maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {group.label}
                    {group.children.length > 1 && <ExpandMore sx={{ fontSize: '16px !important' }} />}
                  </Box>
                </Button>
              );
            })}
          </Box>
          {groupScroll.right && <IconButton aria-label="Scroll trip sections right" onClick={() => scrollRow(groupScrollerRef.current, 1)} sx={{ width: 44, height: 44, flexShrink: 0 }}><ChevronRight /></IconButton>}
        </Box>
      </Box>
      <Tabs value={activeGroup.value} onChange={(_, nextValue) => onChange(nextValue)} variant="fullWidth" sx={{ display: { xs: 'none', md: 'flex' }, minHeight: 56, '& .MuiTabs-indicator': { height: 3, borderRadius: 3 }, '& .MuiTab-root': { minHeight: 56, minWidth: 0, px: 1, fontSize: '0.82rem' }, '& .MuiTab-iconWrapper': { mr: 0.75 } }}>
        {visibleGroups.map((group) => <Tab key={group.value} value={group.value} icon={group.icon} iconPosition="start" label={group.label} />)}
      </Tabs>
      {childSections.length > 1 && (
        <Box sx={{ display: { xs: 'none', md: 'flex' }, alignItems: 'center', minWidth: 0, borderTop: 1, borderColor: 'divider' }}>
          {childScroll.left && <IconButton aria-label={`Scroll ${activeGroup.label} sections left`} onClick={() => scrollRow(childScrollerRef.current, -1)} sx={{ width: 44, height: 44, flexShrink: 0 }}><ChevronLeft /></IconButton>}
          <Box ref={childScrollerRef} onScroll={updateScrollIndicators} aria-label={`${activeGroup.label} sections`} sx={{ display: 'flex', flex: 1, minWidth: 0, gap: 0.75, py: compact ? 0.5 : 0.75, px: 0.25, ...scrollFadeSx }}>
            {childSections.map((section) => {
              const selected = section.value === active.value;
              return (
                <Button
                  ref={(element) => { childRefs.current[section.value] = element; }}
                  key={section.value}
                  size="small"
                  startIcon={section.icon}
                  variant={selected ? 'contained' : 'text'}
                  color={selected ? 'primary' : 'inherit'}
                  onClick={() => onChange(section.value)}
                  aria-pressed={selected}
                  sx={{ flex: '0 0 auto', minHeight: 44, px: 1.25, fontWeight: 700, whiteSpace: 'nowrap', scrollSnapAlign: 'center', '& .MuiSvgIcon-root': { fontSize: 18 } }}
                >
                  {section.label}
                </Button>
              );
            })}
          </Box>
          {childScroll.right && <IconButton aria-label={`Scroll ${activeGroup.label} sections right`} onClick={() => scrollRow(childScrollerRef.current, 1)} sx={{ width: 44, height: 44, flexShrink: 0 }}><ChevronRight /></IconButton>}
        </Box>
      )}
      <Menu
        anchorEl={mobileGroupAnchor}
        open={Boolean(mobileGroup && mobileGroupAnchor)}
        onClose={closeMobileGroup}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
        transformOrigin={{ vertical: 'top', horizontal: 'left' }}
        slotProps={{ paper: { sx: { mt: 0.5, minWidth: 220, maxWidth: 'calc(100vw - 24px)', borderRadius: 2 } } }}
      >
        {mobileGroupSections.map((section) => (
          <MenuItem
            key={section.value}
            selected={section.value === active.value}
            onClick={() => { onChange(section.value); closeMobileGroup(); }}
            sx={{ minHeight: 48 }}
          >
            <ListItemIcon sx={{ color: section.value === active.value ? 'primary.main' : 'inherit' }}>{section.icon}</ListItemIcon>
            <ListItemText primary={section.label} primaryTypographyProps={{ fontWeight: section.value === active.value ? 800 : 600 }} />
          </MenuItem>
        ))}
      </Menu>
      <Menu anchorEl={mobileMoreAnchor} open={Boolean(mobileMoreAnchor)} onClose={() => setMobileMoreAnchor(null)} anchorOrigin={{ vertical: 'top', horizontal: 'center' }} transformOrigin={{ vertical: 'bottom', horizontal: 'center' }} slotProps={{ paper: { sx: { mb: 1, minWidth: 260, maxWidth: 'calc(100vw - 24px)', borderRadius: 2 } } }}>
        {visibleGroups.filter((group) => ![0, 1, 5].includes(group.value)).map((group) => <Box key={group.value}><MenuItem disabled sx={{ minHeight: 32, opacity: 1, fontWeight: 800 }}>{group.icon}<ListItemText primary={group.label} sx={{ ml: 1 }} /></MenuItem>{visibleSections.filter((section) => (group.children as readonly number[]).includes(section.value)).map((section) => <MenuItem key={section.value} selected={section.value === active.value} onClick={() => { onChange(section.value); setMobileMoreAnchor(null); }} sx={{ minHeight: 48, pl: 4 }}><ListItemIcon sx={{ color: section.value === active.value ? 'primary.main' : 'inherit' }}>{section.icon}</ListItemIcon><ListItemText primary={section.label} primaryTypographyProps={{ fontWeight: section.value === active.value ? 800 : 600 }} /></MenuItem>)}</Box>)}
      </Menu>
      <Paper elevation={8} sx={{ display: { xs: 'block', md: 'none' }, position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 1200, pb: 'env(safe-area-inset-bottom, 0px)', borderTop: 1, borderColor: 'divider' }}>
        <BottomNavigation
          showLabels
          value={activeGroup.value === 0 ? 0 : activeGroup.value === 1 ? 1 : activeGroup.label === 'Plan' ? -2 : -1}
          onChange={(_, nextValue) => {
            if (nextValue === 0 || nextValue === 1) onChange(nextValue);
          }}
          sx={{ height: 62, bgcolor: 'background.paper', '& .MuiBottomNavigationAction-root': { minWidth: 0, minHeight: 62, px: 0.5, fontSize: '0.68rem' }, '& .MuiSvgIcon-root': { fontSize: 21 } }}
        >
          <BottomNavigationAction label="Dashboard" value={0} icon={<AutoAwesome />} />
          {visibleSectionValues.has(1) && <BottomNavigationAction label="Finances" value={1} icon={<Badge badgeContent={attention.finances || undefined} color="error"><AttachMoney /></Badge>} />}
          <BottomNavigationAction label="Plan" value={-2} icon={<EventNote />} onClick={(event) => { setMobileGroupValue(5); setMobileGroupAnchor(event.currentTarget); }} onMouseEnter={(event) => { setMobileGroupValue(5); setMobileGroupAnchor(event.currentTarget); }} />
          <BottomNavigationAction
            label="More"
            value={-1}
            icon={<ExpandMore />}
            onClick={(event) => { setMobileMoreAnchor(event.currentTarget); }}
            onMouseEnter={(event) => { setMobileMoreAnchor(event.currentTarget); }}
          />
        </BottomNavigation>
      </Paper>
    </Box>
  );
};

export default TripSectionNavigation;
