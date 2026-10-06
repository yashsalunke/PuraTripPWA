/* eslint-disable @typescript-eslint/no-explicit-any */
import React, { useEffect, useRef } from 'react';
import { ADSENSE_CLIENT } from '../config/ads';

let adsenseScriptPromise: Promise<void> | null = null;

const loadAdSenseScript = (adClient: string) => {
  if (typeof window === 'undefined') return Promise.resolve();
  if ((window as any).adsbygoogleScriptLoaded) return Promise.resolve();
  if (adsenseScriptPromise) return adsenseScriptPromise;

  adsenseScriptPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-puratrip-adsense]');
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('AdSense failed to load')), { once: true });
      return;
    }

    const script = document.createElement('script');
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.dataset.puratripAdsense = 'true';
    script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(adClient)}`;
    script.onload = () => {
      (window as any).adsbygoogleScriptLoaded = true;
      resolve();
    };
    script.onerror = () => reject(new Error('AdSense failed to load'));
    document.head.appendChild(script);
  });

  return adsenseScriptPromise;
};

interface AdSenseAdProps {
  adSlot: string;
  adClient?: string;
}

const AdSenseAd: React.FC<AdSenseAdProps> = ({ adSlot, adClient = ADSENSE_CLIENT }) => {
  const adRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!adSlot || !adClient) return;

    let cancelled = false;
    let observer: IntersectionObserver | null = null;
    const loadAd = () => {
      if (cancelled || !adRef.current || adRef.current.offsetWidth <= 0) return;
      loadAdSenseScript(adClient).then(() => {
        if (!cancelled && adRef.current) {
          (window as any).adsbygoogle = (window as any).adsbygoogle || [];
          (window as any).adsbygoogle.push({});
        }
      }).catch(() => undefined);
    };

    if ('IntersectionObserver' in window && adRef.current) {
      observer = new IntersectionObserver((entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          observer?.disconnect();
          loadAd();
        }
      }, { rootMargin: '300px' });
      observer.observe(adRef.current);
    } else {
      const timer = window.setTimeout(loadAd, 1500);
      return () => {
        cancelled = true;
        window.clearTimeout(timer);
      };
    }

    return () => {
      cancelled = true;
      observer?.disconnect();
    };
  }, [adClient, adSlot]);

  if (!adSlot || !adClient) {
    return null;
  }

  return (
    <div ref={adRef} style={{ width: '100%', minHeight: '90px', display: 'flex', justifyContent: 'center' }}>
      <ins
        className="adsbygoogle"
        style={{
          display: 'inline-block',
          width: '728px',
          height: '90px',
          maxWidth: '100%'
        }}
        data-ad-client={adClient}
        data-ad-slot={adSlot}
        data-ad-format="horizontal"
        data-full-width-responsive="false"
      />
    </div>
  );
};

export default AdSenseAd;
/* eslint-disable @typescript-eslint/no-explicit-any */
