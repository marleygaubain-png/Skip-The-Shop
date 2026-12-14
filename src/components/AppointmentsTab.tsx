import { useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Bell,
  Check,
  CheckCircle2,
  Cloud,
  LogOut,
  Mail,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import type { Appointment, TabKey } from '../types/booking';
import { STATUS_STEPS, ZERO_LABOR_ADDONS } from '../utils/constants';
import {
  applyCustomerOptionalServiceRemovals,
  buildFormattedInvoiceRows,
  filterAppointmentsByLookup,
  formatCurrency,
  formatNumberWithCommas,
  formatRelativeTime,
  getRemovableServiceKeyForRowId,
  isMechanicProvidingParts,
  normalizeStatus,
  resolveAddonSupply,
  type CustomerQuoteRemovalResult,
  type RemovableQuoteServiceKey,
} from '../utils/bookingLogic';
import {
  formatCustomerTravelLine,
  resolveAppointmentTravelFields,
} from '../utils/travelFeeLogic';
import { BrandLogo } from './BrandLogo';

interface AppointmentsTabProps {
  appointments: Appointment[];
  userEmail: string | null;
  isSignedIn: boolean;
  onSignInWithGoogle: () => void;
  onSignOut: () => void;
  browserNotifPermission: NotificationPermission | 'unsupported';
  onRequestBrowserAlerts: () => void;
  onConfirmQuote: (
    appt: Appointment,
    adjustments?: CustomerQuoteRemovalResult
  ) => Promise<void>;
  onOpenDecline: (appt: Appointment) => void;
  onOpenReschedule: (appt: Appointment) => void;
  onOpenCancel: (appt: Appointment) => void;
  onSwitchTab: (tab: TabKey) => void;
  highlightAppointmentId: string | null;
  onRefreshAppointments?: () => Promise<void>;
  refreshingAppointments?: boolean;
  embedded?: boolean;
}

function StatusStepper({ status }: { status: Appointment['status'] }) {
  const norm = normalizeStatus(status);

  if (norm === 'Cancelled') {
    return (
      <div className="bg-red-50 border border-red-200 text-crimson font-bold text-xs px-3.5 py-2 rounded-lg inline-block">
        Appointment Cancelled
      </div>
    );
  }

  if (norm === 'Quote Declined') {
    return (
      <div className="bg-amber-50 border border-amber-300 text-amber-900 font-bold text-xs px-3.5 py-2 rounded-lg inline-block">
        Quote Declined — Use our Contact Form anytime if you&apos;d like an adjusted quote
      </div>
    );
  }

  const currentIdx = STATUS_STEPS.indexOf(norm as (typeof STATUS_STEPS)[number]);

  return (
    <div className="grid grid-cols-5 gap-1.5 sm:gap-2 mt-3" aria-label={`Status: ${norm}`}>
      {STATUS_STEPS.map((step, i) => {
        const active = i <= currentIdx;
        const isCurrent = i === currentIdx;
        const label = step === 'Quoted' ? 'Quote Ready' : step;
        return (
          <div key={step} className="flex flex-col items-center text-center">
            <div
              className={`w-full h-2 rounded-full ${
                active ? (isCurrent ? 'bg-crimson' : 'bg-navy') : 'bg-slate-200'
              }`}
            />
            <span
              className={`text-[10px] sm:text-xs mt-1.5 font-semibold ${
                active ? (isCurrent ? 'text-crimson font-extrabold' : 'text-navy') : 'text-slate-400'
              }`}
            >
              {label}
            </span>
          </div>
        );
      })}
    </div>
  );
}

export function AppointmentsTab({
  appointments,
  userEmail,
  isSignedIn,
  onSignInWithGoogle,
  onSignOut,
  browserNotifPermission,
  onRequestBrowserAlerts,
  onConfirmQuote,
  onOpenDecline,
  onOpenReschedule,
  onOpenCancel,
  onSwitchTab,
  highlightAppointmentId,
  onRefreshAppointments,
  refreshingAppointments = false,
  embedded = false,
}: AppointmentsTabProps) {
  const [lookupInput, setLookupInput] = useState('');
  const [activeLookupQuery, setActiveLookupQuery] = useState('');
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [removedServicesByAppt, setRemovedServicesByAppt] = useState<
    Record<string, RemovableQuoteServiceKey[]>
  >({});

  const filtered = filterAppointmentsByLookup(appointments, activeLookupQuery);

  const getQuoteVersionKey = (appt: Appointment) =>
    `${appt.id}:${appt.quoteUpdatedAt ?? 0}`;

  const toggleRemovableService = (
    quoteVersionKey: string,
    serviceKey: RemovableQuoteServiceKey
  ) => {
    setRemovedServicesByAppt((prev) => {
      const current = prev[quoteVersionKey] ?? [];
      const nextList = current.includes(serviceKey)
        ? current.filter((k) => k !== serviceKey)
        : [...current, serviceKey];
      if (nextList.length === 0) {
        const next = { ...prev };
        delete next[quoteVersionKey];
        return next;
      }
      return { ...prev, [quoteVersionKey]: nextList };
    });
  };

  const clearRemovedServices = (quoteVersionKey: string) => {
    setRemovedServicesByAppt((prev) => {
      if (!(quoteVersionKey in prev)) return prev;
      const next = { ...prev };
      delete next[quoteVersionKey];
      return next;
    });
  };

  const handleLookupSubmit = (e: FormEvent) => {
    e.preventDefault();
    setActiveLookupQuery(lookupInput.trim());
    if (isSignedIn && onRefreshAppointments) {
      void onRefreshAppointments();
    }
  };

  const handleClearLookup = () => {
    setLookupInput('');
    setActiveLookupQuery('');
  };

  const handleConfirmClick = async (
    appt: Appointment,
    adjustments?: CustomerQuoteRemovalResult
  ) => {
    setConfirmingId(appt.id);
    try {
      await onConfirmQuote(appt, adjustments?.hasChanges ? adjustments : undefined);
      clearRemovedServices(getQuoteVersionKey(appt));
    } finally {
      setConfirmingId(null);
    }
  };

  const alertBtnLabel =
    browserNotifPermission === 'granted'
      ? 'Browser Notifications Enabled'
      : browserNotifPermission === 'denied'
        ? 'In-Page Quote Alerts Active'
        : 'Enable Browser Notifications';

  return (
    <section
      aria-label="My Appointments and Quote Approval Portal"
      className={embedded ? 'space-y-5' : 'tab-panel-active py-10 sm:py-14 px-4 sm:px-6 lg:px-8'}
    >
      <div className={embedded ? '' : 'max-w-5xl mx-auto'}>
        {!embedded && (
          <div className="text-center max-w-2xl mx-auto mb-8">
            <p className="text-crimson font-bold text-xs tracking-wide">
              Live Quote Alerts &amp; Appointment Tracker
            </p>
            <h2 className="font-slab text-3xl sm:text-4xl font-extrabold text-navy mt-1.5">
              My Appointments
            </h2>
            <p className="text-slate-600 mt-2 text-sm sm:text-base">
              Look up your appointment by Phone Number or Confirmation Code (
              <span className="font-mono text-xs font-bold text-navy">STS-XXXX</span>) to review your
              itemized quote and <strong>Confirm or Decline</strong> in one tap.
            </p>
          </div>
        )}

        {/* Real-Time Quote Watcher & Cloud Sync Bar */}
        <div className="bg-navy text-white rounded-2xl p-5 mb-5 shadow-md border border-slate-700/80 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
              <Bell className="w-5 h-5 text-crimson-light" aria-hidden="true" />
            </div>
            <div>
              <h3 className="font-slab font-bold text-sm sm:text-base">
                Real-Time Quote Watcher
              </h3>
              <p className="text-xs text-chrome mt-0.5">
                {isSignedIn
                  ? `Syncing ${appointments.length} appointment${appointments.length === 1 ? '' : 's'} — quote updates appear right here when ready.`
                  : 'Sign in to sync your requests to our mechanic queue and receive live quote updates across devices.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {isSignedIn && !embedded ? (
              <div className="inline-flex items-center gap-2 bg-white/10 border border-white/20 rounded-xl px-3.5 py-2 text-xs">
                <Cloud className="w-3.5 h-3.5 text-emerald-300 shrink-0" aria-hidden="true" />
                <span className="truncate max-w-[180px] text-chrome-light">{userEmail}</span>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="text-white hover:text-crimson-light font-bold inline-flex items-center gap-1 ml-1"
                  aria-label="Sign out"
                >
                  <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Sign Out</span>
                </button>
              </div>
            ) : !isSignedIn ? (
              <button
                type="button"
                onClick={onSignInWithGoogle}
                className="inline-flex items-center gap-1.5 bg-white text-navy hover:bg-offwhite font-bold text-xs px-4 py-2.5 rounded-xl shadow transition-colors whitespace-nowrap"
              >
                <Cloud className="w-3.5 h-3.5 text-crimson" aria-hidden="true" />
                <span>Sign In to Sync Live Quotes</span>
              </button>
            ) : null}

            {isSignedIn && onRefreshAppointments && (
              <button
                type="button"
                disabled={refreshingAppointments}
                onClick={() => void onRefreshAppointments()}
                data-testid="refresh-quotes-btn"
                className="inline-flex items-center gap-1.5 bg-white/10 hover:bg-white/20 disabled:opacity-60 border border-white/25 text-white font-bold text-xs px-3.5 py-2.5 rounded-xl transition-colors whitespace-nowrap"
              >
                <RotateCcw
                  className={`w-3.5 h-3.5 ${refreshingAppointments ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>{refreshingAppointments ? 'Checking...' : 'Refresh Quotes'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onRequestBrowserAlerts}
              className="bg-crimson hover:bg-crimson-dark text-white font-bold text-xs px-4 py-2.5 rounded-xl shadow transition-colors whitespace-nowrap"
            >
              {alertBtnLabel}
            </button>
          </div>
        </div>

        {/* Lookup Bar */}
        <div className="bg-white rounded-2xl p-4 sm:p-5 chrome-border mb-8">
          <form onSubmit={handleLookupSubmit} className="flex flex-col sm:flex-row gap-3">
            <label htmlFor="lookupInput" className="sr-only">
              Search by phone number or confirmation code
            </label>
            <input
              id="lookupInput"
              type="text"
              value={lookupInput}
              onChange={(e) => setLookupInput(e.target.value)}
              placeholder="Enter Phone Number (e.g. 385-555-0199) or Code (e.g. STS-4821)"
              className="flex-1 rounded-xl border border-slate-300 px-4 py-3 text-sm focus:border-navy focus:ring-2 focus:ring-navy/20 outline-none"
            />
            <div className="flex gap-2">
              <button
                type="submit"
                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 bg-navy hover:bg-navy-light text-white font-semibold text-sm px-6 py-3 rounded-xl shadow transition-colors whitespace-nowrap"
              >
                <Search className="w-4 h-4" aria-hidden="true" />
                <span>Find My Appointment</span>
              </button>
              {activeLookupQuery && (
                <button
                  type="button"
                  onClick={handleClearLookup}
                  className="bg-slate-200 hover:bg-slate-300 text-slate-700 font-semibold text-sm px-4 py-3 rounded-xl transition-colors whitespace-nowrap"
                >
                  Show All
                </button>
              )}
            </div>
          </form>
        </div>

        {/* Appointment Cards List */}
        {filtered.length === 0 ? (
          <div className="bg-white rounded-2xl p-10 text-center chrome-border">
            <p className="font-slab text-xl font-bold text-navy">
              {activeLookupQuery
                ? 'No matching appointments found.'
                : 'No saved appointments on this device yet.'}
            </p>
            <p className="text-sm text-slate-600 mt-2 max-w-lg mx-auto">
              {activeLookupQuery
                ? 'Double-check your phone number or STS-XXXX confirmation code, or reach out via our Contact Form.'
                : 'Submit an estimate request in Book Online or sign in to view live quotes from our team.'}
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => onSwitchTab('book-now')}
                className="inline-flex items-center gap-2 bg-crimson hover:bg-crimson-dark text-white font-bold text-sm px-6 py-3 rounded-xl shadow transition-colors"
              >
                <span>Book Now &amp; Request Estimate</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
              {!isSignedIn && (
                <button
                  type="button"
                  onClick={onSignInWithGoogle}
                  className="inline-flex items-center gap-2 bg-navy hover:bg-navy-light text-white font-semibold text-sm px-5 py-3 rounded-xl transition-colors"
                >
                  <Cloud className="w-4 h-4 text-crimson-light" aria-hidden="true" />
                  <span>Sign In with Google</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-6" data-testid="appointments-list">
            {filtered.map((a) => {
              const status = normalizeStatus(a.status);
              const laborDisplay = `$${a.laborPrice.toFixed(2)}`;
              const travel = resolveAppointmentTravelFields(a);
              const hasTotalQuote = a.totalQuote !== null && a.totalQuote !== undefined;
              const partsNum =
                a.partsQuote !== null && a.partsQuote !== undefined
                  ? a.partsQuote
                  : hasTotalQuote
                    ? Math.max(0, (a.totalQuote ?? 0) - a.laborPrice - travel.finalTravelFee)
                    : 0;
              const totalNum = hasTotalQuote
                ? (a.totalQuote ?? a.laborPrice + travel.finalTravelFee)
                : Number((a.laborPrice + travel.finalTravelFee).toFixed(2));

              const isQuoted = status === 'Quoted';
              const isConfirmed = status === 'Confirmed';
              const isDeclined = status === 'Quote Declined';
              const isTerminal = status === 'Cancelled' || status === 'Completed';
              const isOilCustomerSupplied = !isMechanicProvidingParts(a.partsOption);
              const airSelected = a.addons.includes(ZERO_LABOR_ADDONS[0].value);
              const wipersSelected = a.addons.includes(ZERO_LABOR_ADDONS[1].value);
              const mechanicQuotedAddons = [
                airSelected && resolveAddonSupply(a.airFilterSupply, a.partsOption) === 'mechanic'
                  ? 'Air Filter'
                  : '',
                wipersSelected && resolveAddonSupply(a.wiperSupply, a.partsOption) === 'mechanic'
                  ? 'Wiper Blades'
                  : '',
              ].filter(Boolean);
              const isHighlighted = highlightAppointmentId === a.id;
              const invoiceRows = buildFormattedInvoiceRows({
                packageType: a.packageType,
                laborPrice: a.laborPrice,
                oilType: a.oilType,
                partsOption: a.partsOption,
                addons: a.addons,
                airFilterSupply: a.airFilterSupply,
                wiperSupply: a.wiperSupply,
                partsQuote: partsNum,
                quoteLineItems: a.quoteLineItems ?? null,
                finalTravelFee: travel.finalTravelFee,
                travelFeeWaived: travel.travelFeeWaived,
                billableTravelMiles: travel.billableTravelMiles,
                travelRatePerMile: travel.travelRatePerMile,
              });

              const quoteVersionKey = getQuoteVersionKey(a);
              const removedKeys = isQuoted ? (removedServicesByAppt[quoteVersionKey] ?? []) : [];
              const adjustedQuote = isQuoted
                ? applyCustomerOptionalServiceRemovals(a, removedKeys)
                : null;
              const effectivePartsNum = adjustedQuote?.hasChanges
                ? adjustedQuote.partsQuote
                : partsNum;
              const effectiveTotalNum = adjustedQuote?.hasChanges
                ? adjustedQuote.totalQuote
                : totalNum;
              const hasRemovableOptionalServices =
                isQuoted &&
                invoiceRows.some((row) => getRemovableServiceKeyForRowId(row.id) !== null);

              const metaParts = [
                a.vin ? `VIN: ${a.vin}` : '',
                a.mileage > 0 ? `${formatNumberWithCommas(a.mileage)} mi` : '',
                a.driveType || '',
              ].filter(Boolean);

              return (
                <article
                  key={a.id}
                  id={`appt-card-${a.id}`}
                  className={`bg-white rounded-2xl p-5 sm:p-6 transition-all ${
                    isQuoted || isHighlighted
                      ? 'border-2 border-crimson shadow-xl'
                      : 'chrome-border'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-200">
                    <div className="flex items-start gap-3.5">
                      <BrandLogo
                        variant="light-surface"
                        className="h-12 w-12 hidden sm:flex shrink-0"
                      />
                      <div>
                        <p className="text-xs font-semibold text-slate-600 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="font-mono font-bold text-navy">{a.code}</span>
                          <span aria-hidden="true">·</span>
                          <span className="text-crimson font-bold">{a.packageType}</span>
                          {isQuoted && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-crimson font-extrabold">Action Required</span>
                            </>
                          )}
                          {isConfirmed && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-emerald-700 font-bold">Confirmed</span>
                            </>
                          )}
                        </p>

                        <h3 className="font-slab text-xl font-bold text-navy mt-1">
                          {a.year} {a.make} {a.model}
                          {a.engine ? ` · ${a.engine}` : ''}
                        </h3>

                        {metaParts.length > 0 && (
                          <p className="text-xs font-mono text-slate-500 mt-0.5">
                            {metaParts.join(' · ')}
                          </p>
                        )}
                        <p className="text-sm text-slate-600 mt-1">{a.address}</p>
                        {travel.distanceMiles !== null && (
                          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                            Distance from local dispatch area:{' '}
                            <strong className="text-navy">{travel.distanceMiles.toFixed(1)} mi</strong>
                            {travel.isOutsideStandardRadius && status === 'Estimate Requested' && (
                              <span className="ml-2 inline-block px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-bold text-[11px]">
                                Extended Range Review (&gt;20 mi drive)
                              </span>
                            )}
                          </p>
                        )}
                        <p className="text-xs text-slate-500 mt-0.5">
                          <strong>Oil &amp; Parts:</strong> {a.oilType} · {a.partsOption}
                        </p>
                        {a.partBrandPreferences && (
                          <p className="text-xs text-navy mt-1">
                            <strong>Brand Preferences</strong>{' '}
                            <span className="text-slate-500">(preference only, not guaranteed):</span>{' '}
                            {a.partBrandPreferences}
                          </p>
                        )}
                        {a.addons.length > 0 && (
                          <p className="text-xs text-emerald-700 font-medium mt-1">
                            <strong>$0 Labor Add-Ons:</strong>{' '}
                            {a.addons
                              .map((addon) => {
                                if (addon === ZERO_LABOR_ADDONS[0].value) {
                                  const s = resolveAddonSupply(a.airFilterSupply, a.partsOption);
                                  return `${addon} (${s === 'customer' ? 'Customer-Supplied' : 'Mechanic Quoting Part'})`;
                                }
                                if (addon === ZERO_LABOR_ADDONS[1].value) {
                                  const s = resolveAddonSupply(a.wiperSupply, a.partsOption);
                                  return `${addon} (${s === 'customer' ? 'Customer-Supplied' : 'Mechanic Quoting Parts'})`;
                                }
                                return addon;
                              })
                              .join(', ')}
                          </p>
                        )}
                        {a.applyLoyaltyReward && (
                          <p className="text-xs text-amber-800 font-bold mt-1">
                            Driveway Rewards Credit Applied: -$35.00 Labor
                          </p>
                        )}
                        {a.referralCodeUsed && (
                          <p className="text-xs text-emerald-800 font-bold mt-1">
                            Referral Code Applied ({a.referralCodeUsed}): -$5.00 First-Visit
                            Discount
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="text-left sm:text-right shrink-0">
                      <p className="text-sm font-bold text-navy tabular-nums">{a.date}</p>
                      <p className="text-xs font-extrabold text-crimson mt-0.5 tabular-nums">
                        {a.timeFrame}
                      </p>
                      {hasTotalQuote ? (
                        <div className="mt-2">
                          <span
                            className={`font-slab font-extrabold text-lg tabular-nums ${
                              isConfirmed ? 'text-emerald-700' : 'text-crimson'
                            }`}
                          >
                            ${formatCurrency(effectiveTotalNum)}
                          </span>{' '}
                          <span className="text-xs font-bold text-slate-600">
                            ({isConfirmed ? 'Confirmed' : 'Quoted'})
                          </span>
                          <span className="block text-[11px] text-slate-500 tabular-nums">
                            Labor: {laborDisplay} + Parts: ${formatCurrency(effectivePartsNum)} + Travel:{' '}
                            ${formatCurrency(travel.finalTravelFee)}
                            {travel.travelFeeWaived && travel.finalTravelFee === 0 ? ' (Waived)' : ''}
                          </span>
                        </div>
                      ) : (
                        <div className="mt-2">
                          <span className="text-navy font-extrabold text-sm tabular-nums">
                            Est. ${formatCurrency(totalNum)}
                          </span>
                          <span className="block text-[11px] text-slate-500 tabular-nums">
                            Labor {laborDisplay}
                            {travel.finalTravelFee > 0
                              ? ` + Est. Travel $${formatCurrency(travel.finalTravelFee)}`
                              : ' · Local Dispatch $0.00'}
                          </span>
                          <span className="block text-[11px] text-slate-500">
                            {!isOilCustomerSupplied
                              ? '+ Oil & Filter quote in review'
                              : mechanicQuotedAddons.length > 0
                                ? `+ ${mechanicQuotedAddons.join(' & ')} quote in review`
                                : '$0.00 Customer-Supplied Parts'}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Stepper */}
                  <div className="py-3">
                    <StatusStepper status={status} />
                  </div>

                  {/* Quote Ready Approval Card */}
                  {isQuoted && (
                    <div className="mt-4 rounded-2xl border-2 border-crimson bg-red-50/40 p-4 sm:p-5">
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                        <p className="text-xs font-extrabold text-crimson uppercase tracking-wide">
                          Action Required: Review Your Final Quote
                        </p>
                        {a.quoteUpdatedAt && (
                          <span className="text-xs text-slate-500 font-medium">
                            Updated {formatRelativeTime(a.quoteUpdatedAt)}
                          </span>
                        )}
                      </div>

                      {hasRemovableOptionalServices && (
                        <p className="text-xs text-slate-600 mb-3">
                          Need to skip an optional add-on? Click <strong>Remove</strong> next to any
                          optional service below without cancelling your oil change.
                        </p>
                      )}

                      <div
                        className="bg-white rounded-xl border border-slate-200 p-4 space-y-2.5 text-sm"
                        data-testid={`customer-itemized-quote-${a.id}`}
                      >
                        {invoiceRows.map((row) => {
                          if (
                            row.id === 'addon-labor' &&
                            adjustedQuote &&
                            adjustedQuote.addons.length === 0
                          ) {
                            return null;
                          }
                          const removableKey = getRemovableServiceKeyForRowId(row.id);
                          const isRemoved =
                            removableKey !== null && removedKeys.includes(removableKey);
                          const rowDetail =
                            row.id === 'addon-labor' && adjustedQuote
                              ? adjustedQuote.addons.join(', ')
                              : row.detail;

                          return (
                            <div
                              key={row.id}
                              data-testid={
                                row.isTravel
                                  ? `customer-quote-travel-${a.id}`
                                  : removableKey
                                    ? `customer-quote-row-${a.id}-${removableKey}`
                                    : undefined
                              }
                              className={`flex items-start justify-between gap-3 ${
                                isRemoved
                                  ? 'rounded-lg bg-slate-50 border border-dashed border-slate-300 px-2.5 py-2 -mx-1 text-slate-400'
                                  : row.isFreeLabor
                                    ? 'text-emerald-700 text-xs'
                                    : 'text-slate-700'
                              }`}
                            >
                              <div className="min-w-0">
                                {row.isTravel ? (
                                  <span className="font-semibold text-navy">
                                    {formatCustomerTravelLine({
                                      finalTravelFee: travel.finalTravelFee,
                                      travelFeeWaived: travel.travelFeeWaived,
                                      billableTravelMiles: travel.billableTravelMiles,
                                      travelRatePerMile: travel.travelRatePerMile,
                                    })}
                                  </span>
                                ) : (
                                  <>
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span
                                        className={
                                          isRemoved
                                            ? 'font-semibold text-slate-400 line-through'
                                            : row.isFreeLabor
                                              ? 'font-semibold text-emerald-800'
                                              : 'font-semibold text-navy'
                                        }
                                      >
                                        {row.label}
                                      </span>
                                      {isRemoved && (
                                        <span className="text-[11px] font-bold text-amber-800 bg-amber-100 px-1.5 py-0.5 rounded">
                                          Removed
                                        </span>
                                      )}
                                    </div>
                                    {rowDetail && (
                                      <span
                                        className={`block text-xs ${
                                          isRemoved ? 'text-slate-400 line-through' : 'text-slate-500'
                                        }`}
                                      >
                                        {rowDetail}
                                      </span>
                                    )}
                                  </>
                                )}
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <span
                                  className={`font-bold tabular-nums ${
                                    isRemoved
                                      ? 'text-slate-400 line-through'
                                      : row.isFreeLabor || (row.isTravel && row.amount === 0)
                                        ? 'text-emerald-700 font-extrabold'
                                        : row.isCustomerSupplied
                                          ? 'text-slate-500'
                                          : 'text-navy'
                                  }`}
                                >
                                  {row.isFreeLabor
                                    ? '$0.00 FREE'
                                    : row.isCustomerSupplied
                                      ? '$0.00'
                                      : `$${formatCurrency(row.amount)}`}
                                </span>

                                {removableKey && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      toggleRemovableService(quoteVersionKey, removableKey)
                                    }
                                    aria-label={
                                      isRemoved
                                        ? `Keep ${row.label}`
                                        : `Remove ${row.label}`
                                    }
                                    data-testid={
                                      isRemoved
                                        ? `restore-service-${a.id}-${removableKey}`
                                        : `remove-service-${a.id}-${removableKey}`
                                    }
                                    className={
                                      isRemoved
                                        ? 'inline-flex items-center gap-1 text-xs font-bold text-navy bg-white hover:bg-slate-100 border border-slate-300 px-2 py-1 rounded-lg transition-colors'
                                        : 'inline-flex items-center gap-1 text-xs font-bold text-crimson bg-white hover:bg-red-50 border border-crimson/30 px-2 py-1 rounded-lg transition-colors'
                                    }
                                  >
                                    {isRemoved ? (
                                      <>
                                        <RotateCcw className="w-3 h-3" aria-hidden="true" />
                                        <span>Undo</span>
                                      </>
                                    ) : (
                                      <>
                                        <X className="w-3 h-3" aria-hidden="true" />
                                        <span>Remove</span>
                                      </>
                                    )}
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}

                        {adjustedQuote?.hasChanges && (
                          <div
                            data-testid={`removed-services-summary-${a.id}`}
                            className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-950 flex flex-wrap items-center justify-between gap-2"
                          >
                            <span>
                              <strong>
                                {adjustedQuote.removedLabels.length} optional{' '}
                                {adjustedQuote.removedLabels.length === 1 ? 'service' : 'services'}{' '}
                                removed
                              </strong>
                              {adjustedQuote.removedSavings > 0
                                ? ` (-$${formatCurrency(adjustedQuote.removedSavings)})`
                                : ''}{' '}
                              — your oil change stays scheduled.
                            </span>
                            <button
                              type="button"
                              onClick={() => clearRemovedServices(quoteVersionKey)}
                              className="font-bold text-navy hover:text-crimson underline shrink-0"
                            >
                              Restore All
                            </button>
                          </div>
                        )}

                        <div className="pt-2.5 border-t border-slate-200 flex items-center justify-between">
                          <span className="font-slab font-extrabold text-navy text-base">
                            Total Quoted Price
                          </span>
                          <span
                            data-testid={`customer-quote-total-${a.id}`}
                            className="font-slab font-black text-crimson text-xl tabular-nums"
                          >
                            ${formatCurrency(effectiveTotalNum)}
                          </span>
                        </div>
                        {a.mechanicNote && (
                          <div className="mt-2 pt-2 border-t border-slate-100 text-xs text-navy bg-blue-50/70 rounded-lg p-2.5">
                            <strong>Mechanic Note:</strong> {a.mechanicNote}
                          </div>
                        )}
                      </div>

                      <div className="mt-4 flex flex-col sm:flex-row gap-3">
                        <button
                          type="button"
                          disabled={confirmingId === a.id}
                          onClick={() =>
                            void handleConfirmClick(
                              a,
                              adjustedQuote?.hasChanges ? adjustedQuote : undefined
                            )
                          }
                          className="flex-1 inline-flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-extrabold text-sm px-5 py-3.5 rounded-xl shadow transition-colors"
                        >
                          <Check className="w-4 h-4" aria-hidden="true" />
                          <span>
                            {confirmingId === a.id
                              ? 'Confirming...'
                              : `Confirm Appointment ($${formatCurrency(effectiveTotalNum)})`}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenDecline(a)}
                          className="sm:w-auto inline-flex items-center justify-center bg-white hover:bg-red-50 text-crimson border-2 border-crimson/40 font-bold text-sm px-5 py-3.5 rounded-xl transition-colors"
                        >
                          Decline Quote
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Confirmed Callout + Itemized Summary */}
                  {isConfirmed && (
                    <div className="mt-4 space-y-3">
                      <div className="bg-emerald-50 border border-emerald-300 rounded-xl p-3.5 flex items-center gap-2.5 text-xs sm:text-sm text-emerald-900 font-bold">
                        <CheckCircle2
                          className="w-5 h-5 text-emerald-600 shrink-0"
                          aria-hidden="true"
                        />
                        <span>
                          Confirmed{hasTotalQuote ? ` at $${formatCurrency(totalNum)}` : ''}!
                          Scheduled for {a.date} at {a.timeFrame}.
                        </span>
                      </div>
                      {(a.quoteLineItems || hasTotalQuote) && (
                        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-1.5 text-xs">
                          <p className="font-extrabold text-navy uppercase tracking-wider text-[11px]">
                            Itemized Quote Breakdown
                          </p>
                          {invoiceRows.map((row) => (
                            <div
                              key={row.id}
                              className="flex items-start justify-between gap-2 text-slate-700"
                            >
                              <div>
                                {row.isTravel ? (
                                  <span className="font-semibold text-navy">
                                    {formatCustomerTravelLine({
                                      finalTravelFee: travel.finalTravelFee,
                                      travelFeeWaived: travel.travelFeeWaived,
                                      billableTravelMiles: travel.billableTravelMiles,
                                      travelRatePerMile: travel.travelRatePerMile,
                                    })}
                                  </span>
                                ) : (
                                  <>
                                    <span className="font-semibold text-navy">{row.label}</span>
                                    {row.detail && (
                                      <span className="text-slate-500"> · {row.detail}</span>
                                    )}
                                  </>
                                )}
                              </div>
                              <span className="font-bold text-navy tabular-nums shrink-0">
                                {row.isFreeLabor
                                  ? '$0.00 FREE'
                                  : `$${formatCurrency(row.amount)}`}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Declined Callout */}
                  {isDeclined && (
                    <div className="mt-4 bg-amber-50 border border-amber-300 rounded-xl p-3.5 text-xs sm:text-sm text-amber-950 space-y-1">
                      <p className="font-bold">Quote Declined.</p>
                      {a.customerDeclineNote && (
                        <p className="text-xs text-amber-800">
                          <strong>Your note:</strong> &ldquo;{a.customerDeclineNote}&rdquo;
                        </p>
                      )}
                      <p className="text-xs text-amber-800">
                        Want an adjusted quote or to supply your own oil &amp; filter?{' '}
                        <button
                          type="button"
                          onClick={() => onSwitchTab('contact')}
                          className="font-bold underline"
                        >
                          Send us a message via our Contact Form
                        </button>{' '}
                        anytime.
                      </p>
                    </div>
                  )}

                  {!isQuoted && a.mechanicNote && (
                    <div className="mt-3 bg-blue-50 border border-blue-200 rounded-xl p-3 text-xs text-navy">
                      <strong>Mechanic Note:</strong> {a.mechanicNote}
                    </div>
                  )}

                  {/* Card Footer */}
                  <div className="mt-5 pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                      <span className="font-semibold text-navy">
                        {a.source === 'cloud'
                          ? 'Live Sync Active'
                          : 'Saved on this device'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <button
                        type="button"
                        onClick={() => onSwitchTab('contact')}
                        className="inline-flex items-center gap-1 text-navy hover:text-crimson font-semibold underline"
                      >
                        <Mail className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Questions? Contact Us</span>
                      </button>
                    </div>

                    {!isTerminal && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onOpenReschedule(a)}
                          className="text-xs sm:text-sm font-semibold text-navy hover:text-crimson px-3 py-2 rounded-lg hover:bg-slate-100 transition-colors"
                        >
                          Reschedule
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenCancel(a)}
                          className="text-xs sm:text-sm font-semibold text-crimson hover:bg-red-50 px-3 py-2 rounded-lg transition-colors"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
