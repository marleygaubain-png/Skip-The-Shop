import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Clock,
  FileText,
  MapPin,
  Recycle,
  ShieldCheck,
} from 'lucide-react';
import type { PackageName, TabKey } from '../types/booking';
import { TRAVEL_ZONES } from '../config/siteConfig';

interface PackagesTabProps {
  onSelectPackage: (pkg: PackageName) => void;
  onSwitchTab: (tab: TabKey) => void;
}

const FULL_SERVICE_ITEMS = [
  { text: 'Driveway oil & filter change labor & travel', highlight: false },
  { text: 'Coolant/Antifreeze top off up to 1/2 gallon', highlight: false },
  { text: 'Transmission fluid top off up to 1 qt. if equipped with dipstick', highlight: false },
  {
    text: 'Power steering fluid top off (if equipped with hydraulic power steering)',
    highlight: false,
  },
  { text: 'Wiper fluid top off up to 1 gallon', highlight: false },
  {
    text: 'Differential/Transfer Case fluid top offs up to 1 qt. per if accessible',
    highlight: false,
  },
  { text: 'Tire pressure adjustments', highlight: false },
  { text: 'Battery check', highlight: false },
  {
    text: 'Free installation labor on engine air filter replacement (parts not included)',
    highlight: true,
  },
  {
    text: 'Free installation labor on wiper blade replacement (parts not included)',
    highlight: true,
  },
];

const BASIC_SERVICE_ITEMS = [
  {
    text: 'Driveway oil & filter change labor & travel (thorough cleanup & used oil hauled away)',
    highlight: false,
  },
  { text: 'Tire pressure adjustments', highlight: false },
  { text: 'Battery check', highlight: false },
  {
    text: 'Free installation labor on engine air filter replacement (parts not included)',
    highlight: true,
  },
  {
    text: 'Free installation labor on wiper blade replacement (parts not included)',
    highlight: true,
  },
];

