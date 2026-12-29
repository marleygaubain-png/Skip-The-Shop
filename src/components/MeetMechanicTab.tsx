import { useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2, Mail, MapPin, ShieldCheck, User, Wrench } from 'lucide-react';
import type { SiteBranding, TabKey } from '../types/booking';
import {
  DEFAULT_MECHANIC_BIO,
  DEFAULT_MECHANIC_NAME,
  DEFAULT_MECHANIC_PHOTO_URL,
} from '../utils/constants';
import { splitBioParagraphs } from '../utils/ownerLogic';

interface MeetMechanicTabProps {
  siteBranding: SiteBranding;
  onSwitchTab: (tab: TabKey) => void;
}

export function MeetMechanicTab({ siteBranding, onSwitchTab }: MeetMechanicTabProps) {
  const customPhoto = siteBranding.mechanicPhotoDataUrl?.trim() || '';
  const photoSrc = customPhoto || DEFAULT_MECHANIC_PHOTO_URL;
  const mechanicName = siteBranding.mechanicName?.trim() || DEFAULT_MECHANIC_NAME;
  const bioText = siteBranding.mechanicBio?.trim() || DEFAULT_MECHANIC_BIO;
  const paragraphs = splitBioParagraphs(bioText);

  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [photoSrc]);

  return (
    <section aria-label="Meet Your Mechanic" className="tab-panel-active">
      {/* Subtle Navy Editorial Header Band */}
      <div className="hero-bg text-white border-b border-slate-700/80">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12">
          <p className="font-condensed text-xs sm:text-sm font-bold uppercase tracking-[0.18em] text-crimson-light mb-2.5">
            Meet Your Mechanic
          </p>
          <h1 className="font-slab text-3xl sm:text-4xl lg:text-[2.65rem] font-black tracking-tight text-white text-balance max-w-3xl leading-[1.14]">
            Honest, Convenient Mobile Oil Changes From Someone You Can Trust
          </h1>
          <p className="mt-3 text-sm sm:text-base text-chrome-light max-w-2xl leading-relaxed">
            Skip The Shop L.L.C. is locally owned and operated out of Herriman, Utah—built around
            transparent flat-rate labor, clean driveway service, and respect for your time.
          </p>
        </div>
        <div className="chrome-divider" />
      </div>

      {/* Main Two-Column Editorial Bio Layout */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
        <div className="grid lg:grid-cols-12 gap-8 lg:gap-10 items-start">
          {/* Left Sticky Portrait & Credentials Card */}
          <aside className="lg:col-span-5 lg:sticky lg:top-28">
            <div className="card-chrome-enamel rounded-2xl overflow-hidden">
              <div className="aspect-[3/4] w-full bg-navy-dark relative overflow-hidden">
                {!imgError ? (
                  <img
                    src={photoSrc}
                    alt={`${mechanicName}, Founder and Mobile Mechanic at Skip The Shop L.L.C.`}
                    onError={() => setImgError(true)}
                    className="w-full h-full object-cover object-top"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-b from-navy to-navy-dark text-chrome-light px-6 text-center">
                    <div className="w-20 h-20 rounded-full bg-white/10 border border-white/20 flex items-center justify-center mb-4">
                      <User className="w-10 h-10 text-chrome-light" aria-hidden="true" />
                    </div>
                    <p className="font-slab font-bold text-lg text-white">{mechanicName}</p>
                    <p className="text-xs text-chrome mt-1">Skip The Shop L.L.C.</p>
                  </div>
                )}
              </div>

              <div className="p-6 space-y-5">
                <div>
                  <h2 className="font-slab text-2xl font-black text-navy tracking-tight">
                    {mechanicName}
                  </h2>
                  <p className="text-sm font-bold text-crimson mt-0.5">
                    Founder &amp; Lead Mobile Mechanic
                  </p>
                </div>

                {/* Quiet Unboxed Credentials List */}
                <dl className="divide-y divide-slate-200 border-t border-b border-slate-200 text-sm">
                  <div className="py-3 flex items-start gap-3">
                    <Wrench className="w-4 h-4 text-navy shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                      <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Hands-On Experience
                      </dt>
                      <dd className="font-semibold text-navy mt-0.5 tabular-nums">
                        10+ Years · 50,000+ Oil Changes
                      </dd>
                    </div>
                  </div>
                  <div className="py-3 flex items-start gap-3">
                    <ShieldCheck
                      className="w-4 h-4 text-navy shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <div>
                      <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Background &amp; Credentials
                      </dt>
                      <dd className="font-semibold text-navy mt-0.5">
                        Clearfield Job Corps Graduate · Licensed &amp; Insured
                      </dd>
                    </div>
                  </div>
                  <div className="py-3 flex items-start gap-3">
                    <MapPin className="w-4 h-4 text-navy shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                      <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Home Base &amp; Flat Zones
                      </dt>
                      <dd className="font-semibold text-navy mt-0.5">
                        Herriman, UT · Zone 1 ($0) · Zone 2 (+$20) · Zone 3 Quote
                      </dd>
                    </div>
                  </div>
                  <div className="py-3 flex items-start gap-3">
                    <CheckCircle2
                      className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <div>
                      <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Warranty &amp; Eco Standard
                      </dt>
                      <dd className="font-semibold text-navy mt-0.5">
                        Magnuson-Moss Warranty Safe · 100% EPA Oil Recycling
                      </dd>
                    </div>
                  </div>
                </dl>

                <div className="space-y-2.5">
                  <button
                    type="button"
                    onClick={() => onSwitchTab('book-now')}
                    className="btn-enamel-red w-full inline-flex items-center justify-center gap-2 font-extrabold text-sm px-5 py-3.5 rounded-xl"
                  >
                    <span>Book Your Mobile Oil Change</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onSwitchTab('contact')}
                    className="btn-chrome-light w-full inline-flex items-center justify-center gap-2 font-bold text-sm px-5 py-3 rounded-xl"
                  >
                    <Mail className="w-4 h-4 text-crimson" aria-hidden="true" />
                    <span>Send a Message via Contact Form</span>
                  </button>
                </div>
              </div>
            </div>
          </aside>

          {/* Right Editorial Story Column */}
          <div className="lg:col-span-7 space-y-6">
            <article className="card-chrome-enamel rounded-2xl p-6 sm:p-9">
              <div className="pb-5 mb-6 border-b border-slate-200">
                <p className="font-condensed text-xs sm:text-sm font-bold uppercase tracking-[0.18em] text-crimson">
                  The Story Behind Skip The Shop
                </p>
                <h2 className="font-slab text-2xl sm:text-3xl font-black heading-embossed-navy mt-1.5 tracking-tight">
                  A Note From {mechanicName}
                </h2>
              </div>

              <div className="space-y-5 text-[15.5px] sm:text-base leading-[1.8] text-slate-700">
                {paragraphs.map((paragraph, idx) => (
                  <p
                    key={idx}
                    className={
                      idx === 0
                        ? 'text-slate-800 font-medium leading-[1.8]'
                        : 'text-slate-700 leading-[1.8]'
                    }
                  >
                    {paragraph}
                  </p>
                ))}
              </div>
            </article>

            {/* Customer Promise Summary Card */}
            <div className="card-navy-enamel text-white rounded-2xl p-6 sm:p-8">
              <h3 className="font-slab text-xl font-extrabold text-white">
                My Promise on Every Driveway Visit
              </h3>
              <p className="text-sm text-chrome-light mt-1.5 leading-relaxed">
                Straightforward pricing and careful work on every vehicle—never pressured upsells
                or surprise shop bills.
              </p>

              <div className="grid sm:grid-cols-3 gap-4 mt-6 pt-5 border-t border-white/15">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-white font-bold text-sm">
                    <CheckCircle2
                      className="w-4 h-4 text-crimson-light shrink-0"
                      aria-hidden="true"
                    />
                    <span>Flat-Rate Labor</span>
                  </div>
                  <p className="text-xs text-chrome leading-relaxed">
                    $35 Basic or $50 Full Service covers mobile travel and driveway labor.
                  </p>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-white font-bold text-sm">
                    <CheckCircle2
                      className="w-4 h-4 text-crimson-light shrink-0"
                      aria-hidden="true"
                    />
                    <span>Only What You Need</span>
                  </div>
                  <p className="text-xs text-chrome leading-relaxed">
                    Pay only for the parts your vehicle needs—or supply your own oil &amp; filter.
                  </p>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-white font-bold text-sm">
                    <CheckCircle2
                      className="w-4 h-4 text-crimson-light shrink-0"
                      aria-hidden="true"
                    />
                    <span>Upfront Approval</span>
                  </div>
                  <p className="text-xs text-chrome leading-relaxed">
                    Review your itemized quote and confirm your appointment with zero obligation.
                  </p>
                </div>
              </div>

              <div className="mt-6 pt-5 border-t border-white/15 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-xs sm:text-sm text-chrome-light">
                  Ready to skip the waiting room on your next oil change?
                </p>
                <button
                  type="button"
                  onClick={() => onSwitchTab('book-now')}
                  className="btn-enamel-red inline-flex items-center justify-center gap-2 font-extrabold text-sm px-5 py-2.5 rounded-xl whitespace-nowrap shrink-0"
                >
                  <span>Request Free Estimate</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
