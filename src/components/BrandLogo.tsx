import { useEffect, useState } from 'react';
import { BRAND_LOGO_URL } from '../utils/constants';

interface BrandLogoProps {
  variant?: 'dark-surface' | 'light-surface' | 'hero';
  customLogoUrl?: string;
  className?: string;
}

export function BrandLogo({
  variant = 'light-surface',
  customLogoUrl = '',
  className = '',
}: BrandLogoProps) {
  const [failed, setFailed] = useState(false);
  const resolvedSrc = customLogoUrl.trim() || BRAND_LOGO_URL;
  const isCustom = Boolean(customLogoUrl.trim());

  useEffect(() => {
    setFailed(false);
  }, [resolvedSrc]);

  if (failed) {
    return (
      <div
        className={`flex items-center justify-center rounded-xl bg-navy text-white font-slab font-black text-xs tracking-wider px-2.5 py-1.5 ${className}`}
      >
        STS
      </div>
    );
  }

  if (variant === 'hero') {
    return (
      <div
        className={`relative rounded-full bg-white p-0 shadow-2xl ring-4 ring-white/20 border-2 border-chrome flex items-center justify-center overflow-hidden ${className}`}
      >
        <img
          src={resolvedSrc}
          alt="Skip The Shop L.L.C. Mobile Oil Changes Licensed & Insured (385) 333-8263 Logo"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className={`w-full h-full object-contain select-none ${
            isCustom ? 'p-2' : 'scale-[1.18]'
          }`}
        />
      </div>
    );
  }

  if (variant === 'dark-surface') {
    return (
      <div
        className={`rounded-full bg-white p-0 shadow-md ring-2 ring-white/25 flex items-center justify-center overflow-hidden ${className}`}
      >
        <img
          src={resolvedSrc}
          alt="Skip The Shop L.L.C. Mobile Oil Changes Logo"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className={`w-full h-full object-contain select-none ${
            isCustom ? 'p-1' : 'scale-[1.22]'
          }`}
        />
      </div>
    );
  }

  return (
    <div className={`flex items-center justify-center overflow-hidden ${className}`}>
      <img
        src={resolvedSrc}
        alt="Skip The Shop L.L.C. Mobile Oil Changes Logo"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`w-full h-full object-contain mix-blend-multiply select-none ${
          isCustom ? '' : 'scale-[1.22]'
        }`}
      />
    </div>
  );
}
