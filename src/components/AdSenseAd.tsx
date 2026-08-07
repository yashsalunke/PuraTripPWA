import React, { useEffect, useRef } from 'react';
import { ADSENSE_CLIENT } from '../config/ads';

interface AdSenseAdProps {
  adSlot: string;
  adClient?: string;
}

const AdSenseAd: React.FC<AdSenseAdProps> = ({ adSlot, adClient = ADSENSE_CLIENT }) => {
  const adRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!adSlot || !adClient) return;

    // Small delay to ensure DOM is ready
    const timer = setTimeout(() => {
      try {
        if (adRef.current && adRef.current.offsetWidth > 0) {
          (window as any).adsbygoogle = (window as any).adsbygoogle || [];
          (window as any).adsbygoogle.push({});
        }
      } catch (err) {
        // AdSense error
      }
    }, 100);

    return () => clearTimeout(timer);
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
