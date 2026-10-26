// Refresh stale assets without deleting IndexedDB or Auth persistence.
import { registerSW } from 'virtual:pwa-register';

type UpdateListener = () => void;
const updateListeners = new Set<UpdateListener>();
let updateInFlight = false;

export const notifyPwaUpdateAvailable = () => {
  updateListeners.forEach((listener) => listener());
};

export const subscribeToPwaUpdate = (listener: UpdateListener) => {
  updateListeners.add(listener);
  return () => updateListeners.delete(listener);
};

const updateServiceWorker = registerSW({
  immediate: true,
  onRegisteredSW(_swUrl, registration) {
    if (!registration) return;

    const safeUpdate = async () => {
      if (updateInFlight || document.visibilityState === 'hidden') return;
      updateInFlight = true;
      try {
        await registration.update();
      } catch (error) {
        // Browser SW implementations can reject update() during install/activation races.
        // This is recoverable; the next scheduled check can retry safely.
        if (import.meta.env.DEV) console.error('Service worker update check skipped', error);
      } finally {
        updateInFlight = false;
      }
    };

    void safeUpdate();
    setInterval(() => {
      void safeUpdate();
    }, 5 * 60 * 1000);
  },
  onNeedRefresh() {
    notifyPwaUpdateAvailable();
  },
});

export const applyPwaUpdate = () => updateServiceWorker(true);
