const APP_NAME = 'PuraTrip';
const DEFAULT_DESCRIPTION = 'PuraTrip helps groups plan trips, split expenses, share photos, and manage travel budgets in one place.';
const DEFAULT_KEYWORDS = 'trip planning app, travel budget app, group trip planner, shared expenses app, trip organizer';

const ROUTE_META: Record<string, { title: string; description: string; keywords?: string }> = {
  '/': {
    title: 'Plan Trips & Share Expenses',
    description: 'Organize group trips, track shared expenses, and keep travel memories together with PuraTrip.',
    keywords: 'trip planning app, group travel planner, expense tracker, travel budget app',
  },
  '/login': {
    title: 'Log In to PuraTrip',
    description: 'Sign in to your PuraTrip account and access your group travel dashboard.',
    keywords: 'login to puratrip, trip planning sign in',
  },
  '/create-trip': {
    title: 'Create a New Trip',
    description: 'Start a new shared trip, invite friends, and organize costs from one easy workspace.',
    keywords: 'create trip, plan group trip, travel planning app',
  },
  '/support': {
    title: 'Support & Help',
    description: 'Get help with PuraTrip, trip planning, payments, and shared travel organization.',
    keywords: 'puratrip support, trip app help, customer support',
  },
  '/privacy-policy': {
    title: 'Privacy Policy',
    description: 'Review how PuraTrip handles your personal data and trip information.',
    keywords: 'privacy policy, puratrip privacy',
  },
  '/terms-of-service': {
    title: 'Terms of Service',
    description: 'Read the terms for using PuraTrip and its trip planning features.',
    keywords: 'terms of service, puratrip terms',
  },
  '/trip/:tripId': {
    title: 'Trip Details',
    description: 'View trip details, payments, shared media, and planning updates in one place.',
    keywords: 'trip details, travel itinerary, shared trip dashboard',
  },
  '/invite/:tripId': {
    title: 'Join a Trip',
    description: 'Accept your invite and join a shared trip in PuraTrip.',
    keywords: 'join trip invite, trip invitation',
  },
};

const setMetaTag = (name: string, content: string, attr = 'name') => {
  const element = document.head.querySelector(`meta[${attr}="${name}"]`) as HTMLMetaElement | null;
  if (element) {
    element.setAttribute('content', content);
    return;
  }

  const meta = document.createElement('meta');
  meta.setAttribute(attr, name);
  meta.setAttribute('content', content);
  document.head.appendChild(meta);
};

const setLinkTag = (rel: string, href: string) => {
  const element = document.head.querySelector(`link[rel="${rel}"]`) as HTMLLinkElement | null;
  if (element) {
    element.setAttribute('href', href);
    return;
  }

  const link = document.createElement('link');
  link.setAttribute('rel', rel);
  link.setAttribute('href', href);
  document.head.appendChild(link);
};

const removeTag = (id: string) => {
  const existing = document.getElementById(id);
  if (existing) {
    existing.remove();
  }
};

export const updateSeo = (pathname: string) => {
  const normalizedPath = pathname.split('?')[0] || '/';
  const routeMatch = normalizedPath.startsWith('/trip/')
    ? '/trip/:tripId'
    : normalizedPath.startsWith('/invite/')
      ? '/invite/:tripId'
      : normalizedPath;

  const routeMeta = ROUTE_META[routeMatch] ?? ROUTE_META['/'];
  const title = `${routeMeta.title} | ${APP_NAME}`;
  const description = routeMeta.description || DEFAULT_DESCRIPTION;
  const keywords = routeMeta.keywords || DEFAULT_KEYWORDS;
  const origin = typeof window !== 'undefined' && window.location.origin
    ? window.location.origin
    : 'https://puratrip.app';
  const canonicalUrl = `${origin}${normalizedPath === '/' ? '' : normalizedPath}`;
  const imageUrl = `${origin}/ic_launcher.webp`;

  document.title = title;
  setMetaTag('description', description);
  setMetaTag('keywords', keywords);
  setMetaTag('robots', 'index,follow,max-image-preview:large,max-snippet:-1');
  setMetaTag('author', APP_NAME);
  setMetaTag('theme-color', '#2457D6');
  setMetaTag('application-name', APP_NAME);
  setMetaTag('apple-mobile-web-app-title', APP_NAME);
  setMetaTag('apple-mobile-web-app-capable', 'yes');
  setMetaTag('mobile-web-app-capable', 'yes');
  setMetaTag('og:title', title, 'property');
  setMetaTag('og:description', description, 'property');
  setMetaTag('og:type', 'website', 'property');
  setMetaTag('og:site_name', APP_NAME, 'property');
  setMetaTag('og:image', imageUrl, 'property');
  setMetaTag('og:url', canonicalUrl, 'property');
  setMetaTag('twitter:card', 'summary_large_image');
  setMetaTag('twitter:title', title);
  setMetaTag('twitter:description', description);
  setMetaTag('twitter:image', imageUrl);
  setLinkTag('canonical', canonicalUrl);
  setLinkTag('alternate', canonicalUrl);

  removeTag('app-structured-data');
  const structuredData = document.createElement('script');
  structuredData.id = 'app-structured-data';
  structuredData.type = 'application/ld+json';
  structuredData.textContent = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: APP_NAME,
    url: canonicalUrl,
    description,
    applicationCategory: 'TravelApplication',
    operatingSystem: 'Web',
    offers: {
      '@type': 'Offer',
      category: 'Travel Planning',
    },
    image: imageUrl,
  });
  document.head.appendChild(structuredData);
};
