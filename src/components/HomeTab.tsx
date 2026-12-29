import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Award,
  Building2,
  CalendarCheck,
  Car,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  CreditCard,
  Droplets,
  FileText,
  Gift,
  KeyRound,
  MapPin,
  Recycle,
  ScanLine,
  ShieldCheck,
  Sparkles,
  Users,
  Wind,
  Wrench,
} from 'lucide-react';
import type { SiteBranding, TabKey, WebsiteReview } from '../types/booking';
import { getTravelZoneById } from '../config/siteConfig';
import {
  DEFAULT_HERO_HEADLINE,
  DEFAULT_HERO_PHOTO_URL,
  DEFAULT_HERO_SUBHEADLINE,
  OTHER_VEHICLE_MAKE,
} from '../utils/constants';
import { isValidVin, sanitizeVin } from '../utils/bookingLogic';
import type { ReviewDraftInput } from '../utils/reviewsContactLogic';
import type { NavigateOptions } from './Header';
import { BrandLogo } from './BrandLogo';
import { TestimonialsSection } from './TestimonialsTab';
import { VehicleMakeField } from './VehicleMakeField';

export interface HeroQuickBookingInput {
  entryMode: 'vin' | 'manual';
  vin?: string;
  year: string;
  make: string;
  model: string;
  serviceChoice: 'full' | 'basic' | 'full-addons' | 'quote';
  locationHint: string;
}

interface HomeTabProps {
  siteBranding: SiteBranding;
  reviews: WebsiteReview[];
  onSubmitReview: (input: ReviewDraftInput) => Promise<void>;
  onQuickSchedule: (input: HeroQuickBookingInput) => void;
  onQuickBookService: (
    packageName: 'Full Service Package' | 'Basic Service',
    options?: { addAirFilter?: boolean; addWipers?: boolean }
  ) => void;
  onNavigate: (tab: TabKey, options?: NavigateOptions) => void;
}

const VEHICLE_YEARS = Array.from({ length: 68 }, (_, idx) => String(2027 - idx));

const ZONE_1_CITIES = getTravelZoneById('zone-1')?.cities ?? [];
const ZONE_1_CITIES_TEXT =
  ZONE_1_CITIES.length > 1
    ? `${ZONE_1_CITIES.slice(0, -1).join(', ')} & ${ZONE_1_CITIES[ZONE_1_CITIES.length - 1]}`
    : ZONE_1_CITIES.join(', ');

