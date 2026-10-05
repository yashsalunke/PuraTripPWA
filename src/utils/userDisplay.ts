// Chooses a display name with email fallback; this changes only rendered labels, not identity data.
export function formatUserNameEmail(email: string | null | undefined, getUserName?: (email: string) => string): string {
  if (!email) return 'Someone';

  const name = getUserName ? getUserName(email) : email;
  if (!name || name === email) return email;

  return `${name} (${email})`;
}

// Formats Firebase Auth identity for UI labels while preserving the original Auth object.
export function formatAuthUserNameEmail(user: { email?: string | null; displayName?: string | null } | null | undefined): string {
  const email = user?.email || '';
  const name = user?.displayName || email;

  if (!email) return name || 'Someone';
  if (!name || name === email) return email;

  return `${name} (${email})`;
}
