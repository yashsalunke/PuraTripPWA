// Pure policy functions shared by trusted endpoints and regression tests.
const NOTICE_VERSION = '2026-10-26';
const YEAR_MS = 366 * 24 * 60 * 60 * 1000;
function isAdultDate(value, today) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ''))) return false;
  const date = new Date(`${value}T00:00:00Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) return false;
  const cutoff = `${Number(today.slice(0, 4)) - 18}${today.slice(4)}`;
  return value <= cutoff && value >= `${Number(today.slice(0, 4)) - 120}-01-01`;
}
function hasAppAccess(profile) {
  return profile?.adultConfirmed === true && profile?.privacyConsent === true
    && profile?.privacyNoticeVersion === NOTICE_VERSION && !profile?.erasureRequested;
}
function preferences(value) {
  return { analytics: value?.analytics === true, notifications: value?.notifications !== false,
    marketing: value?.marketing !== false, advertising: value?.advertising === true };
}
function memberProfile(value) {
  return { email: String(value.email || ''), name: String(value.name || value.displayName || value.email || ''), photoURL: String(value.photoURL || '') };
}
function settlementProfile(value) {
  // The current settlement UI only displays the last four account digits.
  return { ...memberProfile(value), upiId: String(value.upiId || ''), bankName: String(value.bankName || ''),
    ifscCode: String(value.ifscCode || ''), accountNumber: String(value.accountNumber || '').slice(-4) };
}
function replaceIdentity(value, identities, replacement) {
  if (typeof value === 'string') {
    let result = value;
    for (const identity of identities.filter(Boolean)) result = result.split(identity).join(replacement);
    return result;
  }
  if (Array.isArray(value)) return value.map((item) => replaceIdentity(item, identities, replacement));
  if (value && Object.getPrototypeOf(value) === Object.prototype) {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [replaceIdentity(key, identities, replacement), replaceIdentity(item, identities, replacement)]));
  }
  return value;
}
module.exports = { NOTICE_VERSION, YEAR_MS, isAdultDate, hasAppAccess, preferences, memberProfile, settlementProfile, replaceIdentity };