export function HomeTab({
  siteBranding,
  reviews,
  onSubmitReview,
  onQuickSchedule,
  onQuickBookService,
  onNavigate,
}: HomeTabProps) {
  const [entryMode, setEntryMode] = useState<'vin' | 'manual'>('vin');
  const [vin, setVin] = useState('');
  const [year, setYear] = useState('');
  const [make, setMake] = useState('');
  const [model, setModel] = useState('');
  const [serviceChoice, setServiceChoice] =
    useState<HeroQuickBookingInput['serviceChoice']>('full');
  const [locationHint, setLocationHint] = useState('');
  const [widgetError, setWidgetError] = useState<string | null>(null);

  const heroImageUrl = siteBranding.bannerDataUrl || DEFAULT_HERO_PHOTO_URL;
  const customHeadline =
    siteBranding.heroHeadline?.trim() &&
    siteBranding.heroHeadline.trim() !== DEFAULT_HERO_HEADLINE
      ? siteBranding.heroHeadline.trim()
      : null;
  const customSubheadline =
    siteBranding.heroSubheadline?.trim() &&
    siteBranding.heroSubheadline.trim() !== DEFAULT_HERO_SUBHEADLINE
      ? siteBranding.heroSubheadline.trim()
      : null;

  const handleWidgetSubmit = (e: FormEvent) => {
    e.preventDefault();
    setWidgetError(null);

    if (entryMode === 'vin') {
      const cleanVin = sanitizeVin(vin);
      if (cleanVin.length > 0 && !isValidVin(cleanVin)) {
        setWidgetError(
          `Please enter all 17 VIN characters (${cleanVin.length}/17 entered — letters I, O, and Q are not used).`
        );
        document.getElementById('hero-vehicle-vin')?.focus();
        return;
      }
      onQuickSchedule({
        entryMode: 'vin',
        vin: cleanVin,
        year: '',
        make: '',
        model: '',
        serviceChoice,
        locationHint: locationHint.trim(),
      });
      return;
    }

    if (make.trim().toLowerCase() === OTHER_VEHICLE_MAKE.toLowerCase()) {
      setWidgetError('Please specify your vehicle make before continuing.');
      document.getElementById('hero-vehicle-makeCustom')?.focus();
      return;
    }

    onQuickSchedule({
      entryMode: 'manual',
      vin: '',
      year,
      make: make.trim(),
      model: model.trim(),
      serviceChoice,
      locationHint: locationHint.trim(),
    });
  };

  return (
    <div className="tab-panel-active">
      {/* ==================== 1. HERO + "SCHEDULE YOUR SERVICE" WIDGET ==================== */}
      <section
        id="overview"
        className="relative hero-bg text-white overflow-hidden"
      >
        {/* Background Editorial Photo with Deep Automotive Navy Showroom Scrim */}
        <img
          src={heroImageUrl}
          alt="Skip The Shop mobile oil change service in a clean residential driveway"
          className="absolute inset-0 w-full h-full object-cover object-center opacity-35"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-navy-dark/95 via-navy/85 to-navy/60" />

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 lg:py-16">
          <div className="grid lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            {/* Left Copy, Mounted 3D Chrome Emblem & Primary Enamel CTAs */}
            <div className="lg:col-span-7 space-y-5">
              {/* Prominent Mounted 3D Chrome Emblem + Embossed Navy Trust Badges */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-5">
                <BrandLogo
                  variant="hero"
                  customLogoUrl={siteBranding.logoDataUrl}
                  className="h-24 w-24 sm:h-28 sm:w-28 lg:h-32 lg:w-32 shrink-0"
                />
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="badge-navy-chrome inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-[11px] sm:text-xs">
                      <Wrench className="w-3.5 h-3.5 text-crimson-light" aria-hidden="true" />
                      Mobile Oil Changes — We Come To You
                    </span>
                    <span className="badge-navy-chrome inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] sm:text-xs">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-300" aria-hidden="true" />
                      Licensed &amp; Insured
                    </span>
                  </div>
                  <p className="font-condensed text-xs sm:text-sm font-semibold uppercase tracking-[0.14em] text-chrome-light">
                    Northern Utah · Salt Lake Valley &amp; North Utah County · Mon–Sat 8 AM – 5 PM
                  </p>
                </div>
              </div>

              <h1 className="font-slab text-3xl sm:text-5xl lg:text-[50px] font-black tracking-tight leading-[1.08] text-white text-balance drop-shadow-[0_2px_6px_rgba(5,12,26,0.65)]">
                {customHeadline ? (
                  customHeadline
                ) : (
                  <>
                    Skip the Waiting Room.{' '}
                    <span className="text-crimson-light">We Service Your Car at Home.</span>
                  </>
                )}
              </h1>

              <p className="text-base sm:text-lg text-chrome-light max-w-2xl leading-relaxed">
                {customSubheadline ||
                  'Full-service driveway & workplace oil changes backed by 10+ years of automotive experience and 50,000+ oil changes completed. Factory-warranty safe, transparent upfront quotes — zero surprise upsells.'}
              </p>

              {/* Glossy 3D Candy-Apple Red Enamel Primary CTA + Chrome Secondary */}
              <div className="flex flex-wrap items-center gap-3.5 pt-1">
                <button
                  type="button"
                  onClick={() => onNavigate('book-now', { bookIntent: 'schedule' })}
                  className="inline-flex items-center justify-center gap-2 btn-enamel-red btn-enamel-shimmer uppercase text-sm sm:text-base px-6 py-3.5 rounded-xl"
                >
                  <CalendarCheck className="w-5 h-5" aria-hidden="true" />
                  <span>Book Online Now</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('services')}
                  className="inline-flex items-center justify-center gap-2 btn-chrome-outline font-bold text-sm sm:text-base px-6 py-3.5 rounded-xl"
                >
                  <span>View Services &amp; Pricing</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              {/* Clean Proof Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-chrome/25 max-w-2xl">
                <div>
                  <p className="font-slab text-xl sm:text-2xl font-black text-white tabular-nums">
                    50,000+
                  </p>
                  <p className="font-condensed text-xs uppercase tracking-wider text-chrome-light mt-0.5">
                    Oil Changes Completed
                  </p>
                </div>
                <div>
                  <p className="font-slab text-xl sm:text-2xl font-black text-white tabular-nums">
                    $35 – $50
                  </p>
                  <p className="font-condensed text-xs uppercase tracking-wider text-chrome-light mt-0.5">
                    Flat Base Labor
                  </p>
                </div>
                <div>
                  <p className="font-slab text-xl sm:text-2xl font-black text-white tabular-nums">
                    $0 Zone 1
                  </p>
                  <p className="font-condensed text-xs uppercase tracking-wider text-chrome-light mt-0.5">
                    Core Valley Travel
                  </p>
                </div>
                <div>
                  <p className="font-slab text-xl sm:text-2xl font-black text-white tabular-nums">
                    30 – 45 Min
                  </p>
                  <p className="font-condensed text-xs uppercase tracking-wider text-chrome-light mt-0.5">
                    Avg. Driveway Service
                  </p>
                </div>
              </div>

              {/* Clear Zone 1 Definition directly beneath Hero Proof Strip */}
              <div className="max-w-xl rounded-xl bg-navy-dark/55 border border-chrome/25 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-chrome-light leading-relaxed">
                <MapPin className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" aria-hidden="true" />
                <p>
                  <strong className="text-white">What is Zone 1?</strong> $0 extra travel fee
                  (included in your oil change package) for Core Valley cities:{' '}
                  <span className="text-white/95 font-medium">{ZONE_1_CITIES_TEXT}</span>.{' '}
                  <button
                    type="button"
                    onClick={() => onNavigate('service-area')}
                    className="inline font-bold text-crimson-light hover:text-white underline underline-offset-2 transition-colors"
                  >
                    See Zones 2 &amp; 3 →
                  </button>
                </p>
              </div>
            </div>

            {/* Right Column: 3D Chrome-Bezel Porcelain "Schedule Your Service" Interactive Widget */}
            <div className="lg:col-span-5">
              <div className="card-chrome-enamel text-navy overflow-hidden">
                <div className="navy-enamel-bar text-white px-6 py-4 border-b-2 border-crimson flex items-center justify-between gap-3">
                  <div>
                    <p className="font-condensed text-xs font-bold uppercase tracking-[0.14em] text-crimson-light">
                      Quick Vehicle &amp; Service Selector
                    </p>
                    <h2 className="font-slab text-xl font-black mt-0.5 tracking-tight">
                      Schedule Your Service
                    </h2>
                  </div>
                  <Car className="w-7 h-7 text-chrome-light shrink-0" aria-hidden="true" />
                </div>

                <form onSubmit={handleWidgetSubmit} className="p-6 space-y-4" noValidate>
                  {/* Priority Entry Mode Switcher: VIN (Priority) vs Year/Make/Model */}
                  <div>
                    <div
                      role="tablist"
                      aria-label="Vehicle identification method"
                      className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-xl border border-slate-200"
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={entryMode === 'vin'}
                        onClick={() => {
                          setEntryMode('vin');
                          setWidgetError(null);
                        }}
                        className={`flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg text-xs font-extrabold transition-all ${
                          entryMode === 'vin'
                            ? 'bg-crimson text-white shadow-sm'
                            : 'text-slate-700 hover:text-charcoal hover:bg-white/70'
                        }`}
                      >
                        <ScanLine className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>17-Digit VIN</span>
                        <span
                          className={`text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded font-black ${
                            entryMode === 'vin'
                              ? 'bg-white/20 text-white'
                              : 'bg-crimson/10 text-crimson'
                          }`}
                        >
                          Priority
                        </span>
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={entryMode === 'manual'}
                        onClick={() => {
                          setEntryMode('manual');
                          setWidgetError(null);
                        }}
                        className={`flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg text-xs font-extrabold transition-all ${
                          entryMode === 'manual'
                            ? 'bg-charcoal text-white shadow-sm'
                            : 'text-slate-700 hover:text-charcoal hover:bg-white/70'
                        }`}
                      >
                        <Car className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>Year, Make &amp; Model</span>
                      </button>
                    </div>
                  </div>

                  {entryMode === 'vin' ? (
                    <div className="space-y-2 enamel-recessed border border-chrome/80 rounded-xl p-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor="hero-vehicle-vin"
                          className="block text-xs font-extrabold uppercase tracking-wide text-charcoal"
                        >
                          17-Digit VIN <span className="text-crimson">*</span>
                        </label>
                        <span
                          className={`text-xs font-mono font-bold tabular-nums ${
                            vin.length === 17 ? 'text-emerald-700' : 'text-slate-500'
                          }`}
                        >
                          {vin.length}/17
                        </span>
                      </div>
                      <input
                        id="hero-vehicle-vin"
                        type="text"
                        maxLength={17}
                        autoComplete="off"
                        spellCheck={false}
                        value={vin}
                        onChange={(e) => {
                          setVin(sanitizeVin(e.target.value));
                          setWidgetError(null);
                        }}
                        placeholder="e.g., 2HKRW2H58LH601234"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-mono uppercase tracking-wider text-charcoal focus:border-crimson focus:ring-2 focus:ring-crimson/20 outline-none"
                      />
                      <p className="text-[11px] text-slate-600 leading-snug">
                        <strong>Recommended (Fastest):</strong> Auto-decodes your exact engine, oil
                        capacity &amp; OEM filter fitment. A 17-character VIN is required to submit
                        a quote.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="rounded-xl bg-amber-50 border border-amber-300 px-3 py-2.5 flex items-start gap-2 text-[11px] text-amber-950">
                        <AlertCircle
                          className="w-4 h-4 text-amber-700 shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                        <p className="leading-snug">
                          <strong>Heads up:</strong> You can start with Year, Make &amp; Model now,
                          but your <strong>17-character VIN will be required</strong> when
                          submitting your quote request.
                        </p>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label
                            htmlFor="hero-vehicle-year"
                            className="block text-xs font-extrabold uppercase tracking-wide text-slate-700 mb-1"
                          >
                            Year
                          </label>
                          <select
                            id="hero-vehicle-year"
                            value={year}
                            onChange={(e) => setYear(e.target.value)}
                            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-charcoal focus:border-crimson focus:ring-2 focus:ring-crimson/20 outline-none"
                          >
                            <option value="">Select year</option>
                            {VEHICLE_YEARS.map((yr) => (
                              <option key={yr} value={yr}>
                                {yr}
                              </option>
                            ))}
                          </select>
                        </div>

                        <VehicleMakeField
                          id="hero-vehicle-make"
                          customInputId="hero-vehicle-makeCustom"
                          label="Make"
                          customLabel="Specify Make"
                          required
                          value={make}
                          onChange={(nextMake) => {
                            setMake(nextMake);
                            setWidgetError(null);
                          }}
                          labelClassName="block text-xs font-extrabold uppercase tracking-wide text-slate-700 mb-1"
                          selectClassName="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-charcoal focus:border-crimson focus:ring-2 focus:ring-crimson/20 outline-none"
                          inputClassName="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-charcoal focus:border-crimson focus:ring-2 focus:ring-crimson/20 outline-none"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="hero-vehicle-model"
                          className="block text-xs font-extrabold uppercase tracking-wide text-slate-700 mb-1"
                        >
                          Model{' '}
                          <span className="font-normal text-slate-400">
                            (e.g., Camry, F-150, Outback)
                          </span>
                        </label>
                        <input
                          id="hero-vehicle-model"
                          type="text"
                          value={model}
                          onChange={(e) => setModel(e.target.value)}
                          placeholder="Enter vehicle model"
                          className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-charcoal focus:border-crimson focus:ring-2 focus:ring-crimson/20 outline-none"
                        />
                      </div>
                    </div>
                  )}

                  {widgetError && (
                    <div
                      role="alert"
                      className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2 text-xs font-bold text-crimson"
                    >
                      {widgetError}
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="hero-service-select"
                      className="block text-xs font-extrabold uppercase tracking-wide text-slate-700 mb-1"
                    >
                      Select Service
                    </label>
                    <select
                      id="hero-service-select"
                      value={serviceChoice}
                      onChange={(e) =>
                        setServiceChoice(e.target.value as HeroQuickBookingInput['serviceChoice'])
                      }
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-charcoal focus:border-crimson focus:ring-2 focus:ring-crimson/20 outline-none"
                    >
                      <option value="full">Full Service Oil Change — $50.00 Labor</option>
                      <option value="basic">Basic Oil Change — $35.00 Labor</option>
                      <option value="full-addons">
                        Full Service + Air Filter &amp; Wipers ($0 Add-On Labor)
                      </option>
                      <option value="quote">Request a Custom Oil &amp; Parts Quote</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="hero-location-hint"
                      className="block text-xs font-extrabold uppercase tracking-wide text-slate-700 mb-1"
                    >
                      City or ZIP <span className="font-normal text-slate-400">(Optional)</span>
                    </label>
                    <input
                      id="hero-location-hint"
                      type="text"
                      value={locationHint}
                      onChange={(e) => setLocationHint(e.target.value)}
                      placeholder="e.g., South Jordan, UT or 84095"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-charcoal focus:border-crimson focus:ring-2 focus:ring-crimson/20 outline-none"
                    />
                  </div>

                  <button
                    type="submit"
                    className="w-full inline-flex items-center justify-center gap-2 btn-enamel-red uppercase text-sm sm:text-base py-3.5 px-5 rounded-xl"
                  >
                    <span>Continue to Book Online</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>

                  <p className="text-[11px] text-slate-500 text-center leading-snug">
                    $0 due today to request an estimate. A $25 slot deposit (credited 100% toward
                    your bill) locks your arrival window once you approve your quote.
                  </p>
                </form>
              </div>
            </div>
          </div>
        </div>
        <div className="chrome-divider" />
      </section>

      {/* ==================== 1B. HOW IT WORKS IN 4 STEPS ==================== */}
      <section
        aria-label="How mobile oil change service works"
        className="bg-offwhite/90 border-b border-chrome/80"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-7">
            <div>
              <p className="font-condensed text-xs sm:text-sm font-bold uppercase tracking-[0.16em] text-crimson">
                Simple 4-Step Process
              </p>
              <h2 className="font-slab text-xl sm:text-2xl font-black heading-embossed-navy mt-0.5">
                How Driveway Oil Service Works
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 font-medium">
              No waiting room. No surprise shop bills. Done in ~30–45 minutes.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="card-chrome-enamel p-4 sm:p-5 flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl navy-enamel-bar text-white border border-chrome flex items-center justify-center shrink-0 shadow-sm">
                <ScanLine className="w-5 h-5 text-crimson-light" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <p className="font-condensed text-[11px] font-bold uppercase tracking-[0.14em] text-crimson">
                  Step 01 · $0 Today
                </p>
                <h3 className="font-slab text-sm font-extrabold text-navy">
                  Request Quote in 60 Sec
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Enter your 17-digit VIN, package, and preferred hourly arrival window.
                </p>
              </div>
            </div>

            <div className="card-chrome-enamel p-4 sm:p-5 flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl navy-enamel-bar text-white border border-chrome flex items-center justify-center shrink-0 shadow-sm">
                <ClipboardCheck className="w-5 h-5 text-crimson-light" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <p className="font-condensed text-[11px] font-bold uppercase tracking-[0.14em] text-crimson">
                  Step 02 · Exact Pricing
                </p>
                <h3 className="font-slab text-sm font-extrabold text-navy">
                  Review Itemized Quote
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  We verify OEM oil capacity &amp; filter fitment and send exact Labor + Parts + Zone pricing.
                </p>
              </div>
            </div>

            <div className="card-chrome-enamel p-4 sm:p-5 flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl navy-enamel-bar text-white border border-chrome flex items-center justify-center shrink-0 shadow-sm">
                <CreditCard className="w-5 h-5 text-crimson-light" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <p className="font-condensed text-[11px] font-bold uppercase tracking-[0.14em] text-crimson">
                  Step 03 · 100% Credited
                </p>
                <h3 className="font-slab text-sm font-extrabold text-navy">
                  Lock Slot ($25 Deposit)
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Approve with a $25 refundable slot deposit (credited 100% toward your bill; free 24-hr cancel).
                </p>
              </div>
            </div>

            <div className="card-chrome-enamel p-4 sm:p-5 flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl navy-enamel-bar text-white border border-chrome flex items-center justify-center shrink-0 shadow-sm">
                <Wrench className="w-5 h-5 text-crimson-light" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <p className="font-condensed text-[11px] font-bold uppercase tracking-[0.14em] text-crimson">
                  Step 04 · Zero Mess
                </p>
                <h3 className="font-slab text-sm font-extrabold text-navy">
                  30–45 Min At Your Door
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  We service your car on spill mats, reset your oil monitor, and haul away all used oil.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ==================== 2. SERVICES & PRICING GRID ==================== */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-16">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
          <div>
            <p className="font-condensed text-xs sm:text-sm font-bold uppercase tracking-[0.16em] text-crimson">
              Transparent Service Menu
            </p>
            <h2 className="font-slab text-2xl sm:text-3xl font-black heading-embossed-navy mt-1">
              Core Mobile Services &amp; Starting Prices
            </h2>
            <p className="text-sm text-slate-600 mt-1.5 max-w-2xl">
              Clear labor rates with zero hidden shop fees. Oil &amp; filter parts are quoted exact
              to your vehicle before we dispatch.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('services')}
            className="inline-flex items-center gap-1.5 text-sm font-extrabold text-crimson hover:text-crimson-dark self-start md:self-auto"
          >
            <span>Compare Full Package Details</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {/* Card 1: Full Service Oil Change */}
          <article className="card-chrome-enamel-featured flex flex-col justify-between overflow-hidden">
            <div>
              <div className="navy-enamel-bar text-white px-5 py-3 flex items-center justify-between border-b-2 border-crimson">
                <span className="font-condensed text-xs font-bold uppercase tracking-[0.12em] text-crimson-light">
                  Most Popular
                </span>
                <Droplets className="w-4 h-4 text-crimson-light" aria-hidden="true" />
              </div>
              <div className="p-5 space-y-3">
                <h3 className="font-slab text-lg font-extrabold text-navy">
                  Full Service Oil Change
                </h3>
                <div className="flex items-baseline gap-1.5">
                  <span className="font-slab text-3xl font-black heading-embossed-red tabular-nums">
                    $50
                  </span>
                  <span className="text-xs font-semibold text-slate-500">
                    labor + oil &amp; filter
                  </span>
                </div>
                <ul className="space-y-1.5 text-xs text-slate-600 pt-1">
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 mt-0.5 shrink-0" />
                    <span>Oil drain, factory-spec filter &amp; fresh motor oil</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 mt-0.5 shrink-0" />
                    <span>Tire pressure check &amp; top-off (all 4 + spare)</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 mt-0.5 shrink-0" />
                    <span>Washer fluid top-off, inspection &amp; light reset</span>
                  </li>
                </ul>
              </div>
            </div>
            <div className="p-5 pt-0">
              <button
                type="button"
                onClick={() => onQuickBookService('Full Service Package')}
                className="w-full py-3 px-4 rounded-xl btn-enamel-red uppercase text-xs sm:text-sm"
              >
                Book Now
              </button>
            </div>
          </article>

          {/* Card 2: Basic Oil Change */}
          <article className="card-chrome-enamel flex flex-col justify-between overflow-hidden">
            <div>
              <div className="bg-gradient-to-r from-chrome-light via-porcelain to-chrome-light text-navy px-5 py-3 flex items-center justify-between border-b border-chrome">
                <span className="font-condensed text-xs font-bold uppercase tracking-[0.12em] text-navy">
                  Essential Service
                </span>
                <Wrench className="w-4 h-4 text-navy" aria-hidden="true" />
              </div>
              <div className="p-5 space-y-3">
                <h3 className="font-slab text-lg font-extrabold text-navy">
                  Basic Oil Change
                </h3>
                <div className="flex items-baseline gap-1.5">
                  <span className="font-slab text-3xl font-black text-navy tabular-nums">
                    $35
                  </span>
                  <span className="text-xs font-semibold text-slate-500">
                    labor + oil &amp; filter
                  </span>
                </div>
                <ul className="space-y-1.5 text-xs text-slate-600 pt-1">
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 mt-0.5 shrink-0" />
                    <span>Clean driveway oil drain &amp; new oil filter</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 mt-0.5 shrink-0" />
                    <span>Factory-spec fresh oil fill &amp; leak verification</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 mt-0.5 shrink-0" />
                    <span>Old oil hauled away &amp; recycled responsibly</span>
                  </li>
                </ul>
              </div>
            </div>
            <div className="p-5 pt-0">
              <button
                type="button"
                onClick={() => onQuickBookService('Basic Service')}
                className="w-full py-3 px-4 rounded-xl btn-enamel-navy uppercase text-xs sm:text-sm"
              >
                Book Now
              </button>
            </div>
          </article>

          {/* Card 3: Engine Air Filter Replacement (Add-On Only) */}
          <article className="card-chrome-enamel flex flex-col justify-between overflow-hidden">
            <div>
              <div className="bg-gradient-to-r from-chrome-light via-porcelain to-chrome-light text-navy px-5 py-3 flex items-center justify-between border-b border-chrome">
                <span className="font-condensed text-xs font-bold uppercase tracking-[0.12em] text-emerald-800">
                  Package Add-On · $0 Labor
                </span>
                <Wind className="w-4 h-4 text-navy" aria-hidden="true" />
              </div>
              <div className="p-5 space-y-3">
                <h3 className="font-slab text-lg font-extrabold text-navy">
                  Engine Air Filter
                </h3>
                <div className="flex items-baseline gap-1.5">
                  <span className="font-slab text-3xl font-black text-emerald-700 tabular-nums">
                    $0
                  </span>
                  <span className="text-xs font-semibold text-slate-500">
                    install labor (parts only)
                  </span>
                </div>
                <ul className="space-y-1.5 text-xs text-slate-600 pt-1">
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 mt-0.5 shrink-0" />
                    <span>Boosts engine airflow &amp; fuel efficiency</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 mt-0.5 shrink-0" />
                    <span>Supply your own filter or let us bring OEM-fit</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 mt-0.5 shrink-0" />
                    <span>Optional on quote — toggle off anytime</span>
                  </li>
                </ul>
              </div>
            </div>
            <div className="px-5 pb-5 pt-2">
              <div className="rounded-xl enamel-recessed border border-chrome/80 px-3.5 py-2.5 text-xs text-slate-700 leading-snug">
                <span className="block font-extrabold text-navy">
                  Add-On Only
                </span>
                <span>
                  Available as an add-on when booking either of our 2 main packages (Full Service or
                  Basic Oil Change).
                </span>
              </div>
            </div>
          </article>

          {/* Card 4: Wiper Blade Replacement (Add-On Only) */}
          <article className="card-chrome-enamel flex flex-col justify-between overflow-hidden">
            <div>
              <div className="bg-gradient-to-r from-chrome-light via-porcelain to-chrome-light text-navy px-5 py-3 flex items-center justify-between border-b border-chrome">
                <span className="font-condensed text-xs font-bold uppercase tracking-[0.12em] text-emerald-800">
                  Package Add-On · $0 Labor
                </span>
                <Sparkles className="w-4 h-4 text-navy" aria-hidden="true" />
              </div>
              <div className="p-5 space-y-3">
                <h3 className="font-slab text-lg font-extrabold text-navy">
                  Wiper Blade Install
                </h3>
                <div className="flex items-baseline gap-1.5">
                  <span className="font-slab text-3xl font-black text-emerald-700 tabular-nums">
                    $0
                  </span>
                  <span className="text-xs font-semibold text-slate-500">
                    install labor (parts only)
                  </span>
                </div>
                <ul className="space-y-1.5 text-xs text-slate-600 pt-1">
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 mt-0.5 shrink-0" />
                    <span>All-season blades sized exact to your VIN</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 mt-0.5 shrink-0" />
                    <span>Bring your own blades or we source &amp; install</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 mt-0.5 shrink-0" />
                    <span>Optional on quote — keep or skip with 1 click</span>
                  </li>
                </ul>
              </div>
            </div>
            <div className="px-5 pb-5 pt-2">
              <div className="rounded-xl enamel-recessed border border-chrome/80 px-3.5 py-2.5 text-xs text-slate-700 leading-snug">
                <span className="block font-extrabold text-navy">
                  Add-On Only
                </span>
                <span>
                  Available as an add-on when booking either of our 2 main packages (Full Service or
                  Basic Oil Change).
                </span>
              </div>
            </div>
          </article>
        </div>

        {/* Warranty-Safe + Multi-Car Household & Small Business Fleet Callout */}
        <div className="mt-6 card-chrome-enamel p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="grid sm:grid-cols-3 gap-4 flex-1 text-xs">
            <div className="flex items-start gap-2.5">
              <FileText className="w-4 h-4 text-crimson shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="font-extrabold text-navy">Factory New-Car Warranty Safe</p>
                <p className="text-slate-600 mt-0.5 leading-snug">
                  Magnuson-Moss Act compliant OEM-spec oils &amp; downloadable itemized PDF
                  maintenance receipts.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <Building2 className="w-4 h-4 text-navy shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="font-extrabold text-navy">Multi-Car &amp; Small Fleet Visits</p>
                <p className="text-slate-600 mt-0.5 leading-snug">
                  Service 2+ family cars or work vans at one address — only <strong>one</strong>{' '}
                  flat zone travel fee and 1 Rewards stamp per vehicle.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <Recycle className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="font-extrabold text-navy">100% EPA Oil &amp; Filter Recycling</p>
                <p className="text-slate-600 mt-0.5 leading-snug">
                  Commercial catch pans &amp; ground mats protect your driveway; all used oil is
                  hauled away &amp; recycled.
                </p>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('contact')}
            className="btn-chrome-light shrink-0 inline-flex items-center justify-center gap-1.5 text-xs px-4 py-2.5 rounded-xl"
          >
            <span>Ask About Multi-Car / Fleet</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </section>

      {/* ==================== 3. WHY CHOOSE US (#why-choose-us) ==================== */}
      <section
        id="why-choose-us"
        className="hero-bg text-white scroll-mt-20"
      >
        <div className="chrome-divider" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-16">
          <div className="max-w-2xl mb-10">
            <p className="font-condensed text-xs sm:text-sm font-bold uppercase tracking-[0.16em] text-crimson-light">
              Why Choose Skip The Shop
            </p>
            <h2 className="font-slab text-2xl sm:text-3xl font-black text-white mt-1 drop-shadow-[0_2px_4px_rgba(5,12,26,0.5)]">
              Shop-Grade Precision Without Leaving Your Driveway
            </h2>
            <p className="text-sm text-chrome-light mt-2 leading-relaxed">
              We replace noisy waiting rooms and pushy quick-lube upsells with one dedicated
              mechanic, clean containment mats, and crystal-clear pricing.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
            <div className="card-navy-enamel p-6 space-y-3">
              <Award className="w-7 h-7 text-crimson-light" aria-hidden="true" />
              <h3 className="font-slab text-base font-extrabold text-white">
                10+ Years &amp; 50,000+ Changes
              </h3>
              <p className="text-xs text-chrome-light leading-relaxed">
                Seasoned automotive care with proper drain-plug torque, OEM-spec oil weights, and
                new crush washers every time.
              </p>
            </div>

            <div className="card-navy-enamel p-6 space-y-3">
              <ShieldCheck className="w-7 h-7 text-crimson-light" aria-hidden="true" />
              <h3 className="font-slab text-base font-extrabold text-white">
                You Control Every Line Item
              </h3>
              <p className="text-xs text-chrome-light leading-relaxed">
                Approve your itemized quote before we arrive — and remove optional wipers or air
                filters in one click without cancelling your oil change.
              </p>
            </div>

            <div className="card-navy-enamel p-6 space-y-3">
              <MapPin className="w-7 h-7 text-crimson-light" aria-hidden="true" />
              <h3 className="font-slab text-base font-extrabold text-white">
                Flat-Zone Mobile Coverage
              </h3>
              <p className="text-xs text-chrome-light leading-relaxed">
                <strong className="text-white">Zone 1 ($0 travel included)</strong> covers Core
                Valley cities: {ZONE_1_CITIES_TEXT}. Zone 2 Extended Valley is a flat +$20, and
                out-of-area cities get a custom flat quote upfront.
              </p>
            </div>

            <div className="card-navy-enamel p-6 space-y-3">
              <Clock className="w-7 h-7 text-crimson-light" aria-hidden="true" />
              <h3 className="font-slab text-base font-extrabold text-white">
                Zero-Mess Driveway Guarantee
              </h3>
              <p className="text-xs text-chrome-light leading-relaxed">
                Heavy-duty spill containment mats protect your concrete, and all used motor oil &amp;
                filters are hauled away cleanly.
              </p>
            </div>
          </div>

          {/* Before We Arrive: Driveway Prep, Vehicles Serviced & Guarantees */}
          <div className="mt-8 rounded-2xl bg-navy-dark/65 border border-chrome/30 p-6 sm:p-7">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-5 pb-4 border-b border-white/10">
              <div>
                <p className="font-condensed text-xs font-bold uppercase tracking-[0.16em] text-crimson-light">
                  Know Before We Arrive
                </p>
                <h3 className="font-slab text-lg sm:text-xl font-black text-white mt-0.5">
                  Driveway Prep, Vehicles Serviced &amp; Utah Weather Policy
                </h3>
              </div>
              <span className="badge-navy-chrome inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] self-start sm:self-auto">
                <KeyRound className="w-3.5 h-3.5 text-emerald-300" aria-hidden="true" />
                Contactless Service Available
              </span>
            </div>

            <div className="grid md:grid-cols-3 gap-6 text-xs text-chrome-light leading-relaxed">
              <div className="space-y-2">
                <p className="font-condensed text-xs font-bold uppercase tracking-[0.14em] text-white flex items-center gap-1.5">
                  <KeyRound className="w-4 h-4 text-crimson-light" aria-hidden="true" />
                  Driveway &amp; Contactless Setup
                </p>
                <p>
                  We just need a <strong className="text-white">level paved or compacted driveway</strong>{' '}
                  or private workplace parking lot with ~3 ft of clearance around the front (no
                  public streets or steep hills for safety). Working from home or in meetings? Use
                  our <strong className="text-white">contactless key drop</strong> — we notify you
                  on arrival and when finished.
                </p>
              </div>

              <div className="space-y-2">
                <p className="font-condensed text-xs font-bold uppercase tracking-[0.14em] text-white flex items-center gap-1.5">
                  <Car className="w-4 h-4 text-crimson-light" aria-hidden="true" />
                  Vehicles &amp; Oil Specs Supported
                </p>
                <p>
                  We service Domestic, Asian &amp; European gas cars, hybrids, SUVs, pickup trucks,
                  high-mileage 75k+ engines, and light-duty diesels using{' '}
                  <strong className="text-white">API SP / ILSAC GF-6A / OEM-spec</strong> full
                  synthetic, blend &amp; conventional oils.{' '}
                  <span className="text-chrome">
                    (No commercial semi-trucks; please mention lowered cars or heavy skid plates in
                    your booking notes.)
                  </span>
                </p>
              </div>

              <div className="space-y-2">
                <p className="font-condensed text-xs font-bold uppercase tracking-[0.14em] text-white flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-300" aria-hidden="true" />
                  Warranty, Weather &amp; Deposit Policy
                </p>
                <p>
                  Protected under the{' '}
                  <strong className="text-white">Magnuson-Moss Warranty Act</strong> — mobile oil
                  changes will not void your factory new-car warranty, and every visit generates a
                  VIN-stamped PDF receipt. Heavy Utah snow or lightning? We reschedule free of
                  charge and your <strong className="text-white">$25 deposit</strong> transfers or
                  refunds cleanly (24-hr notice).
                </p>
              </div>
            </div>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => onNavigate('service-area')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl btn-chrome-outline text-xs sm:text-sm font-bold"
            >
              <MapPin className="w-4 h-4 text-crimson-light" aria-hidden="true" />
              <span>Check Your City in Our Serviceable Area</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('meet-mechanic')}
              className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold text-chrome-light hover:text-white underline underline-offset-4"
            >
              <span>Meet Your Mechanic →</span>
            </button>
          </div>
        </div>
        <div className="chrome-divider" />
      </section>

      {/* ==================== 4. CURRENT SPECIALS (#current-specials) ==================== */}
      <section
        id="current-specials"
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-16 scroll-mt-20"
      >
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
          <div>
            <p className="font-condensed text-xs sm:text-sm font-bold uppercase tracking-[0.16em] text-crimson">
              Driveway Rewards Club &amp; Specials
            </p>
            <h2 className="font-slab text-2xl sm:text-3xl font-black heading-embossed-navy mt-1">
              Save Every Time You Skip the Shop
            </h2>
            <p className="text-sm text-slate-600 mt-1.5 max-w-2xl">
              Stamps never expire, stack across every vehicle in your household, and multiply with
              unlimited neighbor referrals.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('account', { accountIntent: 'rewards' })}
            className="btn-enamel-navy inline-flex items-center gap-2 text-xs sm:text-sm px-5 py-2.5 rounded-xl self-start md:self-auto"
          >
            <Gift className="w-4 h-4 text-crimson-light" aria-hidden="true" />
            <span>Open Driveway Rewards</span>
          </button>
        </div>

        <div className="grid md:grid-cols-3 gap-6">
          <div className="card-chrome-enamel p-6 flex flex-col justify-between space-y-5">
            <div className="space-y-3">
              <div className="w-11 h-11 rounded-xl bg-gradient-to-b from-red-50 to-red-100 border border-crimson/25 text-crimson flex items-center justify-center shadow-sm">
                <Gift className="w-6 h-6" aria-hidden="true" />
              </div>
              <p className="font-condensed text-xs font-bold uppercase tracking-[0.14em] text-crimson">
                Driveway Rewards · Never Expires
              </p>
              <h3 className="font-slab text-xl font-extrabold text-navy">
                $35 OFF Every 5th Oil Change
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Earn 1 digital stamp per vehicle serviced — even across a 2- or 3-car family
                garage. Collect 4 stamps to automatically unlock a <strong>$35 labor credit</strong>{' '}
                (covers 100% of a Basic Service labor fee, or knocks Full Service labor down to
                $15).
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('account', { accountIntent: 'rewards' })}
              className="inline-flex items-center gap-1.5 text-sm font-extrabold text-crimson hover:text-crimson-dark"
            >
              <span>Join Driveway Rewards Free</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="card-chrome-enamel p-6 flex flex-col justify-between space-y-5">
            <div className="space-y-3">
              <div className="w-11 h-11 rounded-xl bg-gradient-to-b from-emerald-50 to-emerald-100 border border-emerald-300/60 text-emerald-700 flex items-center justify-center shadow-sm">
                <Users className="w-6 h-6" aria-hidden="true" />
              </div>
              <p className="font-condensed text-xs font-bold uppercase tracking-[0.14em] text-emerald-700">
                Neighbor Referral Bonus · Unlimited
              </p>
              <h3 className="font-slab text-xl font-extrabold text-navy">
                Give $5 OFF, Earn +1 Bonus Stamp
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Share your personal referral code from My Account. Your neighbor or coworker saves{' '}
                <strong>$5 OFF</strong> their first oil change, and you automatically earn{' '}
                <strong>+1 Bonus Stamp ($8.75 value)</strong> toward your next $35 Labor Credit.
                Refer 4 friends and unlock $35 OFF!
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('account', { accountIntent: 'rewards' })}
              className="inline-flex items-center gap-1.5 text-sm font-extrabold text-navy hover:text-crimson"
            >
              <span>Get Your Referral Code</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="card-chrome-enamel p-6 flex flex-col justify-between space-y-5">
            <div className="space-y-3">
              <div className="w-11 h-11 rounded-xl bg-gradient-to-b from-slate-100 to-chrome-light border border-chrome text-navy flex items-center justify-center shadow-sm">
                <Sparkles className="w-6 h-6" aria-hidden="true" />
              </div>
              <p className="font-condensed text-xs font-bold uppercase tracking-[0.14em] text-navy">
                Bundled &amp; Multi-Car Value
              </p>
              <h3 className="font-slab text-xl font-extrabold text-navy">
                $0 Install Labor &amp; 1 Travel Fee
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Add an engine air filter or wiper blades to either oil change package for{' '}
                <strong>$0 extra install labor</strong>. Booking 2+ vehicles at the same driveway
                or office? Pay just <strong>one flat zone travel fee</strong> for the entire visit.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('services')}
              className="inline-flex items-center gap-1.5 text-sm font-extrabold text-crimson hover:text-crimson-dark"
            >
              <span>Compare Our 2 Oil Change Packages</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>

      {/* ==================== 5. DUAL-OPTION TESTIMONIALS SECTION ==================== */}
      <section className="bg-offwhite/90 border-t-2 border-chrome">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-16">
          <TestimonialsSection
            reviews={reviews}
            onSubmitReview={onSubmitReview}
            compact
            onViewAllReviews={() => onNavigate('testimonials')}
          />
        </div>
      </section>
    </div>
  );
}
