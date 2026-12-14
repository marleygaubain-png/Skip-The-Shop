import { ArrowRight, Check, MapPin, Phone } from 'lucide-react';
import type { SiteBranding, TabKey } from '../types/booking';
import { BUSINESS_PHONE_DISPLAY, BUSINESS_PHONE_HREF } from '../utils/constants';
import { BrandLogo } from './BrandLogo';

interface HowItWorksTabProps {
  siteBranding: SiteBranding;
  onSwitchTab: (tab: TabKey) => void;
}

export function HowItWorksTab({ siteBranding, onSwitchTab }: HowItWorksTabProps) {
  const hasBanner = Boolean(siteBranding.bannerDataUrl.trim());
  const customHeadline = siteBranding.heroHeadline.trim();
  const customSubheadline = siteBranding.heroSubheadline.trim();

  return (
    <section aria-label="How It Works" className="tab-panel-active">
      {/* Focused Hero with Prominent Custom Shield Logo & Live Owner Banner Sync */}
      <div className="hero-bg text-white relative overflow-hidden">
        {hasBanner && (
          <>
            <img
              src={siteBranding.bannerDataUrl}
              alt="Skip The Shop L.L.C. Mobile Oil Change Service Banner"
              className="absolute inset-0 w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-navy-dark/75 backdrop-blur-[1px]" />
          </>
        )}

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 lg:py-16">
          <div className="grid lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            {/* Left Copy & Primary CTA */}
            <div className="lg:col-span-7 text-center lg:text-left">
              <p className="text-xs sm:text-sm font-semibold text-chrome tracking-wide">
                Mobile Oil Changes <span aria-hidden="true">·</span> Licensed &amp; Insured{' '}
                <span aria-hidden="true">·</span> 8:00 AM – 5:00 PM Hourly
              </p>

              <h1 className="mt-3 font-slab text-3xl sm:text-4xl lg:text-[3.1rem] font-black tracking-tight leading-[1.12] text-white text-balance">
                {customHeadline ? (
                  customHeadline
                ) : (
                  <>
                    Skip The Waiting Room.{' '}
                    <span className="text-crimson-light">
                      Mobile Oil Changes Right In Your Driveway.
                    </span>
                  </>
                )}
              </h1>

              <p className="mt-4 text-sm sm:text-base text-chrome-light max-w-2xl mx-auto lg:mx-0 leading-relaxed">
                {customSubheadline ? (
                  customSubheadline
                ) : (
                  <>
                    Clean, convenient oil changes at your home or workplace—flat-rate labor (
                    <strong className="text-white tabular-nums">$35 Basic</strong> or{' '}
                    <strong className="text-white tabular-nums">$50 Full Service</strong>), upfront
                    itemized quotes before you confirm, no hidden fees.
                  </>
                )}
              </p>

              <div className="mt-7 flex flex-col sm:flex-row items-center lg:items-start justify-center lg:justify-start gap-3">
                <button
                  type="button"
                  onClick={() => onSwitchTab('book-now')}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-crimson hover:bg-crimson-dark text-white font-extrabold text-base px-8 py-3.5 rounded-xl shadow-xl shadow-crimson/25 transition-all active:scale-[0.98]"
                >
                  <span>Book Now &amp; Request Estimate</span>
                  <ArrowRight className="w-5 h-5" aria-hidden="true" />
                </button>
                <a
                  href={BUSINESS_PHONE_HREF}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-white/10 hover:bg-white/20 text-white border border-chrome/35 font-semibold text-sm sm:text-base px-6 py-3.5 rounded-xl transition-colors tabular-nums"
                >
                  <Phone className="w-4 h-4 text-crimson-light" aria-hidden="true" />
                  <span>Call/Text: {BUSINESS_PHONE_DISPLAY}</span>
                </a>
              </div>

              <div className="mt-7 pt-5 border-t border-white/15 flex flex-wrap items-center justify-center lg:justify-start gap-x-6 gap-y-2 text-xs sm:text-sm text-chrome-light">
                <span className="inline-flex items-center gap-1.5">
                  <Check className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
                  Licensed &amp; Insured
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Check className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
                  Clean Driveway &amp; Workplace Service
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Check className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
                  Flat $35 Basic / $50 Full Service Labor
                </span>
              </div>
            </div>

            {/* Right Prominent Custom Logo Emblem Showcase */}
            <div className="lg:col-span-5 flex justify-center lg:justify-end">
              <BrandLogo
                variant="hero"
                customLogoUrl={siteBranding.logoDataUrl}
                className="w-56 h-56 sm:w-68 sm:h-68 lg:w-76 lg:h-76"
              />
            </div>
          </div>
        </div>
        <div className="chrome-divider relative z-10" />
      </div>

      {/* 3-Step How It Works */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
        <div className="max-w-2xl mb-10">
          <p className="text-crimson font-bold text-xs tracking-wide">3 Simple Steps</p>
          <h2 className="font-slab text-2xl sm:text-3xl font-extrabold text-navy mt-1">
            How Skip The Shop Works
          </h2>
          <p className="text-slate-600 text-sm sm:text-base mt-2">
            From VIN lookup to driveway completion, you review your upfront itemized quote before
            confirming your appointment.
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-6">
          <div className="bg-white rounded-2xl p-6 sm:p-7 chrome-border flex flex-col justify-between">
            <div>
              <span className="font-mono text-sm font-bold text-crimson">01.</span>
              <h3 className="font-slab text-lg font-bold text-navy mt-2">
                Pick Your Slot &amp; Vehicle
              </h3>
              <p className="text-slate-600 text-sm mt-2 leading-relaxed">
                Enter your vehicle (or auto-decode by 17-digit VIN), choose{' '}
                <strong className="text-navy">$50 Full Service</strong> or{' '}
                <strong className="text-navy">$35 Basic Service</strong>, and pick an open hourly
                slot from 8:00 AM – 5:00 PM.
              </p>
            </div>
          </div>

          <div className="bg-white rounded-2xl p-6 sm:p-7 chrome-border flex flex-col justify-between">
            <div>
              <span className="font-mono text-sm font-bold text-crimson">02.</span>
              <h3 className="font-slab text-lg font-bold text-navy mt-2">
                Review Your Itemized Quote
              </h3>
              <p className="text-slate-600 text-sm mt-2 leading-relaxed">
                Review your itemized oil &amp; parts quote in My Account (or via your preferred
                text/email contact)—or supply your own parts and pay flat labor only.
              </p>
            </div>
          </div>

          <div className="bg-white rounded-2xl p-6 sm:p-7 chrome-border flex flex-col justify-between">
            <div>
              <span className="font-mono text-sm font-bold text-crimson">03.</span>
              <h3 className="font-slab text-lg font-bold text-navy mt-2">
                Confirm &amp; Relax Inside
              </h3>
              <p className="text-slate-600 text-sm mt-2 leading-relaxed">
                Approve in one tap to lock your time slot. We use protective mats and catch pans to
                service your vehicle cleanly in your driveway or workplace and haul away used oil
                for recycling.
              </p>
            </div>
          </div>
        </div>

        {/* Bottom Service Area & Book Now Strip */}
        <div className="mt-10 bg-navy text-white rounded-2xl p-6 sm:p-7 shadow-lg border border-slate-700/80 flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div>
            <h3 className="font-slab text-lg sm:text-xl font-bold">
              Ready to skip the shop lobby?
            </h3>
            <p className="text-xs sm:text-sm text-chrome-light mt-1">
              Free mobile dispatch within 5 driving miles of our local hub ($3.00/mi beyond 5
              miles) across a 20-mile drive in Salt Lake Valley &amp; North Utah County.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onSwitchTab('service-area')}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 bg-white/10 hover:bg-white/20 border border-chrome/30 text-white font-semibold text-sm px-5 py-3 rounded-xl transition-colors whitespace-nowrap"
            >
              <MapPin className="w-4 h-4 text-crimson-light" aria-hidden="true" />
              <span>Check Service Area</span>
            </button>
            <button
              type="button"
              onClick={() => onSwitchTab('book-now')}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 bg-crimson hover:bg-crimson-dark text-white font-extrabold text-sm px-6 py-3 rounded-xl shadow transition-colors whitespace-nowrap"
            >
              <span>Book Now</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
