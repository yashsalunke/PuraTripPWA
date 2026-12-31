export const PRIVACY_NOTICE_VERSION = '2026-10-26';
export const PRIVACY_OPERATOR = 'YS Digi Solutions';
export const PRIVACY_EMAIL = 'puratripapp@gmail.com';
export const AGE_BLOCK_KEY = 'puratrip-age-blocked';
export const DEFAULT_PRIVACY_PREFERENCES = { analytics: false, notifications: true, marketing: true, advertising: false };
export type PrivacyPreferences = typeof DEFAULT_PRIVACY_PREFERENCES;
export const hasPrivacyAccess = (profile: Record<string, unknown> | null) => profile?.adultConfirmed === true
  && profile?.privacyConsent === true && profile?.privacyNoticeVersion === PRIVACY_NOTICE_VERSION && !profile?.erasureRequested;

export const isAdultBirthDate = (value: string, today = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
}).format(new Date())) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
    && value <= `${Number(today.slice(0, 4)) - 18}${today.slice(4)}` && value >= `${Number(today.slice(0, 4)) - 120}-01-01`;
};
