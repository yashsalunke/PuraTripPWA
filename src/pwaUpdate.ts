import { registerSW } from 'virtual:pwa-register';

type UpdateListener = () => void;
const updateListeners = new Set<UpdateListener>();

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

    registration.update();
    setInterval(() => {
      registration.update();
    }, 5 * 60 * 1000);
  },
  onNeedRefresh() {
    notifyPwaUpdateAvailable();
  },
});

export const applyPwaUpdate = () => updateServiceWorker(true);
