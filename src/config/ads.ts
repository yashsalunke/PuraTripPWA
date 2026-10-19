
// Selects the AdSense publisher identity; this affects which public ad requests are attributed.
export const ADSENSE_CLIENT = import.meta.env.VITE_ADSENSE_CLIENT || 'ca-pub-2841460454128299';

const fallbackBannerSlot = import.meta.env.VITE_ADSENSE_BANNER_SLOT || '';

// Centralizes optional slot ids so page components share one configuration source.
export const AD_SLOTS = {
  homeBottom: import.meta.env.VITE_ADSENSE_HOME_BOTTOM_SLOT || fallbackBannerSlot,
  tripBottom: import.meta.env.VITE_ADSENSE_TRIP_BOTTOM_SLOT || fallbackBannerSlot,
  authenticatedHome: import.meta.env.VITE_ADSENSE_AUTH_HOME_SLOT || fallbackBannerSlot,
  authenticatedAnalytics: import.meta.env.VITE_ADSENSE_AUTH_ANALYTICS_SLOT || fallbackBannerSlot,
  supportBottom: import.meta.env.VITE_ADSENSE_SUPPORT_BOTTOM_SLOT || fallbackBannerSlot,
  legalBottom: import.meta.env.VITE_ADSENSE_LEGAL_BOTTOM_SLOT || fallbackBannerSlot,
};
