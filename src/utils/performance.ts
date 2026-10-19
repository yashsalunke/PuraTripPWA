export const measureInitialLoad = () => {
  if (typeof window === 'undefined' || !window.performance) return;
  const report = () => {
    const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    if (!navigation) return;
    const payload = {
      domContentLoaded: Math.round(navigation.domContentLoadedEventEnd),
      load: Math.round(navigation.loadEventEnd || performance.now()),
      transferSize: navigation.transferSize || 0,
      resourceCount: performance.getEntriesByType('resource').length,
    };
    window.dispatchEvent(new CustomEvent('puratrip:performance', { detail: payload }));
    if (import.meta.env.DEV) console.info('[PuraTrip performance]', payload);
  };
  if (document.readyState === 'complete') window.setTimeout(report, 0);
  else window.addEventListener('load', report, { once: true });
};
