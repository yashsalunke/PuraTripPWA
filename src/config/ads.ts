
export const ADSENSE_CLIENT = import.meta.env.VITE_ADSENSE_CLIENT || 'ca-pub-2841460454128299';

const fallbackBannerSlot = import.meta.env.VITE_ADSENSE_BANNER_SLOT || '';

export const AD_SLOTS = {
  homeBottom: import.meta.env.VITE_ADSENSE_HOME_BOTTOM_SLOT || fallbackBannerSlot,
  tripBottom: import.meta.env.VITE_ADSENSE_TRIP_BOTTOM_SLOT || fallbackBannerSlot,
  supportBottom: import.meta.env.VITE_ADSENSE_SUPPORT_BOTTOM_SLOT || fallbackBannerSlot,
  legalBottom: import.meta.env.VITE_ADSENSE_LEGAL_BOTTOM_SLOT || fallbackBannerSlot,
};
