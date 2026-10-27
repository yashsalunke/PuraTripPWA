const APP_NAME = 'PuraTrip';
const PRODUCTION_ORIGIN = 'https://puratrip.web.app';
const SOCIAL_PREVIEW = `${PRODUCTION_ORIGIN}/social-preview.png`;
const DEFAULT_DESCRIPTION = 'PuraTrip helps groups plan trips, split expenses, share photos, and manage travel budgets in one place.';
const DEFAULT_KEYWORDS = 'trip planning app, travel budget app, group trip planner, shared expenses app, trip organizer';

const ROUTE_META: Record<string, { title: string; description: string; keywords?: string; indexable?: boolean }> = {
  '/': { title: 'Plan Trips & Share Expenses', description: 'Organize group trips, track shared expenses, and keep travel memories together with PuraTrip.', keywords: 'trip planning app, group travel planner, expense tracker, travel budget app', indexable: true },
  '/login': { title: 'Log In to PuraTrip', description: 'Sign in to your PuraTrip account and access your group travel dashboard.', keywords: 'login to puratrip, trip planning sign in' },
  '/create-trip': { title: 'Create a New Trip', description: 'Start a new shared trip, invite friends, and organize costs from one easy workspace.', keywords: 'create trip, plan group trip, travel planning app' },
  '/support': { title: 'Help Center & How-to Guide', description: 'Learn how to use PuraTrip for trips, planning, expenses, payments, and account settings.', keywords: 'puratrip help, how to use puratrip, trip app guide, customer support', indexable: true },
  '/privacy-policy': { title: 'Privacy Policy', description: 'Review how PuraTrip handles your personal data and trip information.', keywords: 'privacy policy, puratrip privacy', indexable: true },
  '/privacy-choices': { title: 'Privacy choices', description: 'Manage consent, access your data, request corrections and contact privacy support.' },
  '/terms-of-service': { title: 'Terms of Service', description: 'Read the terms for using PuraTrip and its trip planning features.', keywords: 'terms of service, puratrip terms', indexable: true },
  '/trip/:tripId': { title: 'Trip Details', description: 'View trip details, payments, shared media, and planning updates in one place.', keywords: 'trip details, travel itinerary, shared trip dashboard' },
  '/trip/:tripId/analytics': { title: 'Trip Analytics', description: 'Review private trip spending insights and member allocations in PuraTrip.', keywords: 'trip analytics, travel expense insights' },
  '/profile': { title: 'Your Profile', description: 'Manage your PuraTrip profile, payment details, notifications, and privacy controls.' },
  '/admin': { title: 'Admin Dashboard', description: 'Manage PuraTrip administration tools.' },
  '/invite/:tripId': { title: 'Join a Trip', description: 'Accept your invite and join a shared trip in PuraTrip.', keywords: 'join trip invite, trip invitation' },
};

export interface SeoMetadata {
  title: string;
  description: string;
  keywords: string;
  robots: string;
  canonicalUrl: string;
  imageUrl: string;
  structuredData?: Record<string, unknown>;
}

// Maps a URL path to its metadata definition; it changes no state and feeds the document-head manager.
const getRouteMatch = (pathname: string) => {
  if (pathname.startsWith('/trip/') && pathname.endsWith('/analytics')) return '/trip/:tripId/analytics';
  if (pathname.startsWith('/trip/')) return '/trip/:tripId';
  if (pathname.startsWith('/invite/')) return '/invite/:tripId';
  return pathname;
};

// Return declarative metadata for Helmet. Keeping this pure makes route changes
// testable and prevents manual head-tag cleanup from racing React rendering.
// Builds title/description/robots/canonical metadata for a route without mutating the DOM.
export const getSeoMetadata = (pathname: string): SeoMetadata => {
  const normalizedPath = pathname.split('?')[0] || '/';
  const routeMatch = getRouteMatch(normalizedPath);
  const matchedRouteMeta = ROUTE_META[routeMatch];
  const routeMeta = matchedRouteMeta ?? { title: 'Page not found', description: 'This PuraTrip page could not be found. Return home to continue planning your trip.', keywords: DEFAULT_KEYWORDS };
  const description = routeMeta.description || DEFAULT_DESCRIPTION;
  const title = `${routeMeta.title} | ${APP_NAME}`;
  const imageUrl = `${PRODUCTION_ORIGIN}/ic_launcher.webp`;
  const metadata: SeoMetadata = {
    title,
    description,
    keywords: routeMeta.keywords || DEFAULT_KEYWORDS,
    robots: matchedRouteMeta?.indexable ? 'index,follow,max-image-preview:large,max-snippet:-1' : 'noindex,nofollow',
    canonicalUrl: `${PRODUCTION_ORIGIN}${normalizedPath === '/' ? '' : normalizedPath}`,
    imageUrl: SOCIAL_PREVIEW,
  };
  if (matchedRouteMeta?.indexable && routeMatch === '/') {
    metadata.structuredData = {
      '@context': 'https://schema.org',
      '@graph': [
        { '@type': 'Organization', name: APP_NAME, url: PRODUCTION_ORIGIN, logo: imageUrl },
        { '@type': 'WebSite', name: APP_NAME, url: PRODUCTION_ORIGIN, description },
        { '@type': 'SoftwareApplication', name: APP_NAME, url: PRODUCTION_ORIGIN, description, applicationCategory: 'TravelApplication', operatingSystem: 'Web', image: imageUrl },
      ],
    };
  }
  return metadata;
};
