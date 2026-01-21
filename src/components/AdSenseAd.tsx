import React, { useEffect, useRef } from 'react';

interface AdSenseAdProps {
  adSlot: string;
}

const AdSenseAd: React.FC<AdSenseAdProps> = ({ adSlot }) => {
  const adRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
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
  }, []);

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
        data-ad-client="ca-pub-2841460454128299"
        data-ad-slot={adSlot}
        data-ad-format="auto"
      />
    </div>
  );
};

export default AdSenseAd;