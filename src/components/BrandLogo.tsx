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
        className={`flex items-center justify-center rounded-xl badge-navy-chrome text-white font-slab font-black text-xs tracking-wider px-2.5 py-1.5 ${className}`}
      >
        STS
      </div>
    );
  }

  if (variant === 'hero') {
    return (
      <div
        className={`relative flex items-center justify-center ${
          isCustom
            ? 'rounded-2xl bg-white/95 p-2 shadow-2xl border-2 border-chrome-light overflow-hidden'
            : 'overflow-visible'
        } ${className}`}
      >
        <img
          src={resolvedSrc}
          alt="Skip The Shop L.L.C. Mobile Oil Changes Licensed & Insured 3D Chrome Emblem"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className={`w-full h-full object-contain select-none ${
            isCustom ? '' : 'emblem-3d-hero scale-[1.06]'
          }`}
        />
      </div>
    );
  }

  if (variant === 'dark-surface') {
    return (
      <div
        className={`flex items-center justify-center ${
          isCustom
            ? 'rounded-full bg-white p-1 shadow-md ring-2 ring-chrome-light/60 overflow-hidden'
            : 'overflow-visible'
        } ${className}`}
      >
        <img
          src={resolvedSrc}
          alt="Skip The Shop L.L.C. Mobile Oil Changes 3D Emblem"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className={`w-full h-full object-contain select-none ${
            isCustom ? '' : 'emblem-3d-mounted scale-[1.08]'
          }`}
        />
      </div>
    );
  }

  return (
    <div className={`flex items-center justify-center overflow-visible ${className}`}>
      <img
        src={resolvedSrc}
        alt="Skip The Shop L.L.C. Mobile Oil Changes 3D Emblem"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`w-full h-full object-contain select-none ${
          isCustom ? '' : 'emblem-3d-mounted scale-[1.06]'
        }`}
      />
    </div>
  );
}
