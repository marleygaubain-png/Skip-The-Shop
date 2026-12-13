import { Phone } from 'lucide-react';
import type { SiteBranding, TabKey } from '../types/booking';
import {
  BUSINESS_PHONE_DISPLAY,
  BUSINESS_PHONE_HREF,
} from '../utils/constants';
import { BrandLogo } from './BrandLogo';

interface FooterProps {
  siteBranding: SiteBranding;
  onSwitchTab: (tab: TabKey) => void;
}

export function Footer({ siteBranding, onSwitchTab }: FooterProps) {
  return (
    <footer className="bg-navy-dark text-chrome-light border-t border-slate-700/80">
      <div className="chrome-divider" />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-9">
        <div className="grid md:grid-cols-3 gap-6 items-center text-center md:text-left">
          <div className="flex flex-col md:flex-row items-center gap-4">
            <BrandLogo
              variant="dark-surface"
              customLogoUrl={siteBranding.logoDataUrl}
              className="h-16 w-16 shrink-0"
            />
            <div>
              <h3 className="font-slab text-lg font-extrabold text-white">
                SKIP THE SHOP <span className="text-crimson-light">L.L.C.</span>
              </h3>
              <p className="text-xs text-chrome mt-0.5">
                Mobile Oil Changes · Licensed &amp; Insured
              </p>
              <p className="text-xs text-slate-400 mt-0.5">
                Hourly driveway &amp; workplace slots 8:00 AM – 5:00 PM
              </p>
            </div>
          </div>

          <div className="flex items-center justify-center">
            <a
              href={BUSINESS_PHONE_HREF}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-crimson hover:bg-crimson-dark text-white font-bold text-sm px-6 py-3 rounded-xl shadow transition-colors tabular-nums"
            >
              <Phone className="w-4 h-4" aria-hidden="true" />
              <span>Call/Text: {BUSINESS_PHONE_DISPLAY}</span>
            </a>
          </div>

          <div className="md:text-right space-y-2.5">
            <div className="flex flex-wrap justify-center md:justify-end gap-x-4 gap-y-1.5 text-xs font-semibold text-chrome">
              <button
                type="button"
                onClick={() => onSwitchTab('how-it-works')}
                className="hover:text-white transition-colors"
              >
                How It Works
              </button>
              <button
                type="button"
                onClick={() => onSwitchTab('book-now')}
                className="text-crimson-light hover:text-white font-bold transition-colors"
              >
                Book Now
              </button>
              <button
                type="button"
                onClick={() => onSwitchTab('services')}
                className="hover:text-white transition-colors"
              >
                Packages
              </button>
              <button
                type="button"
                onClick={() => onSwitchTab('service-area')}
                className="hover:text-white transition-colors"
              >
                Service Area
              </button>
              <button
                type="button"
                onClick={() => onSwitchTab('meet-mechanic')}
                className="hover:text-white transition-colors"
              >
                Meet Your Mechanic
              </button>
              <button
                type="button"
                onClick={() => onSwitchTab('appointments')}
                className="hover:text-white transition-colors"
              >
                My Appointments
              </button>
              <button
                type="button"
                onClick={() => onSwitchTab('loyalty')}
                className="text-amber-300 hover:text-white font-bold transition-colors"
              >
                Driveway Rewards
              </button>
              <button
                type="button"
                onClick={() => onSwitchTab('faq')}
                className="hover:text-white transition-colors"
              >
                FAQ
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-center md:justify-end gap-3 text-xs text-slate-400">
              <span>&copy; {new Date().getFullYear()} Skip The Shop L.L.C.</span>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
