export const getAdminPreviewEmail = () => typeof window === 'undefined' ? '' : new URLSearchParams(window.location.search).get('viewAs')?.trim().toLowerCase() || '';
export const isAdminPreviewMode = () => Boolean(getAdminPreviewEmail());
