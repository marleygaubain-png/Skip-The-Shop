import { useState, type FormEvent } from 'react';
import { AlertCircle, ArrowRight, CheckCircle2, MapPin } from 'lucide-react';
import type { ServiceRadiusResult } from '../types/booking';
import { TRAVEL_ZONES } from '../config/siteConfig';
import { verifyServiceRadius } from '../utils/serviceRadius';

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
        error: 'Enter your city name or 5-digit Utah ZIP code above to see your flat service zone.',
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
      aria-label="Flat Service Zones and Coverage Cities"
      className="tab-panel-active py-10 sm:py-14 px-4 sm:px-6 lg:px-8 hero-bg text-white min-h-[calc(100vh-14rem)]"
    >
      <div className="max-w-7xl mx-auto">
        <div className="text-center max-w-3xl mx-auto mb-10">
          <p className="font-condensed uppercase tracking-[0.16em] inline-flex items-center gap-1.5 text-crimson-light text-xs sm:text-sm font-bold">
            <MapPin className="w-4 h-4" aria-hidden="true" />
            <span>Simple City-Based Flat Service Zones · Based in Herriman, UT</span>
          </p>
          <h2 className="font-slab text-3xl sm:text-4xl font-extrabold text-white mt-2 text-balance">
            Where We Roll: Transparent Flat Service Zones
          </h2>
          <p className="text-chrome-light mt-3 text-sm sm:text-base leading-relaxed">
            No confusing per-mile math or surprise surcharges. We group mobile oil changes into
            three clean service zones across the Salt Lake Valley and Utah County:{' '}
            <strong className="text-emerald-300">Zone 1 Core Valley ($0 included)</strong>,{' '}
            <strong className="text-white">Zone 2 Extended Valley (+$20 flat)</strong>, and{' '}
            <strong className="text-amber-300">Zone 3 Out-of-Area (Custom Flat Quote)</strong>.
          </p>
        </div>

        {/* Instant City / ZIP Service Zone Checker */}
        <div className="max-w-3xl mx-auto card-chrome-enamel text-slate-800 rounded-2xl p-5 sm:p-6 mb-10">
          <form onSubmit={handleCheck}>
            <label
              htmlFor="quickRadiusInput"
              className="block font-slab font-bold text-navy text-sm sm:text-base mb-2.5"
            >
              Check Your City or ZIP Code
            </label>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                id="quickRadiusInput"
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Enter your city or 5-digit ZIP (e.g. Herriman, Salt Lake City, Park City, or 84095)"
                className="flex-1 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm focus:border-navy focus:ring-2 focus:ring-navy/20 outline-none"
              />
              <button
                type="submit"
                disabled={checking}
                className="btn-enamel-red disabled:opacity-60 font-bold text-sm px-6 py-3 rounded-xl whitespace-nowrap"
              >
                {checking ? 'Checking...' : 'Check My Service Zone'}
              </button>
            </div>
            <p className="text-[11px] text-slate-500 mt-2">
              Your exact flat travel tier is matched automatically by city or ZIP—and always shown
              upfront before you confirm your quote.
            </p>
          </form>

          {result && (
            <div className="mt-4" role="status" aria-live="polite" data-testid="service-zone-check-result">
              {!result.resolved ? (
                <div className="rounded-xl p-3.5 text-xs sm:text-sm bg-amber-50 border border-amber-300 text-amber-950 font-medium">
                  {result.error}
                </div>
              ) : result.zoneId === 'zone-1' ? (
                <div className="rounded-xl p-4 text-xs sm:text-sm bg-emerald-50 border border-emerald-400 text-emerald-950 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <CheckCircle2
                      className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <div>
                      <p className="font-bold text-emerald-900">
                        {result.zoneName}
                      </p>
                      <p className="text-xs text-emerald-800 mt-0.5">
                        Matched: <strong>{result.matchedLabel}</strong> —{' '}
                        <strong>{result.estimateLineText}</strong>.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onBookWithAddress(query.trim() || result.matchedLabel || '')}
                    className="inline-flex items-center justify-center gap-1.5 bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs px-4 py-2.5 rounded-lg shadow whitespace-nowrap transition-colors shrink-0"
                  >
                    <span>Book This Area</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              ) : result.zoneId === 'zone-2' ? (
                <div className="rounded-xl p-4 text-xs sm:text-sm bg-blue-50 border border-navy/30 text-navy flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <MapPin className="w-5 h-5 text-navy shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                      <p className="font-bold text-navy">{result.zoneName}</p>
                      <p className="text-xs text-slate-700 mt-0.5">
                        Matched: <strong>{result.matchedLabel}</strong> —{' '}
                        <strong className="text-crimson">{result.estimateLineText}</strong>.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onBookWithAddress(query.trim() || result.matchedLabel || '')}
                    className="inline-flex items-center justify-center gap-1.5 bg-navy hover:bg-navy-light text-white font-bold text-xs px-4 py-2.5 rounded-lg shadow whitespace-nowrap transition-colors shrink-0"
                  >
                    <span>Book This Area</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              ) : (
                <div className="rounded-xl p-4 text-xs sm:text-sm bg-amber-50 border border-amber-400 text-amber-950 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <AlertCircle
                      className="w-5 h-5 text-amber-700 shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <div className="space-y-0.5">
                      <p className="font-slab font-extrabold text-amber-950 text-sm">
                        {result.zoneName}
                      </p>
                      <p className="text-xs text-amber-900 leading-relaxed">
                        Matched: <strong>{result.matchedLabel}</strong> —{' '}
                        <strong>{result.estimateLineText}</strong>.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onBookWithAddress(query.trim() || result.matchedLabel || '')}
                    className="inline-flex items-center justify-center gap-1.5 bg-navy hover:bg-navy-light text-white font-bold text-xs px-4 py-2.5 rounded-lg shadow whitespace-nowrap transition-colors shrink-0"
                  >
                    <span>Request Custom Quote</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* 3 Clean Flat Service Zone Cards */}
        <div className="grid md:grid-cols-3 gap-6" data-testid="service-zones-grid">
          {TRAVEL_ZONES.map((zone) => {
            const isZone1 = zone.id === 'zone-1';
            const isZone2 = zone.id === 'zone-2';
            return (
              <article
                key={zone.id}
                data-testid={`service-zone-card-${zone.id}`}
                className={`card-navy-enamel rounded-2xl p-6 flex flex-col justify-between ${
                  isZone1 ? 'ring-1 ring-emerald-400/50' : ''
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3 mb-3 pb-3 border-b border-slate-700">
                    <div>
                      <p
                        className={`font-condensed uppercase tracking-[0.14em] text-xs font-bold ${
                          isZone1
                            ? 'text-emerald-300'
                            : isZone2
                              ? 'text-crimson-light'
                              : 'text-amber-300'
                        }`}
                      >
                        Tier {zone.tierNumber} · {zone.badgeLabel}
                      </p>
                      <h3 className="font-slab font-extrabold text-lg text-white mt-1 leading-snug">
                        {zone.name}
                      </h3>
                    </div>
                  </div>

                  <p className="text-xs font-bold text-chrome-light bg-white/5 border border-white/10 rounded-xl px-3 py-2 mb-4">
                    {zone.feeLabel}
                  </p>

                  <ul className="grid grid-cols-2 gap-x-3 gap-y-2 text-sm text-chrome-light">
                    {zone.cities.map((city) => (
                      <li key={city} className="leading-snug flex items-center gap-1.5">
                        <span
                          className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                            isZone1
                              ? 'bg-emerald-400'
                              : isZone2
                                ? 'bg-crimson-light'
                                : 'bg-amber-300'
                          }`}
                          aria-hidden="true"
                        />
                        <span>{city}</span>
                      </li>
                    ))}
                  </ul>

                  {zone.extraCitiesNote && (
                    <p className="mt-4 pt-3 border-t border-slate-700/80 text-xs text-chrome leading-relaxed">
                      <strong className="text-amber-300 block mb-0.5">Additional Areas:</strong>
                      {zone.extraCitiesNote}
                    </p>
                  )}
                </div>

                <div className="mt-5 pt-4 border-t border-slate-700/70">
                  <button
                    type="button"
                    onClick={() => onBookWithAddress(zone.cities[0] || '')}
                    className={`w-full inline-flex items-center justify-center gap-1.5 font-bold text-xs sm:text-sm px-4 py-2.5 rounded-xl transition-colors ${
                      isZone1
                        ? 'btn-enamel-red'
                        : 'btn-chrome-outline'
                    }`}
                  >
                    <span>
                      {isZone1
                        ? 'Book Zone 1 ($0 Travel)'
                        : isZone2
                          ? 'Book Zone 2 (+$20 Flat)'
                          : 'Request Zone 3 Quote'}
                    </span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>

        {/* Driveway, Apartment & Workplace Parking Guide */}
        <div className="mt-10 rounded-2xl bg-navy-dark/70 border border-chrome/30 p-6 sm:p-7">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 mb-5 border-b border-white/10">
            <div>
              <p className="font-condensed text-xs font-bold uppercase tracking-[0.16em] text-crimson-light">
                Where We Can Safely Service Your Vehicle
              </p>
              <h3 className="font-slab text-xl font-black text-white mt-0.5">
                Driveway, Apartment &amp; Workplace Parking Guide
              </h3>
            </div>
            <span className="badge-navy-chrome px-3 py-1 rounded-full text-[11px] self-start sm:self-auto">
              Mon – Sat · 8:00 AM – 5:00 PM
            </span>
          </div>

          <div className="grid md:grid-cols-3 gap-6 text-xs text-chrome-light leading-relaxed">
            <div className="space-y-1.5">
              <p className="font-bold text-white text-sm">Home Driveways &amp; Garages</p>
              <p>
                A level paved, concrete, or compacted gravel driveway with roughly{' '}
                <strong className="text-white">3 feet of front clearance</strong> is all we need.
                For safety, we cannot perform oil changes on public streets, narrow curbsides, or
                steeply sloped driveways.
              </p>
            </div>
            <div className="space-y-1.5">
              <p className="font-bold text-white text-sm">Workplaces, Offices &amp; Apartments</p>
              <p>
                Private employer parking lots and apartment complexes that permit mobile maintenance
                work great. Use <strong className="text-white">contactless key drop</strong> while
                you stay at your desk — we message you on arrival and when finished.
              </p>
            </div>
            <div className="space-y-1.5">
              <p className="font-bold text-white text-sm">
                Multi-Car &amp; Weather Rescheduling
              </p>
              <p>
                Booking 2+ vehicles at the same home or office? Pay{' '}
                <strong className="text-white">only one flat zone travel fee</strong> for the whole
                stop. If Utah snow, ice, or lightning hits, we reschedule free and transfer your $25
                deposit automatically.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
