import { useState, type FormEvent } from 'react';
import { AlertCircle, ArrowRight, CheckCircle2, MapPin } from 'lucide-react';
import type { ServiceRadiusResult } from '../types/booking';
import {
  BUSINESS_PHONE_DISPLAY,
  BUSINESS_PHONE_HREF,
  SERVICE_AREA_REGIONS,
} from '../utils/constants';
import { verifyServiceRadius } from '../utils/serviceRadius';
import {
  FREE_TRAVEL_RADIUS_MILES,
  getInitialEstimateTravelDisplay,
  TRAVEL_RATE_PER_MILE,
} from '../utils/travelFeeLogic';

interface ServiceAreaTabProps {
  onBookWithAddress: (address: string) => void;
}

export function ServiceAreaTab({ onBookWithAddress }: ServiceAreaTabProps) {
  const [query, setQuery] = useState('');
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<ServiceRadiusResult | null>(null);

  const handleCheck = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) {
      setResult({
        resolved: false,
        error: 'Enter an address, city, or 5-digit ZIP code above to check our 20-mile driving distance.',
      });
      return;
    }
    setChecking(true);
    const res = await verifyServiceRadius(trimmed);
    setResult(res);
    setChecking(false);
  };

  return (
    <section
      aria-label="20-Mile Mobile Driving Area"
      className="tab-panel-active py-10 sm:py-14 px-4 sm:px-6 lg:px-8 bg-navy text-white min-h-[calc(100vh-14rem)]"
    >
      <div className="max-w-7xl mx-auto">
        <div className="text-center max-w-3xl mx-auto mb-10">
          <p className="inline-flex items-center gap-1.5 text-crimson-light text-xs font-bold tracking-wide">
            <MapPin className="w-4 h-4" aria-hidden="true" />
            <span>20-Mile One-Way Driving Distance (Not a Straight-Line Circle)</span>
          </p>
          <h2 className="font-slab text-3xl sm:text-4xl font-extrabold text-white mt-2 text-balance">
            Where We Roll: Towns Within a 20-Mile Drive
          </h2>
          <p className="text-chrome-light mt-3 text-sm sm:text-base leading-relaxed">
            We provide driveway &amp; workplace mobile oil changes across{' '}
            <strong className="text-white">
              South, Central &amp; West Salt Lake Valley and North Utah County
            </strong>
            . Dispatch is <strong className="text-emerald-300">FREE within {FREE_TRAVEL_RADIUS_MILES} driving miles</strong>{' '}
            of our local hub and <strong className="text-white">${TRAVEL_RATE_PER_MILE.toFixed(2)}/mile</strong>{' '}
            beyond {FREE_TRAVEL_RADIUS_MILES} miles within our standard 20-mile road driving area.
          </p>
        </div>

        {/* Instant ZIP / City / Address Checker */}
        <div className="max-w-3xl mx-auto bg-white text-slate-800 rounded-2xl p-5 sm:p-6 shadow-2xl mb-10 border border-chrome">
          <form onSubmit={handleCheck}>
            <label
              htmlFor="quickRadiusInput"
              className="block font-slab font-bold text-navy text-sm sm:text-base mb-2.5"
            >
              Check My ZIP / City (5-Mi Free Local Zone · 20-Mi Standard Drive)
            </label>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                id="quickRadiusInput"
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Enter street address, city, or 5-digit Utah ZIP (e.g. Sandy, UT or 84095)"
                className="flex-1 rounded-xl border border-slate-300 px-4 py-3 text-sm focus:border-navy focus:ring-2 focus:ring-navy/20 outline-none"
              />
              <button
                type="submit"
                disabled={checking}
                className="bg-crimson hover:bg-crimson-dark disabled:opacity-60 text-white font-bold text-sm px-6 py-3 rounded-xl shadow transition-colors whitespace-nowrap"
              >
                {checking ? 'Checking...' : 'Check My ZIP / City'}
              </button>
            </div>
            <p className="text-[11px] text-slate-500 mt-2">
              Distances shown are estimated one-way road miles from our local dispatch area; final
              mileage and availability are confirmed with your quote.
            </p>
          </form>

          {result && (() => {
            const travelDisplay = getInitialEstimateTravelDisplay(
              result.resolved ? (result.distanceMiles ?? null) : null
            );
            return (
              <div className="mt-4" role="status" aria-live="polite">
                {!result.resolved ? (
                  <div className="rounded-xl p-3.5 text-xs sm:text-sm bg-amber-50 border border-amber-300 text-amber-950 font-medium">
                    {result.error}
                  </div>
                ) : result.withinRadius ? (
                  <div className="rounded-xl p-4 text-xs sm:text-sm bg-emerald-50 border border-emerald-400 text-emerald-950 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-2.5">
                      <CheckCircle2
                        className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <div>
                        <p className="font-bold text-emerald-900">
                          You&apos;re Inside Our Standard 20-Mile Driving Area!
                          {travelDisplay.distanceMiles !== null
                            ? ` (Driving distance from local dispatch area: ${travelDisplay.distanceMiles.toFixed(1)} mi)`
                            : ''}
                        </p>
                        <p className="text-xs text-emerald-800 mt-0.5">
                          Matched: <strong>{result.matchedLabel}</strong> —{' '}
                          {travelDisplay.tier === 'local'
                            ? 'Mobile Dispatch & Travel: $0.00 (Included — Within 5-Mile Local Zone).'
                            : `Estimated Travel: ${travelDisplay.amountText} (${travelDisplay.subtext}).`}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onBookWithAddress(query.trim() || result.matchedLabel || '')}
                      className="inline-flex items-center justify-center gap-1.5 bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs px-4 py-2.5 rounded-lg shadow whitespace-nowrap transition-colors"
                    >
                      <span>Book This Area</span>
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ) : result.distanceMiles !== null && result.distanceMiles !== undefined ? (
                  <div className="rounded-xl p-4 text-xs sm:text-sm bg-amber-50 border border-amber-400 text-amber-950 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-2.5">
                      <AlertCircle
                        className="w-5 h-5 text-amber-700 shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <div className="space-y-1">
                        <p className="font-slab font-extrabold text-amber-950 text-sm sm:text-base">
                          Outside Standard 20-Mile Driving Distance (Est. drive from local dispatch
                          area: {result.distanceMiles.toFixed(1)} mi)
                        </p>
                        <p className="text-xs sm:text-sm text-amber-900 leading-relaxed">
                          {travelDisplay.outsideNotice} Estimated extended travel:{' '}
                          <strong>{travelDisplay.amountText}</strong> ({travelDisplay.subtext}).
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onBookWithAddress(query.trim() || result.matchedLabel || '')}
                      className="inline-flex items-center justify-center gap-1.5 bg-navy hover:bg-navy-light text-white font-bold text-xs px-4 py-2.5 rounded-lg shadow whitespace-nowrap transition-colors shrink-0"
                    >
                      <span>Request Extended Quote</span>
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ) : (
                  <div className="rounded-xl p-4 text-xs sm:text-sm bg-red-50 border border-crimson text-slate-800 flex items-start gap-3">
                    <AlertCircle
                      className="w-5 h-5 text-crimson shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <div className="space-y-1">
                      <p className="font-slab font-extrabold text-crimson text-sm sm:text-base">
                        Outside Our Utah Service Territory
                      </p>
                      <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                        Your location ({result.matchedLabel}) is outside our current service
                        territory. Commute into South/Central/West Salt Lake Valley or North Utah
                        County? We can service your vehicle right at your workplace. Call/Text{' '}
                        <a href={BUSINESS_PHONE_HREF} className="font-bold text-crimson underline">
                          {BUSINESS_PHONE_DISPLAY}
                        </a>
                        .
                      </p>
                    </div>
                  </div>
                )}
              </div>
            );
          })()}
        </div>

        {/* Serviceable City Regions */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {SERVICE_AREA_REGIONS.map((region) => (
            <div
              key={region.title}
              className="bg-navy-dark/80 border border-slate-600/80 rounded-2xl p-5 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-baseline justify-between gap-2 mb-3 pb-2.5 border-b border-slate-700">
                  <h3 className="font-slab font-extrabold text-base text-white">{region.title}</h3>
                  <span className="text-xs font-semibold text-emerald-300 tabular-nums">
                    {region.rangeLabel}
                  </span>
                </div>
                <ul className="space-y-1.5 text-sm text-chrome-light">
                  {region.cities.map((city) => (
                    <li key={city} className="leading-snug">
                      {city}
                    </li>
                  ))}
                </ul>
              </div>
              {'outsideNote' in region && region.outsideNote && (
                <div className="mt-4 pt-3 border-t border-slate-700/80 text-xs text-chrome leading-relaxed">
                  <strong className="text-crimson-light block mb-0.5">
                    Outside Standard 20-Mi Drive:
                  </strong>
                  {region.outsideNote}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
