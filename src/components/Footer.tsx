import { HelpCircle, Mail, ShieldCheck, Wrench } from 'lucide-react';
import type { SiteBranding, TabKey } from '../types/booking';
import { MAX_STANDARD_RADIUS_MILES, FREE_TRAVEL_RADIUS_MILES } from '../utils/travelFeeLogic';
import { BrandLogo } from './BrandLogo';
import type { NavigateOptions } from './Header';

interface FooterProps {
  siteBranding: SiteBranding;
  onNavigate: (tab: TabKey, options?: NavigateOptions) => void;
}

export function Footer({ siteBranding, onNavigate }: FooterProps) {
  return (
    <footer className="bg-charcoal text-slate-300 border-t border-charcoal-border">
      <div className="chrome-divider" />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 lg:gap-10">
          {/* Brand Column */}
          <div className="md:col-span-5 space-y-4">
            <button
              type="button"
              onClick={() => onNavigate('home', { section: 'overview' })}
              className="flex items-center gap-3.5 text-left group"
            >
              <BrandLogo
                variant="dark-surface"
                customLogoUrl={siteBranding.logoDataUrl}
                className="h-14 w-14 shrink-0 transition-transform duration-150 group-hover:scale-105"
              />
              <div>
                <h3 className="font-slab text-xl font-extrabold text-white">
                  SKIP THE SHOP <span className="text-crimson-light">L.L.C.</span>
                </h3>
                <p className="text-xs font-semibold text-slate-400 mt-0.5">
                  Mobile Oil Changes · Licensed &amp; Insured
                </p>
              </div>
            </button>

            <p className="text-sm text-slate-400 leading-relaxed max-w-md">
              Professional driveway and workplace oil changes brought right to you across South,
              Central &amp; West Salt Lake Valley and North Utah County. Free mobile dispatch within{' '}
              {FREE_TRAVEL_RADIUS_MILES} miles and standard service up to{' '}
              {MAX_STANDARD_RADIUS_MILES} driving miles.
            </p>

            <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-slate-400">
              <span className="inline-flex items-center gap-1.5 font-semibold text-slate-300">
                <ShieldCheck className="w-4 h-4 text-crimson-light" aria-hidden="true" />
                Hourly slots 8:00 AM – 5:00 PM
              </span>
            </div>
          </div>

          {/* Services & Quick Links Column */}
          <div className="md:col-span-3 space-y-3">
            <h4 className="font-slab text-xs font-extrabold uppercase tracking-[0.14em] text-white">
              Services &amp; Booking
            </h4>
            <ul className="space-y-2 text-sm">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('home', { section: 'overview' })}
                  className="text-slate-300 hover:text-white transition-colors"
                >
                  Home Overview
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('services')}
                  className="text-slate-300 hover:text-white transition-colors"
                >
                  Services &amp; Pricing
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('service-area')}
                  className="text-slate-300 hover:text-white transition-colors"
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
                  className="text-slate-300 hover:text-white transition-colors"
                >
                  Customer Testimonials
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('account', { accountIntent: 'appointments' })}
                  className="text-slate-300 hover:text-white transition-colors"
                >
                  My Account &amp; Saved Vehicles
                </button>
              </li>
            </ul>
          </div>

          {/* Dedicated Contact & FAQ Column (Exclusively in Footer) */}
          <div className="md:col-span-4 space-y-3">
            <h4 className="font-slab text-xs font-extrabold uppercase tracking-[0.14em] text-white">
              Contact &amp; FAQ
            </h4>
            <p className="text-xs text-slate-400 leading-relaxed">
              Have a question about your vehicle, pricing, or service warranty? Explore our team,
              answers, or send us a direct message below.
            </p>
            <div className="grid grid-cols-1 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => onNavigate('meet-mechanic')}
                className="w-full text-left px-4 py-3 rounded-xl bg-charcoal-surface hover:bg-slate-800 border border-charcoal-border transition-colors flex items-center gap-3 group"
              >
                <Wrench
                  className="w-4 h-4 text-crimson-light shrink-0 group-hover:scale-110 transition-transform"
                  aria-hidden="true"
                />
                <div>
                  <span className="block text-sm font-bold text-white">Meet the Mechanic</span>
                  <span className="block text-xs text-slate-400">
                    Bio, certifications &amp; 50,000+ oil changes
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('faq')}
                className="w-full text-left px-4 py-3 rounded-xl bg-charcoal-surface hover:bg-slate-800 border border-charcoal-border transition-colors flex items-center gap-3 group"
              >
                <HelpCircle
                  className="w-4 h-4 text-crimson-light shrink-0 group-hover:scale-110 transition-transform"
                  aria-hidden="true"
                />
                <div>
                  <span className="block text-sm font-bold text-white">FAQ</span>
                  <span className="block text-xs text-slate-400">
                    Services, upfront pricing &amp; workmanship warranty
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('contact')}
                className="w-full text-left px-4 py-3 rounded-xl bg-crimson hover:bg-crimson-dark text-white transition-colors flex items-center gap-3 shadow-md"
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

        <div className="mt-10 pt-6 border-t border-charcoal-border flex flex-col md:flex-row items-center justify-between gap-3 text-xs text-slate-400 text-center md:text-left">
          <p>&copy; {new Date().getFullYear()} Skip The Shop L.L.C. All rights reserved.</p>
          <p>Mobile Automotive Oil &amp; Maintenance Service · Northern Utah</p>
          <p>
            Built and maintained by{' '}
            <a
              href="https://aubaindesign.com"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-slate-200 hover:text-crimson-light underline underline-offset-4 decoration-slate-600 hover:decoration-crimson-light transition-colors"
            >
              Aubain Design and Digital
            </a>
          </p>
        </div>
      </div>
    </footer>
  );
}
