// Preview changes the read perspective only; callers must block mutations and
// privileged actions while an admin views another user.
export const getAdminPreviewEmail = () => typeof window === 'undefined' ? '' : new URLSearchParams(window.location.search).get('viewAs')?.trim().toLowerCase() || '';
export const isAdminPreviewMode = () => Boolean(getAdminPreviewEmail());
