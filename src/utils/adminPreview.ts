// Preview changes the read perspective only; callers must block mutations and
// privileged actions while an admin views another user.
// Reads the selected preview identity from the URL; downstream data reads use this email instead of the admin email.
export const getAdminPreviewEmail = () => typeof window === 'undefined' ? '' : new URLSearchParams(window.location.search).get('viewAs')?.trim().toLowerCase() || '';
// Converts the preview identity into a boolean used by read-only guards and UI indicators.
export const isAdminPreviewMode = () => Boolean(getAdminPreviewEmail());
