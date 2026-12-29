import { Clock, CreditCard, HelpCircle, Mail, Recycle, ShieldCheck, Wrench } from 'lucide-react';
import type { SiteBranding, TabKey } from '../types/booking';
import { BrandLogo } from './BrandLogo';
import type { NavigateOptions } from './Header';

interface FooterProps {
  siteBranding: SiteBranding;
  onNavigate: (tab: TabKey, options?: NavigateOptions) => void;
}

const PAYMENT_METHODS = [
  'Visa / Mastercard / Amex',
  'Apple Pay',
  'Google Pay',
  'Cash App Pay',
  'Venmo',
  'Zelle',
  'Cash',
] as const;

export function Footer({ siteBranding, onNavigate }: FooterProps) {
  return (
    <footer className="navy-enamel-bar text-chrome-light border-t border-charcoal-border">
      <div className="chrome-divider" />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 lg:gap-10">
          {/* Brand Column with Mounted 3D Chrome Emblem */}
          <div className="md:col-span-5 space-y-4">
            <button
              type="button"
              onClick={() => onNavigate('home', { section: 'overview' })}
              className="flex items-center gap-3.5 text-left group"
            >
              <BrandLogo
                variant="dark-surface"
                customLogoUrl={siteBranding.logoDataUrl}
                className="h-16 w-16 shrink-0 transition-transform duration-150 group-hover:scale-105"
              />
              <div>
                <h3 className="font-slab text-xl font-black text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.6)]">
                  SKIP THE SHOP <span className="text-crimson-light">L.L.C.</span>
                </h3>
                <p className="font-condensed text-xs font-bold uppercase tracking-[0.12em] text-chrome mt-0.5">
                  Mobile Oil Changes · Licensed &amp; Insured
                </p>
              </div>
            </button>

            <p className="text-sm text-chrome-light/85 leading-relaxed max-w-md">
              Professional driveway and workplace oil changes brought right to you across the Salt
              Lake Valley and North Utah County. Zone 1 Core Valley travel is included ($0), Zone 2
              Extended Valley is a flat +$20, and out-of-area cities receive a custom flat quote.
            </p>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="badge-navy-chrome inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px]">
                <Clock className="w-3.5 h-3.5 text-crimson-light" aria-hidden="true" />
                Mon – Sat · 8:00 AM – 5:00 PM
              </span>
              <span className="badge-navy-chrome inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px]">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-300" aria-hidden="true" />
                Factory Warranty Safe
              </span>
              <span className="badge-navy-chrome inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px]">
                <Recycle className="w-3.5 h-3.5 text-emerald-300" aria-hidden="true" />
                EPA Oil Recycling
              </span>
            </div>

            <div className="pt-2">
              <p className="font-condensed text-[11px] font-bold uppercase tracking-[0.14em] text-chrome flex items-center gap-1.5 mb-2">
                <CreditCard className="w-3.5 h-3.5 text-crimson-light" aria-hidden="true" />
                <span>Accepted Payments ($25 Deposit + Balance on Completion)</span>
              </p>
              <div className="flex flex-wrap gap-1.5">
                {PAYMENT_METHODS.map((method) => (
                  <span
                    key={method}
                    className="px-2.5 py-1 rounded-md bg-white/10 border border-white/15 text-[11px] font-semibold text-white/90"
                  >
                    {method}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Services & Quick Links Column */}
          <div className="md:col-span-3 space-y-3">
            <h4 className="font-condensed text-xs font-bold uppercase tracking-[0.16em] text-white">
              Services &amp; Booking
            </h4>
            <ul className="space-y-2 text-sm">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('home', { section: 'overview' })}
                  className="text-chrome-light hover:text-white transition-colors"
                >
                  Home Overview
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('services')}
                  className="text-chrome-light hover:text-white transition-colors"
                >
                  Services &amp; Pricing
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('service-area')}
                  className="text-chrome-light hover:text-white transition-colors"
                >
                  Serviceable Area
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('book-now', { bookIntent: 'schedule' })}
                  className="text-crimson-light hover:text-white font-bold transition-colors"
                >
                  Book Online →
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('testimonials')}
                  className="text-chrome-light hover:text-white transition-colors"
                >
                  Customer Testimonials
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('account', { accountIntent: 'appointments' })}
                  className="text-chrome-light hover:text-white transition-colors"
                >
                  My Account &amp; Saved Vehicles
                </button>
              </li>
            </ul>
          </div>

          {/* Dedicated Contact & FAQ Column (Exclusively in Footer) */}
          <div className="md:col-span-4 space-y-3">
            <h4 className="font-condensed text-xs font-bold uppercase tracking-[0.16em] text-white">
              Contact &amp; FAQ
            </h4>
            <p className="text-xs text-chrome-light/85 leading-relaxed">
              Have a question about your vehicle, pricing, or service warranty? Explore our team,
              answers, or send us a direct message below.
            </p>
            <div className="grid grid-cols-1 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => onNavigate('meet-mechanic')}
                className="w-full text-left px-4 py-3 rounded-xl btn-chrome-outline flex items-center gap-3 group"
              >
                <Wrench
                  className="w-4 h-4 text-crimson-light shrink-0 group-hover:scale-110 transition-transform"
                  aria-hidden="true"
                />
                <div>
                  <span className="block text-sm font-bold text-white">Meet the Mechanic</span>
                  <span className="block text-xs text-chrome-light/80">
                    Bio, certifications &amp; 50,000+ oil changes
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('faq')}
                className="w-full text-left px-4 py-3 rounded-xl btn-chrome-outline flex items-center gap-3 group"
              >
                <HelpCircle
                  className="w-4 h-4 text-crimson-light shrink-0 group-hover:scale-110 transition-transform"
                  aria-hidden="true"
                />
                <div>
                  <span className="block text-sm font-bold text-white">FAQ</span>
                  <span className="block text-xs text-chrome-light/80">
                    Services, upfront pricing &amp; workmanship warranty
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('contact')}
                className="w-full text-left px-4 py-3 rounded-xl btn-enamel-red flex items-center gap-3"
              >
                <Mail className="w-4 h-4 text-white shrink-0" aria-hidden="true" />
                <div>
                  <span className="block text-sm font-extrabold text-white">Contact Form</span>
                  <span className="block text-xs text-red-100">
                    Send an email inquiry — fast local response
                  </span>
                </div>
              </button>
            </div>
          </div>
        </div>

        <div className="mt-10 pt-6 border-t border-chrome/25 flex flex-col md:flex-row items-center justify-between gap-3 text-xs text-chrome-light/80 text-center md:text-left">
          <p>&copy; {new Date().getFullYear()} Skip The Shop L.L.C. All rights reserved.</p>
          <p>Mobile Automotive Oil &amp; Maintenance Service · Northern Utah</p>
          <p>
            Built and maintained by{' '}
            <a
              href="https://aubaindesign.com"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-white hover:text-crimson-light underline underline-offset-4 decoration-chrome/50 hover:decoration-crimson-light transition-colors"
            >
              Aubain Design and Digital
            </a>
          </p>
        </div>
      </div>
    </footer>
  );
}