export function PackagesTab({ onSelectPackage, onSwitchTab }: PackagesTabProps) {
  return (
    <section
      aria-label="Driveway Service Packages"
      className="tab-panel-active py-10 sm:py-14 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto"
    >
      <div className="text-center max-w-3xl mx-auto mb-10">
        <p className="font-condensed uppercase text-crimson font-bold text-xs sm:text-sm tracking-[0.18em]">
          Transparent Flat-Rate Labor &amp; Flat Service Zone Travel
        </p>
        <h2 className="font-slab text-3xl sm:text-4xl font-extrabold heading-embossed-navy mt-1.5 text-balance">
          Driveway Service Packages
        </h2>
        <p className="text-slate-600 mt-3 text-base leading-relaxed">
          Upfront, transparent pricing with zero per-mile surprises. Mobile travel is{' '}
          <strong className="text-navy">included ($0) in Zone 1 Core Valley</strong>, a flat{' '}
          <strong className="text-navy">+$20 in Zone 2 Extended Valley</strong>, or a custom flat
          quote for Zone 3 out-of-area cities. Oil, filter, and any requested add-on parts are
          quoted upfront for your vehicle—or provide your own parts and pay{' '}
          <strong className="text-navy">ONLY</strong> the flat $35 or $50 package labor plus any
          flat zone travel fee.
        </p>
      </div>

      {/* Pricing & Quote Workflow Callout */}
      <div className="card-navy-enamel text-white rounded-2xl p-6 mb-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="max-w-3xl">
          <h3 className="font-slab text-base sm:text-lg font-bold text-white">
            How Our Pricing &amp; Quote Approval Works
          </h3>
          <p className="text-xs sm:text-sm text-chrome-light mt-1 leading-relaxed">
            Choose <strong className="text-white">Full Service ($50.00)</strong> or{' '}
            <strong className="text-white">Basic Service ($35.00)</strong> with{' '}
            <strong className="text-white">$0 travel in Zone 1 Core Valley</strong> and a{' '}
            <strong className="text-white">+$20 flat fee in Zone 2 Extended Valley</strong>. Engine
            air filter and wiper blade installs are available as{' '}
            <strong className="text-white">$0-labor add-ons</strong> when booking either of our 2
            main packages. It&apos;s <strong className="text-white">$0 due today</strong> to request
            an estimate — once you approve your itemized quote, a{' '}
            <strong className="text-white">$25.00 slot deposit</strong> (credited 100% toward your
            total) locks in your arrival window.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onSwitchTab('book-now')}
          className="btn-enamel-red w-full md:w-auto inline-flex items-center justify-center gap-2 whitespace-nowrap font-bold text-sm px-5 py-3 rounded-xl shrink-0"
        >
          <span>Request Estimate</span>
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      <div className="grid lg:grid-cols-2 gap-8 items-stretch">
        {/* Full Service Package */}
        <article className="card-chrome-enamel-featured rounded-2xl p-6 sm:p-8 flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-baseline justify-between gap-2 pb-5 border-b border-slate-200">
              <div>
                <p className="font-condensed uppercase tracking-[0.16em] text-xs font-bold text-crimson">
                  Most Popular · ~35–45 Min Service
                </p>
                <h3 className="font-slab text-2xl font-extrabold text-navy mt-1">
                  Full Service Package
                </h3>
                <p className="text-xs sm:text-sm text-slate-500 mt-1">
                  + Oil, filter &amp; requested add-on parts (or provide your own parts &amp; pay
                  $50.00 flat labor)
                </p>
              </div>
              <div className="text-right shrink-0">
                <span className="font-slab font-black text-navy text-3xl tabular-nums">
                  $50.00
                </span>
                <span className="block font-condensed uppercase tracking-wider text-xs font-bold text-crimson">
                  Labor · Zone 1 Travel $0
                </span>
              </div>
            </div>

            <div className="mt-5">
              <p className="text-xs font-bold text-navy mb-3">What is included:</p>
              <ul className="space-y-2.5 text-sm text-slate-700">
                {FULL_SERVICE_ITEMS.map((item) => (
                  <li
                    key={item.text}
                    className={`flex items-start gap-2.5 ${
                      item.highlight
                        ? 'bg-emerald-50 border border-emerald-200 rounded-xl p-2.5 text-emerald-950 font-semibold'
                        : ''
                    }`}
                  >
                    <CheckCircle2
                      className={`w-4 h-4 shrink-0 mt-0.5 ${
                        item.highlight ? 'text-emerald-600' : 'text-crimson'
                      }`}
                      aria-hidden="true"
                    />
                    <span>{item.text}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onSelectPackage('Full Service Package')}
            className="btn-enamel-red mt-7 w-full font-bold text-base py-3.5 rounded-xl"
          >
            Select &amp; Book Full Service ($50)
          </button>
        </article>

        {/* Basic Service */}
        <article className="card-chrome-enamel rounded-2xl p-6 sm:p-8 flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-baseline justify-between gap-2 pb-5 border-b border-slate-200">
              <div>
                <p className="font-condensed uppercase tracking-[0.16em] text-xs font-bold text-slate-500">
                  Quick &amp; Essential · ~30–35 Min Service
                </p>
                <h3 className="font-slab text-2xl font-extrabold text-navy mt-1">Basic Service</h3>
                <p className="text-xs sm:text-sm text-slate-500 mt-1">
                  + Oil, filter &amp; requested add-on parts (or provide your own parts &amp; pay
                  $35.00 flat labor)
                </p>
              </div>
              <div className="text-right shrink-0">
                <span className="font-slab font-black text-navy text-3xl tabular-nums">
                  $35.00
                </span>
                <span className="block font-condensed uppercase tracking-wider text-xs font-bold text-slate-500">
                  Labor · Zone 1 Travel $0
                </span>
              </div>
            </div>

            <div className="mt-5">
              <p className="text-xs font-bold text-navy mb-3">What is included:</p>
              <ul className="space-y-3 text-sm text-slate-700">
                {BASIC_SERVICE_ITEMS.map((item) => (
                  <li
                    key={item.text}
                    className={`flex items-start gap-2.5 ${
                      item.highlight
                        ? 'bg-emerald-50 border border-emerald-200 rounded-xl p-2.5 text-emerald-950 font-semibold'
                        : ''
                    }`}
                  >
                    <CheckCircle2
                      className={`w-4 h-4 shrink-0 mt-0.5 ${
                        item.highlight ? 'text-emerald-600' : 'text-navy'
                      }`}
                      aria-hidden="true"
                    />
                    <span>{item.text}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onSelectPackage('Basic Service')}
            className="btn-enamel-navy mt-7 w-full font-bold text-base py-3.5 rounded-xl"
          >
            Select &amp; Book Basic Service ($35)
          </button>
        </article>
      </div>

      {/* Included Standard on Every Visit + Oil & Multi-Car Transparency */}
      <div className="mt-8 grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="card-chrome-enamel p-4 sm:p-5 space-y-1.5">
          <div className="flex items-center gap-2 text-navy font-extrabold text-sm">
            <ShieldCheck className="w-4 h-4 text-crimson shrink-0" aria-hidden="true" />
            <span>Factory Warranty Safe</span>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Magnuson-Moss Warranty Act compliant using API SP / ILSAC GF-6A / OEM-spec full
            synthetic, high-mileage, or diesel oils.
          </p>
        </div>

        <div className="card-chrome-enamel p-4 sm:p-5 space-y-1.5">
          <div className="flex items-center gap-2 text-navy font-extrabold text-sm">
            <FileText className="w-4 h-4 text-crimson shrink-0" aria-hidden="true" />
            <span>Digital PDF Service Records</span>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Every completed oil change includes a downloadable itemized invoice with VIN, mileage,
            oil viscosity, and filter part brand.
          </p>
        </div>

        <div className="card-chrome-enamel p-4 sm:p-5 space-y-1.5">
          <div className="flex items-center gap-2 text-navy font-extrabold text-sm">
            <Building2 className="w-4 h-4 text-navy shrink-0" aria-hidden="true" />
            <span>Multi-Car &amp; Fleet Savings</span>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Servicing 2+ household cars or small-business vans at the same address? Pay{' '}
            <strong>one</strong> flat zone travel fee and earn 1 Rewards stamp per vehicle.
          </p>
        </div>

        <div className="card-chrome-enamel p-4 sm:p-5 space-y-1.5">
          <div className="flex items-center gap-2 text-navy font-extrabold text-sm">
            <Recycle className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
            <span>Zero-Mess &amp; EPA Recycled</span>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Heavy-duty driveway spill mats, torqued drain plug + fresh washer, oil-life monitor
            reset, and 100% used oil &amp; filter haul-away.
          </p>
        </div>
      </div>

      {/* Service Time & Scope Note */}
      <div className="mt-4 rounded-2xl bg-offwhite border border-chrome px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-700">
        <div className="flex items-center gap-2">
          <Clock className="w-4 h-4 text-crimson shrink-0" aria-hidden="true" />
          <span>
            <strong>Average visit time: 30–45 minutes</strong> (contactless key drop welcome).
            Parts pricing varies by engine oil capacity (e.g., 4–5 qt sedan vs. 8–10 qt truck/Euro
            engine) and is always sent for your approval first.
          </span>
        </div>
      </div>

      {/* Flat Service Zones Quick Reference */}
      <div className="mt-8 card-chrome-enamel rounded-2xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4 pb-3 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <MapPin className="w-5 h-5 text-crimson shrink-0" aria-hidden="true" />
            <h3 className="font-slab text-lg font-extrabold text-navy">
              Flat Service Zone Travel Pricing
            </h3>
          </div>
          <button
            type="button"
            onClick={() => onSwitchTab('service-area')}
            className="text-xs sm:text-sm font-bold text-crimson hover:underline inline-flex items-center gap-1"
          >
            <span>Check Your City / ZIP</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
        <div className="grid md:grid-cols-3 gap-4">
          {TRAVEL_ZONES.map((zone) => (
            <div
              key={zone.id}
              className="rounded-xl border border-slate-200 bg-offwhite p-4 space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-slab font-extrabold text-sm text-navy">
                  {zone.shortName}
                </span>
                <span
                  className={`text-xs font-extrabold ${
                    zone.id === 'zone-1'
                      ? 'text-emerald-700'
                      : zone.id === 'zone-2'
                        ? 'text-crimson'
                        : 'text-amber-800'
                  }`}
                >
                  {zone.badgeLabel}
                </span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                {zone.cities.join(', ')}
                {zone.extraCitiesNote ? ` — ${zone.extraCitiesNote}` : ''}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
