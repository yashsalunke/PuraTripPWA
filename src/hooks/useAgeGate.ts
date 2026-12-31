import { useEffect, useState } from 'react';
import { AGE_BLOCK_KEY, isAdultBirthDate } from '../config/privacy';

// Keep the restriction for this page even if the browser disables storage.
let blockedHere = false;
function isBlocked() {
  try { return blockedHere || localStorage.getItem(AGE_BLOCK_KEY) === 'true'; }
  catch { return blockedHere; }
}

export function useAgeGate(initialDate = '') {
  const [blocked, setBlocked] = useState(isBlocked);
  const [birthDate, setBirthDate] = useState(blocked ? '' : initialDate);

  useEffect(() => {
    function onStorage(event: StorageEvent) {
      if (event.key === AGE_BLOCK_KEY && event.newValue === 'true') {
        setBlocked(true);
        setBirthDate('');
      }
    }
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // Validate on an explicit action only, never while the user is typing a year.
  function checkAge() {
    if (!birthDate || blocked) return false;
    if (!isBlocked() && isAdultBirthDate(birthDate)) return true;
    blockedHere = true;
    try { localStorage.setItem(AGE_BLOCK_KEY, 'true'); } catch { /* in-memory fallback */ }
    setBlocked(true);
    setBirthDate('');
    return false;
  }

  return { birthDate, setBirthDate, blocked, checkAge };
}
