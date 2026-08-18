import { registerSW } from 'virtual:pwa-register';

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
    updateServiceWorker(true);
  },
});
