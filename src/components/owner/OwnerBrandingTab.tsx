import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import {
  CheckCircle2,
  Image as ImageIcon,
  RefreshCw,
  Sparkles,
  Trash2,
  Upload,
  UserRound,
} from 'lucide-react';
import type { SiteBranding } from '../../types/booking';
import {
  BRANDING_LIMITS,
  DEFAULT_HERO_HEADLINE,
  DEFAULT_HERO_SUBHEADLINE,
  DEFAULT_MECHANIC_BIO,
  DEFAULT_MECHANIC_NAME,
  DEFAULT_MECHANIC_PHOTO_URL,
} from '../../utils/constants';
import { compressImageFileToDataUrl, splitBioParagraphs } from '../../utils/ownerLogic';
import { BrandLogo } from '../BrandLogo';

interface OwnerBrandingTabProps {
  currentBranding: SiteBranding;
  onPublishBranding: (next: SiteBranding) => Promise<void>;
  onShowToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export function OwnerBrandingTab({
  currentBranding,
  onPublishBranding,
  onShowToast,
}: OwnerBrandingTabProps) {
  const [bannerDataUrl, setBannerDataUrl] = useState(currentBranding.bannerDataUrl);
  const [logoDataUrl, setLogoDataUrl] = useState(currentBranding.logoDataUrl);
  const [heroHeadline, setHeroHeadline] = useState(currentBranding.heroHeadline);
  const [heroSubheadline, setHeroSubheadline] = useState(currentBranding.heroSubheadline);
  const [mechanicPhotoDataUrl, setMechanicPhotoDataUrl] = useState(
    currentBranding.mechanicPhotoDataUrl || ''
  );
  const [mechanicName, setMechanicName] = useState(
    currentBranding.mechanicName?.trim() || DEFAULT_MECHANIC_NAME
  );
  const [mechanicBio, setMechanicBio] = useState(
    currentBranding.mechanicBio?.trim() || DEFAULT_MECHANIC_BIO
  );

  const [bannerMeta, setBannerMeta] = useState<string>('');
  const [logoMeta, setLogoMeta] = useState<string>('');
  const [mechanicPhotoMeta, setMechanicPhotoMeta] = useState<string>('');
  const [publishing, setPublishing] = useState(false);
  const [bannerDragOver, setBannerDragOver] = useState(false);
  const [mechanicDragOver, setMechanicDragOver] = useState(false);

  const bannerInputRef = useRef<HTMLInputElement | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const mechanicPhotoInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setBannerDataUrl(currentBranding.bannerDataUrl);
    setLogoDataUrl(currentBranding.logoDataUrl);
    setHeroHeadline(currentBranding.heroHeadline);
    setHeroSubheadline(currentBranding.heroSubheadline);
    setMechanicPhotoDataUrl(currentBranding.mechanicPhotoDataUrl || '');
    setMechanicName(currentBranding.mechanicName?.trim() || DEFAULT_MECHANIC_NAME);
    setMechanicBio(currentBranding.mechanicBio?.trim() || DEFAULT_MECHANIC_BIO);
  }, [currentBranding]);

  const processBannerFile = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      onShowToast('Please select a JPG, PNG, or WebP image for the hero banner.', 'error');
      return;
    }
    try {
      const compressed = await compressImageFileToDataUrl(file, {
        maxWidth: 1600,
        maxHeight: 760,
        maxDataUrlLength: 320000,
        preserveTransparency: false,
      });
      setBannerDataUrl(compressed.dataUrl);
      setBannerMeta(`${compressed.width}×${compressed.height}px · ~${compressed.approxKb} KB`);
      onShowToast('Hero banner compressed & ready — click Publish Live to update the customer site.');
    } catch (err) {
      onShowToast(
        err instanceof Error ? err.message : 'Could not process banner image.',
        'error'
      );
    }
  };

  const processLogoFile = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      onShowToast('Please select a PNG, JPG, or WebP image for your custom logo.', 'error');
      return;
    }
    try {
      const compressed = await compressImageFileToDataUrl(file, {
        maxWidth: 600,
        maxHeight: 600,
        maxDataUrlLength: 160000,
        preserveTransparency: true,
      });
      setLogoDataUrl(compressed.dataUrl);
      setLogoMeta(`${compressed.width}×${compressed.height}px · ~${compressed.approxKb} KB`);
      onShowToast('Custom logo optimized — click Publish Live to update the customer site.');
    } catch (err) {
      onShowToast(
        err instanceof Error ? err.message : 'Could not process logo image.',
        'error'
      );
    }
  };

  const processMechanicPhotoFile = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      onShowToast('Please select a JPG, PNG, or WebP photo for your mechanic portrait.', 'error');
      return;
    }
    try {
      const compressed = await compressImageFileToDataUrl(file, {
        maxWidth: 900,
        maxHeight: 1125,
        maxDataUrlLength: 200000,
        preserveTransparency: false,
      });
      setMechanicPhotoDataUrl(compressed.dataUrl);
      setMechanicPhotoMeta(
        `${compressed.width}×${compressed.height}px · ~${compressed.approxKb} KB`
      );
      onShowToast('Mechanic portrait optimized — click Publish Live to update Meet Your Mechanic.');
    } catch (err) {
      onShowToast(
        err instanceof Error ? err.message : 'Could not process mechanic portrait photo.',
        'error'
      );
    }
  };

  const handleBannerChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) void processBannerFile(file);
    e.target.value = '';
  };

  const handleLogoChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) void processLogoFile(file);
    e.target.value = '';
  };

  const handleMechanicPhotoChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) void processMechanicPhotoFile(file);
    e.target.value = '';
  };

  const handleBannerDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setBannerDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void processBannerFile(file);
  };

  const handleMechanicPhotoDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setMechanicDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void processMechanicPhotoFile(file);
  };

  const buildPayload = (overrides?: Partial<SiteBranding>): SiteBranding => {
    const trimmedName = mechanicName.trim().slice(0, BRANDING_LIMITS.mechanicNameMax);
    const trimmedBio = mechanicBio.trim().slice(0, BRANDING_LIMITS.mechanicBioMax);
    return {
      logoDataUrl,
      bannerDataUrl,
      heroHeadline: heroHeadline.trim().slice(0, BRANDING_LIMITS.headlineMax),
      heroSubheadline: heroSubheadline.trim().slice(0, BRANDING_LIMITS.subheadlineMax),
      mechanicPhotoDataUrl,
      mechanicName: trimmedName === DEFAULT_MECHANIC_NAME ? '' : trimmedName,
      mechanicBio: trimmedBio === DEFAULT_MECHANIC_BIO ? '' : trimmedBio,
      updatedAt: Date.now(),
      ...overrides,
    };
  };

  const handlePublish = async () => {
    setPublishing(true);
    try {
      await onPublishBranding(buildPayload());
    } finally {
      setPublishing(false);
    }
  };

  const handleResetHeroDefaults = async () => {
    setPublishing(true);
    try {
      setBannerDataUrl('');
      setLogoDataUrl('');
      setHeroHeadline('');
      setHeroSubheadline('');
      setBannerMeta('');
      setLogoMeta('');
      await onPublishBranding(
        buildPayload({
          logoDataUrl: '',
          bannerDataUrl: '',
          heroHeadline: '',
          heroSubheadline: '',
        })
      );
    } finally {
      setPublishing(false);
    }
  };

  const handleResetMechanicDefaults = async () => {
    setPublishing(true);
    try {
      setMechanicPhotoDataUrl('');
      setMechanicName(DEFAULT_MECHANIC_NAME);
      setMechanicBio(DEFAULT_MECHANIC_BIO);
      setMechanicPhotoMeta('');
      await onPublishBranding(
        buildPayload({
          mechanicPhotoDataUrl: '',
          mechanicName: '',
          mechanicBio: '',
        })
      );
    } finally {
      setPublishing(false);
    }
  };

  const previewHeadline = heroHeadline.trim() || DEFAULT_HERO_HEADLINE;
  const previewSubheadline = heroSubheadline.trim() || DEFAULT_HERO_SUBHEADLINE;
  const previewMechanicPhoto = mechanicPhotoDataUrl || DEFAULT_MECHANIC_PHOTO_URL;
  const previewMechanicName = mechanicName.trim() || DEFAULT_MECHANIC_NAME;
  const previewBioParagraphs = splitBioParagraphs(mechanicBio.trim() || DEFAULT_MECHANIC_BIO);

  return (
    <section aria-label="Site Photos and Bio Sync" className="tab-panel-active space-y-6">
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Left Controls Column */}
        <div className="lg:col-span-7 space-y-5">
          {/* 1. Meet Your Mechanic — Photo & Bio Editor */}
          <div className="bg-white rounded-2xl p-5 chrome-border space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-slab text-lg font-extrabold text-navy flex items-center gap-2">
                  <UserRound className="w-5 h-5 text-crimson" aria-hidden="true" />
                  <span>Meet Your Mechanic — Photo &amp; Bio</span>
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Replace the default stock mechanic photo with your own portrait and edit your bio
                  anytime—changes sync live to the Customer Website tab.
                </p>
              </div>
              {mechanicPhotoDataUrl && (
                <button
                  type="button"
                  onClick={() => {
                    setMechanicPhotoDataUrl('');
                    setMechanicPhotoMeta('');
                  }}
                  className="inline-flex items-center gap-1 text-xs font-bold text-crimson hover:bg-red-50 px-2.5 py-1.5 rounded-lg transition-colors shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Use Stock Photo</span>
                </button>
              )}
            </div>

            {/* Portrait Photo Uploader */}
            <div className="flex flex-col sm:flex-row items-center gap-4">
              <div className="w-28 aspect-[3/4] rounded-xl overflow-hidden border border-slate-200 bg-navy-dark shrink-0 shadow-sm">
                <img
                  src={previewMechanicPhoto}
                  alt="Mechanic portrait preview"
                  className="w-full h-full object-cover object-top"
                />
              </div>

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setMechanicDragOver(true);
                }}
                onDragLeave={() => setMechanicDragOver(false)}
                onDrop={handleMechanicPhotoDrop}
                onClick={() => mechanicPhotoInputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    mechanicPhotoInputRef.current?.click();
                  }
                }}
                className={`flex-1 w-full rounded-xl border-2 border-dashed p-4 text-center cursor-pointer transition-colors ${
                  mechanicDragOver
                    ? 'border-crimson bg-crimson/5'
                    : 'border-slate-300 hover:border-navy bg-offwhite'
                }`}
              >
                <input
                  ref={mechanicPhotoInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleMechanicPhotoChange}
                  className="hidden"
                />
                <Upload className="w-6 h-6 text-navy/70 mx-auto mb-1.5" aria-hidden="true" />
                <p className="text-xs sm:text-sm font-bold text-navy">
                  {mechanicPhotoDataUrl
                    ? 'Drop or click to replace your mechanic photo'
                    : 'Upload your own mechanic portrait photo'}
                </p>
                <p className="text-[11px] text-slate-500 mt-1">
                  {mechanicPhotoMeta
                    ? `Optimized: ${mechanicPhotoMeta}`
                    : mechanicPhotoDataUrl
                      ? 'Custom portrait ready — click Publish Live to sync'
                      : 'Currently showing default stock portrait · Auto-compressed for fast loading'}
                </p>
              </div>
            </div>

            {/* Mechanic Display Name */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="brand-mechanic-name" className="text-xs font-bold text-navy">
                  Mechanic Name
                </label>
                <span className="text-[11px] text-slate-400 tabular-nums">
                  {mechanicName.length}/{BRANDING_LIMITS.mechanicNameMax}
                </span>
              </div>
              <input
                id="brand-mechanic-name"
                type="text"
                maxLength={BRANDING_LIMITS.mechanicNameMax}
                value={mechanicName}
                onChange={(e) => setMechanicName(e.target.value)}
                placeholder={DEFAULT_MECHANIC_NAME}
                className="w-full bg-offwhite border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm text-navy focus:outline-none focus:ring-2 focus:ring-navy"
              />
            </div>

            {/* Mechanic Bio Textarea */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="brand-mechanic-bio" className="text-xs font-bold text-navy">
                  Mechanic Bio (Separate paragraphs with a blank line)
                </label>
                <span className="text-[11px] text-slate-400 tabular-nums">
                  {mechanicBio.length}/{BRANDING_LIMITS.mechanicBioMax}
                </span>
              </div>
              <textarea
                id="brand-mechanic-bio"
                rows={9}
                maxLength={BRANDING_LIMITS.mechanicBioMax}
                value={mechanicBio}
                onChange={(e) => setMechanicBio(e.target.value)}
                placeholder={DEFAULT_MECHANIC_BIO}
                className="w-full bg-offwhite border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm text-navy leading-relaxed focus:outline-none focus:ring-2 focus:ring-navy"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                disabled={publishing}
                onClick={() => void handlePublish()}
                className="inline-flex items-center gap-2 bg-crimson hover:bg-crimson-dark disabled:opacity-60 text-white font-extrabold text-sm px-5 py-2.5 rounded-xl shadow transition-colors"
              >
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                <span>{publishing ? 'Publishing...' : 'Publish Live to Customer Site'}</span>
              </button>

              <button
                type="button"
                disabled={publishing}
                onClick={() => void handleResetMechanicDefaults()}
                className="inline-flex items-center gap-1.5 bg-slate-100 hover:bg-slate-200 text-navy font-bold text-xs px-3.5 py-2.5 rounded-xl transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Restore Default Photo &amp; Bio</span>
              </button>
            </div>
          </div>

          {/* 2. Wide Hero Banner Photo Uploader */}
          <div className="bg-white rounded-2xl p-5 chrome-border space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-slab text-lg font-extrabold text-navy flex items-center gap-2">
                  <ImageIcon className="w-5 h-5 text-crimson" aria-hidden="true" />
                  <span>Wide Hero Banner Photo</span>
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Auto-resized &amp; compressed (up to 1600×760) for instant live sync to the
                  Customer Website hero background.
                </p>
              </div>
              {bannerDataUrl && (
                <button
                  type="button"
                  onClick={() => {
                    setBannerDataUrl('');
                    setBannerMeta('');
                  }}
                  className="inline-flex items-center gap-1 text-xs font-bold text-crimson hover:bg-red-50 px-2.5 py-1.5 rounded-lg transition-colors shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Clear Banner Photo</span>
                </button>
              )}
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setBannerDragOver(true);
              }}
              onDragLeave={() => setBannerDragOver(false)}
              onDrop={handleBannerDrop}
              onClick={() => bannerInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  bannerInputRef.current?.click();
                }
              }}
              className={`rounded-xl border-2 border-dashed p-5 text-center cursor-pointer transition-colors ${
                bannerDragOver
                  ? 'border-crimson bg-crimson/5'
                  : 'border-slate-300 hover:border-navy bg-offwhite'
              }`}
            >
              <input
                ref={bannerInputRef}
                type="file"
                accept="image/*"
                onChange={handleBannerChange}
                className="hidden"
              />
              {bannerDataUrl ? (
                <div className="space-y-2.5">
                  <img
                    src={bannerDataUrl}
                    alt="Uploaded hero banner preview"
                    className="w-full h-36 object-cover rounded-lg border border-slate-200"
                  />
                  <p className="text-xs font-semibold text-navy">
                    Click or drag another photo to replace {bannerMeta ? `(${bannerMeta})` : ''}
                  </p>
                </div>
              ) : (
                <div className="py-4 space-y-2">
                  <Upload className="w-8 h-8 text-navy/70 mx-auto" aria-hidden="true" />
                  <p className="text-sm font-bold text-navy">
                    Drop your service truck or driveway photo here, or click to upload
                  </p>
                  <p className="text-xs text-slate-500">
                    JPG, PNG, or WebP · Automatically compressed for fast customer loading
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* 3. Custom Logo Uploader */}
          <div className="bg-white rounded-2xl p-5 chrome-border space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-slab text-lg font-extrabold text-navy">
                  Custom Brand Logo (Optional)
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Uses your custom 3D metallic shield logo by default, or upload an alternate
                  PNG/JPG badge here.
                </p>
              </div>
              {logoDataUrl && (
                <button
                  type="button"
                  onClick={() => {
                    setLogoDataUrl('');
                    setLogoMeta('');
                  }}
                  className="inline-flex items-center gap-1 text-xs font-bold text-navy hover:text-crimson bg-slate-100 hover:bg-red-50 px-2.5 py-1.5 rounded-lg transition-colors shrink-0"
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Use Custom Shield Logo</span>
                </button>
              )}
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-4">
              <BrandLogo
                variant="dark-surface"
                customLogoUrl={logoDataUrl}
                className="w-20 h-20 shrink-0"
              />
              <div className="flex-1 space-y-2 text-center sm:text-left">
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleLogoChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => logoInputRef.current?.click()}
                  className="inline-flex items-center gap-2 bg-navy hover:bg-navy-light text-white font-bold text-xs sm:text-sm px-4 py-2.5 rounded-xl transition-colors"
                >
                  <Upload className="w-4 h-4" aria-hidden="true" />
                  <span>Upload Custom Logo PNG/JPG</span>
                </button>
                <p className="text-[11px] text-slate-500">
                  {logoMeta
                    ? `Optimized: ${logoMeta}`
                    : logoDataUrl
                      ? 'Custom logo active — click Publish Live to sync'
                      : 'Currently using your default 3D metallic shield logo'}
                </p>
              </div>
            </div>
          </div>

          {/* 4. Hero Copy Overrides */}
          <div className="bg-white rounded-2xl p-5 chrome-border space-y-4">
            <h2 className="font-slab text-lg font-extrabold text-navy flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-crimson" aria-hidden="true" />
              <span>Hero Headline &amp; Subheadline Overrides</span>
            </h2>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="brand-headline" className="text-xs font-bold text-navy">
                  Hero Headline Override (Optional)
                </label>
                <span className="text-[11px] text-slate-400 tabular-nums">
                  {heroHeadline.length}/{BRANDING_LIMITS.headlineMax}
                </span>
              </div>
              <input
                id="brand-headline"
                type="text"
                maxLength={BRANDING_LIMITS.headlineMax}
                value={heroHeadline}
                onChange={(e) => setHeroHeadline(e.target.value)}
                placeholder={DEFAULT_HERO_HEADLINE}
                className="w-full bg-offwhite border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm text-navy focus:outline-none focus:ring-2 focus:ring-navy"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="brand-subheadline" className="text-xs font-bold text-navy">
                  Hero Subheadline Override (Optional)
                </label>
                <span className="text-[11px] text-slate-400 tabular-nums">
                  {heroSubheadline.length}/{BRANDING_LIMITS.subheadlineMax}
                </span>
              </div>
              <textarea
                id="brand-subheadline"
                rows={2}
                maxLength={BRANDING_LIMITS.subheadlineMax}
                value={heroSubheadline}
                onChange={(e) => setHeroSubheadline(e.target.value)}
                placeholder={DEFAULT_HERO_SUBHEADLINE}
                className="w-full bg-offwhite border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm text-navy focus:outline-none focus:ring-2 focus:ring-navy"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                disabled={publishing}
                onClick={() => void handlePublish()}
                className="inline-flex items-center gap-2 bg-crimson hover:bg-crimson-dark disabled:opacity-60 text-white font-extrabold text-sm px-6 py-3 rounded-xl shadow transition-colors"
              >
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                <span>{publishing ? 'Publishing...' : 'Publish Live to Customer Site'}</span>
              </button>

              <button
                type="button"
                disabled={publishing}
                onClick={() => void handleResetHeroDefaults()}
                className="inline-flex items-center gap-2 bg-slate-100 hover:bg-slate-200 text-navy font-bold text-xs sm:text-sm px-4 py-3 rounded-xl transition-colors"
              >
                <RefreshCw className="w-4 h-4" aria-hidden="true" />
                <span>Reset Shield &amp; Navy Hero</span>
              </button>
            </div>
          </div>
        </div>

        {/* Right Column: Live Previews (Meet Your Mechanic + Hero) */}
        <div className="lg:col-span-5 lg:sticky lg:top-32 space-y-5">
          {/* Live Meet Your Mechanic Preview */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="font-slab text-sm font-extrabold text-navy uppercase tracking-wider">
                Live &ldquo;Meet Your Mechanic&rdquo; Preview
              </h3>
              <span className="text-[11px] font-bold text-emerald-700">Real-Time Mockup</span>
            </div>

            <div className="rounded-2xl overflow-hidden shadow-lg border border-slate-300 bg-white">
              <div className="bg-navy px-4 py-2.5 text-white flex items-center justify-between">
                <span className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-crimson-light">
                  Meet Your Mechanic
                </span>
                <span className="text-[10px] text-chrome">Customer Tab Preview</span>
              </div>
              <div className="p-4 flex gap-3.5 items-start">
                <div className="w-20 aspect-[3/4] rounded-lg overflow-hidden border border-slate-200 bg-navy-dark shrink-0">
                  <img
                    src={previewMechanicPhoto}
                    alt={`${previewMechanicName} preview`}
                    className="w-full h-full object-cover object-top"
                  />
                </div>
                <div className="min-w-0 flex-1 space-y-1.5">
                  <h4 className="font-slab text-sm font-black text-navy truncate">
                    {previewMechanicName}
                  </h4>
                  <p className="text-[11px] font-bold text-crimson">
                    Founder &amp; Lead Mobile Mechanic
                  </p>
                  <p className="text-[11px] text-slate-600 leading-relaxed line-clamp-4">
                    {previewBioParagraphs[0] || DEFAULT_MECHANIC_BIO}
                  </p>
                  <p className="text-[10px] text-slate-400 font-semibold pt-0.5 tabular-nums">
                    {previewBioParagraphs.length} paragraph
                    {previewBioParagraphs.length === 1 ? '' : 's'} ready to publish
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Live Customer Site Hero Preview */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="font-slab text-sm font-extrabold text-navy uppercase tracking-wider">
                Live Customer Site Hero Preview
              </h3>
              <span className="text-[11px] font-bold text-emerald-700">Real-Time Mockup</span>
            </div>

            <div className="rounded-2xl overflow-hidden shadow-xl border border-slate-300 bg-white">
              {/* Miniature Browser Chrome */}
              <div className="bg-slate-200 px-3 py-2 flex items-center gap-2 border-b border-slate-300">
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-red-400" />
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                </div>
                <div className="flex-1 bg-white rounded-md px-2.5 py-0.5 text-[10px] font-mono text-slate-500 truncate">
                  www.skiptheshop.site
                </div>
              </div>

              {/* Miniature Nav Bar */}
              <div className="bg-navy px-3.5 py-2.5 flex items-center justify-between border-b border-slate-700">
                <div className="flex items-center gap-2 min-w-0">
                  <BrandLogo
                    variant="dark-surface"
                    customLogoUrl={logoDataUrl}
                    className="w-7 h-7 shrink-0"
                  />
                  <span className="font-slab text-[11px] font-extrabold text-white truncate">
                    SKIP THE SHOP <span className="text-crimson-light">L.L.C.</span>
                  </span>
                </div>
                <span className="bg-crimson text-white text-[9px] font-extrabold px-2 py-1 rounded">
                  Book Now →
                </span>
              </div>

              {/* Miniature Hero Section */}
              <div className="relative hero-bg text-white p-5 overflow-hidden">
                {bannerDataUrl && (
                  <>
                    <img
                      src={bannerDataUrl}
                      alt="Miniature hero background"
                      className="absolute inset-0 w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-navy-dark/75" />
                  </>
                )}

                <div className="relative z-10 flex items-center gap-4">
                  <div className="flex-1 min-w-0 space-y-2">
                    <p className="text-[9px] font-semibold text-chrome">
                      Mobile Oil Changes · Licensed &amp; Insured
                    </p>
                    <h4 className="font-slab text-sm sm:text-base font-black leading-snug text-white">
                      {previewHeadline}
                    </h4>
                    <p className="text-[11px] text-chrome-light leading-relaxed line-clamp-3">
                      {previewSubheadline}
                    </p>
                    <div className="pt-1 flex items-center gap-2">
                      <span className="inline-block bg-crimson text-white font-extrabold text-[10px] px-3 py-1.5 rounded-lg">
                        Book Now &amp; Request Estimate →
                      </span>
                    </div>
                  </div>

                  <BrandLogo
                    variant="hero"
                    customLogoUrl={logoDataUrl}
                    className="w-20 h-20 shrink-0"
                  />
                </div>
              </div>

              <div className="chrome-divider" />
              <div className="px-4 py-3 bg-offwhite text-[11px] text-slate-500 flex items-center justify-between">
                <span>Changes sync instantly to Customer Site</span>
                <span className="font-bold text-navy">Live Preview</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
