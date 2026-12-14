import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  CalendarClock,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Gift,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  Plus,
  Search,
  Send,
  Tag,
  Trash2,
  Truck,
  Wrench,
  XCircle,
} from 'lucide-react';
import type {
  Appointment,
  AppointmentStatus,
  LoyaltyMember,
  OwnerStatusFilter,
  QuoteLineItems,
  SiteBranding,
  VinPartsLookupResult,
} from '../../types/booking';
import {
  computeItemizedPartsTotal,
  createDefaultQuoteLineItems,
  formatCurrency,
  formatNumberWithCommas,
  normalizePhone,
  normalizeStatus,
  resolveAddonSupply,
  sanitizeQuoteLineItems,
} from '../../utils/bookingLogic';
import { WIPER_SIZE_OPTIONS, ZERO_LABOR_ADDONS } from '../../utils/constants';
import {
  computeLoyaltyDiscounts,
  findMemberForAppointment,
  findReferrerForAppointment,
} from '../../utils/loyaltyLogic';
import {
  buildQuoteSmsBody,
  buildQuoteSmsHref,
  computeOwnerKpis,
  computeQuoteTotal,
  filterOwnerAppointments,
} from '../../utils/ownerLogic';
import {
  calculateTravelFeeBreakdown,
  resolveAppointmentTravelFields,
} from '../../utils/travelFeeLogic';
import { ItemizedInvoiceBuilder } from './ItemizedInvoiceBuilder';
import { QuoteEmailModal, type QuoteEmailModalPayload } from './QuoteEmailModal';
import { VinPartsDecoderPanel } from './VinPartsDecoderPanel';
import type { EmailServiceStatus } from '../../utils/emailDeliveryClient';

function normalizeWiperSizeToOption(raw: string): string {
  const match = String(raw || '').match(/\d{2}/);
  if (!match) return '';
  const candidate = `${match[0]}"`;
  return (WIPER_SIZE_OPTIONS as readonly string[]).includes(candidate) ? candidate : candidate;
}

interface OwnerDispatchTabProps {
  appointments: Appointment[];
  loyaltyMembers: LoyaltyMember[];
  siteBranding: SiteBranding;
  ownerAuthToken?: string;
  getFirebaseIdToken?: (forceRefresh?: boolean) => Promise<string | undefined>;
  emailServiceStatus?: EmailServiceStatus;
  highlightAppointmentId: string | null;
  onSendQuote: (params: {
    appointment: Appointment;
    laborPrice: number;
    partsQuote: number;
    totalQuote: number;
    quoteLineItems: QuoteLineItems | null;
    mechanicNote: string;
    distanceMiles: number | null;
    freeRadiusMiles: number;
    travelRatePerMile: number;
    billableTravelMiles: number;
    calculatedTravelFee: number;
    finalTravelFee: number;
    travelFeeWaived: boolean;
    isOutsideStandardRadius: boolean;
  }) => Promise<void>;
  onUpdateStatus: (appointment: Appointment, newStatus: AppointmentStatus) => Promise<void>;
  onAwardLoyaltyStamp: (appointment: Appointment, member: LoyaltyMember) => Promise<void>;
  onAwardReferrerStamp: (appointment: Appointment, referrer: LoyaltyMember) => Promise<void>;
  onRedeemAppointmentReward: (appointment: Appointment, member: LoyaltyMember) => Promise<void>;
  onRequestDelete: (appointment: Appointment) => void;
  onOpenNewBooking: () => void;
  onShowToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

const FILTER_PILLS: Array<{ key: OwnerStatusFilter; label: string }> = [
  { key: 'All', label: 'All' },
  { key: 'Estimate Requested', label: 'Estimate Requested' },
  { key: 'Quoted', label: 'Quoted' },
  { key: 'Confirmed', label: 'Confirmed' },
  { key: 'En Route', label: 'En Route' },
  { key: 'Completed', label: 'Completed' },
  { key: 'DeclinedOrCancelled', label: 'Declined / Cancelled' },
];

function statusBadgeClass(status: AppointmentStatus): string {
  switch (status) {
    case 'Estimate Requested':
      return 'bg-amber-100 text-amber-900 border-amber-300';
    case 'Quoted':
      return 'bg-blue-100 text-blue-900 border-blue-300';
    case 'Confirmed':
      return 'bg-emerald-100 text-emerald-900 border-emerald-300';
    case 'En Route':
      return 'bg-indigo-100 text-indigo-900 border-indigo-300';
    case 'Completed':
      return 'bg-slate-200 text-slate-800 border-slate-300';
    case 'Quote Declined':
      return 'bg-orange-100 text-orange-900 border-orange-300';
    case 'Cancelled':
      return 'bg-red-100 text-red-900 border-red-300';
    default:
      return 'bg-slate-100 text-slate-800 border-slate-300';
  }
}

interface DispatchCardProps {
  appt: Appointment;
  matchedMember: LoyaltyMember | null;
  matchedReferrer: LoyaltyMember | null;
  highlighted: boolean;
  onSendQuote: OwnerDispatchTabProps['onSendQuote'];
  onUpdateStatus: OwnerDispatchTabProps['onUpdateStatus'];
  onAwardLoyaltyStamp: OwnerDispatchTabProps['onAwardLoyaltyStamp'];
  onAwardReferrerStamp: OwnerDispatchTabProps['onAwardReferrerStamp'];
  onRedeemAppointmentReward: OwnerDispatchTabProps['onRedeemAppointmentReward'];
  onRequestDelete: OwnerDispatchTabProps['onRequestDelete'];
  onOpenEmailPreview: (payload: QuoteEmailModalPayload) => void;
  onShowToast: OwnerDispatchTabProps['onShowToast'];
}

function DispatchBookingCard({
  appt,
  matchedMember,
  matchedReferrer,
  highlighted,
  onSendQuote,
  onUpdateStatus,
  onAwardLoyaltyStamp,
  onAwardReferrerStamp,
  onRedeemAppointmentReward,
  onRequestDelete,
  onOpenEmailPreview,
  onShowToast,
}: DispatchCardProps) {
  const normStatus = normalizeStatus(appt.status);
  const initialTravel = resolveAppointmentTravelFields(appt);
  const [laborInput, setLaborInput] = useState<string>(() =>
    String(appt.laborPrice ?? (appt.packageType === 'Basic Service' ? 35 : 50))
  );
  const [distanceInput, setDistanceInput] = useState<string>(() =>
    initialTravel.distanceMiles !== null ? String(initialTravel.distanceMiles) : ''
  );
  const [travelFeeWaived, setTravelFeeWaived] = useState<boolean>(() =>
    initialTravel.travelFeeWaived
  );
  const [manualTravelFeeInput, setManualTravelFeeInput] = useState<string>(() =>
    !initialTravel.travelFeeWaived &&
    initialTravel.finalTravelFee !== initialTravel.calculatedTravelFee
      ? String(initialTravel.finalTravelFee)
      : ''
  );
  const [quoteLineItems, setQuoteLineItems] = useState<QuoteLineItems>(() =>
    createDefaultQuoteLineItems(appt)
  );
  const [mechanicNote, setMechanicNote] = useState<string>(appt.mechanicNote || '');
  const [savingQuote, setSavingQuote] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [awardingAction, setAwardingAction] = useState<string | null>(null);
  const [copiedVin, setCopiedVin] = useState(false);
  const [copiedSms, setCopiedSms] = useState(false);

  // Sync draft inputs if backend appointment updates externally
  useEffect(() => {
    const syncedTravel = resolveAppointmentTravelFields(appt);
    setLaborInput(String(appt.laborPrice ?? (appt.packageType === 'Basic Service' ? 35 : 50)));
    setDistanceInput(
      syncedTravel.distanceMiles !== null ? String(syncedTravel.distanceMiles) : ''
    );
    setTravelFeeWaived(syncedTravel.travelFeeWaived);
    setManualTravelFeeInput(
      !syncedTravel.travelFeeWaived &&
        syncedTravel.finalTravelFee !== syncedTravel.calculatedTravelFee
        ? String(syncedTravel.finalTravelFee)
        : ''
    );
    setQuoteLineItems(createDefaultQuoteLineItems(appt));
    setMechanicNote(appt.mechanicNote || '');
  }, [
    appt.id,
    appt.laborPrice,
    appt.distanceMiles,
    appt.distanceFromBaseMiles,
    appt.finalTravelFee,
    appt.travelFeeWaived,
    appt.quoteUpdatedAt,
    appt.updatedAt,
    appt.mechanicNote,
    appt.packageType,
    appt.partsOption,
  ]);

  const parsedLabor = Math.max(0, Math.min(500, parseFloat(laborInput) || 0));
  const parsedDistanceRaw = distanceInput.trim() === '' ? null : parseFloat(distanceInput);
  const parsedDistance =
    parsedDistanceRaw !== null && Number.isFinite(parsedDistanceRaw) && parsedDistanceRaw >= 0
      ? parsedDistanceRaw
      : null;
  const parsedManualTravelRaw =
    manualTravelFeeInput.trim() === '' ? null : parseFloat(manualTravelFeeInput);
  const parsedManualTravel =
    !travelFeeWaived &&
    parsedManualTravelRaw !== null &&
    Number.isFinite(parsedManualTravelRaw) &&
    parsedManualTravelRaw >= 0
      ? parsedManualTravelRaw
      : null;

  const travelBreakdown = calculateTravelFeeBreakdown(parsedDistance, {
    waived: travelFeeWaived,
    manualFinalFee: parsedManualTravel,
  });

  const parsedParts = computeItemizedPartsTotal(quoteLineItems);
  const liveTotal = computeQuoteTotal(
    parsedLabor,
    parsedParts,
    travelBreakdown.finalTravelFee
  );
  const vehicleTitle = `${appt.year} ${appt.make} ${appt.model}`.trim() || 'Vehicle';
  const phoneDigits = normalizePhone(appt.phone);

  const smsTemplateParams = {
    customerName: appt.customerName,
    code: appt.code,
    vehicleTitle,
    date: appt.date,
    timeFrame: appt.timeFrame,
    laborPrice: parsedLabor,
    partsQuote: parsedParts,
    finalTravelFee: travelBreakdown.finalTravelFee,
    travelFeeWaived: travelBreakdown.travelFeeWaived,
    billableTravelMiles: travelBreakdown.billableTravelMiles,
    travelRatePerMile: travelBreakdown.travelRatePerMile,
    mechanicNote,
  };
  const smsBody = buildQuoteSmsBody(smsTemplateParams);
  const smsHref = buildQuoteSmsHref({
    phone: appt.phone,
    ...smsTemplateParams,
  });

  const handleCopySms = async () => {
    try {
      await navigator.clipboard.writeText(smsBody);
      setCopiedSms(true);
      onShowToast('SMS quote text copied to clipboard!', 'info');
      setTimeout(() => setCopiedSms(false), 2000);
    } catch {
      onShowToast('Could not access clipboard. Use Text Quote (SMS) instead.', 'error');
    }
  };

  const handleCopyVin = async () => {
    if (!appt.vin) return;
    try {
      await navigator.clipboard.writeText(appt.vin);
      setCopiedVin(true);
      onShowToast(`Copied VIN ${appt.vin}`, 'info');
      setTimeout(() => setCopiedVin(false), 1800);
    } catch {
      onShowToast(`VIN: ${appt.vin}`, 'info');
    }
  };

  const handleApplySpecsToInvoice = (decoded: VinPartsLookupResult) => {
    const cleanQuarts = String(decoded.oil.capacityQuarts || '')
      .replace(/quarts?|qts?/gi, '')
      .trim()
      .slice(0, 16);
    const cleanViscosity = String(decoded.oil.viscosity || '').trim().slice(0, 24);
    const leftSize = normalizeWiperSizeToOption(decoded.wipers.driverSizeInches);
    const rightSize = normalizeWiperSizeToOption(decoded.wipers.passengerSizeInches);

    setQuoteLineItems((prev) => ({
      ...prev,
      oil: {
        ...prev.oil,
        quarts: cleanQuarts || prev.oil.quarts,
        viscosity: cleanViscosity || prev.oil.viscosity,
      },
      oilFilter: {
        ...prev.oilFilter,
        partNumber: decoded.oilFilter.oemPartNumber || prev.oilFilter.partNumber,
      },
      airFilter: {
        ...prev.airFilter,
        partNumber: decoded.airFilter.oemPartNumber || prev.airFilter.partNumber,
      },
      wiperLeft: {
        ...prev.wiperLeft,
        size: leftSize || prev.wiperLeft.size,
        partNumber: decoded.wipers.driverOemPartNumber || prev.wiperLeft.partNumber,
      },
      wiperRight: {
        ...prev.wiperRight,
        size: rightSize || prev.wiperRight.size,
        partNumber: decoded.wipers.passengerOemPartNumber || prev.wiperRight.partNumber,
      },
    }));

    onShowToast(
      `Filled VIN specs into invoice (${cleanQuarts ? `${cleanQuarts} qt ` : ''}${cleanViscosity || 'oil'}${leftSize || rightSize ? ` · Wipers ${leftSize || '?'}/${rightSize || '?'}` : ''}).`
    );
  };

  const handleSubmitQuote = async () => {
    setSavingQuote(true);
    setQuoteError(null);
    try {
      const sanitizedItems = sanitizeQuoteLineItems(quoteLineItems);
      await onSendQuote({
        appointment: appt,
        laborPrice: parsedLabor,
        partsQuote: parsedParts,
        totalQuote: liveTotal,
        quoteLineItems: sanitizedItems,
        mechanicNote,
        distanceMiles: travelBreakdown.distanceMiles,
        freeRadiusMiles: travelBreakdown.freeRadiusMiles,
        travelRatePerMile: travelBreakdown.travelRatePerMile,
        billableTravelMiles: travelBreakdown.billableTravelMiles,
        calculatedTravelFee: travelBreakdown.calculatedTravelFee,
        finalTravelFee: travelBreakdown.finalTravelFee,
        travelFeeWaived: travelBreakdown.travelFeeWaived,
        isOutsideStandardRadius: travelBreakdown.isOutsideStandardRadius,
      });
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Could not send quote to Firestore. Verify Owner Google Sign-In is connected at the top and try again.';
      setQuoteError(msg);
      onShowToast(msg, 'error');
    } finally {
      setSavingQuote(false);
    }
  };

  const handleStatusClick = async (next: AppointmentStatus) => {
    setUpdatingStatus(true);
    setQuoteError(null);
    try {
      await onUpdateStatus(appt, next);
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Could not update appointment status. Verify Owner Google Sign-In is connected at the top and try again.';
      setQuoteError(msg);
      onShowToast(msg, 'error');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const distanceOutside = travelBreakdown.isOutsideStandardRadius;

  return (
    <article
      id={`owner-appt-card-${appt.id}`}
      className={`bg-white rounded-2xl chrome-border overflow-hidden transition-all ${
        highlighted ? 'ring-4 ring-crimson/40 border-crimson' : ''
      }`}
    >
      {/* Top Identity Strip */}
      <div className="bg-slate-50 border-b border-slate-200 px-4 sm:px-6 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs font-extrabold px-2.5 py-1 rounded-md bg-navy text-white tracking-wider">
              {appt.code}
            </span>
            <span
              className={`text-xs font-extrabold px-2.5 py-1 rounded-md border ${statusBadgeClass(
                normStatus
              )}`}
            >
              {normStatus}
            </span>
            {travelBreakdown.distanceMiles !== null && (
              <span
                className={`text-xs font-bold px-2.5 py-1 rounded-md border tabular-nums ${
                  distanceOutside
                    ? 'bg-amber-100 text-amber-950 border-amber-300'
                    : travelBreakdown.finalTravelFee > 0
                      ? 'bg-red-50 text-crimson border-red-200'
                      : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                }`}
              >
                {distanceOutside
                  ? `Outside 20-mi drive (${travelBreakdown.distanceMiles.toFixed(1)} mi · ${
                      travelBreakdown.travelFeeWaived
                        ? 'Waived'
                        : `+$${formatCurrency(travelBreakdown.finalTravelFee)}`
                    })`
                  : travelBreakdown.travelFeeWaived
                    ? `${travelBreakdown.distanceMiles.toFixed(1)} mi · Travel Waived`
                    : travelBreakdown.finalTravelFee > 0
                      ? `${travelBreakdown.distanceMiles.toFixed(1)} mi · +$${formatCurrency(travelBreakdown.finalTravelFee)} travel`
                      : `${travelBreakdown.distanceMiles.toFixed(1)} mi · Local Free Zone`}
              </span>
            )}
            {appt.applyLoyaltyReward && (
              <span className="text-xs font-extrabold px-2.5 py-1 rounded-md border bg-amber-100 text-amber-950 border-amber-300 inline-flex items-center gap-1">
                <Gift className="w-3.5 h-3.5 text-amber-700" aria-hidden="true" />
                <span>
                  {appt.loyaltyRewardRedeemed
                    ? '$35 Reward Redeemed'
                    : '$35 Loyalty Reward Applied'}
                </span>
              </span>
            )}
            {appt.referralCodeUsed && (
              <span className="text-xs font-extrabold px-2.5 py-1 rounded-md border bg-emerald-100 text-emerald-950 border-emerald-300 inline-flex items-center gap-1">
                <Tag className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                <span>Referral: {appt.referralCodeUsed} (-$5)</span>
              </span>
            )}
          </div>

          <h3 className="font-slab text-lg sm:text-xl font-extrabold text-navy truncate">
            {appt.customerName}
          </h3>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs sm:text-sm text-slate-600">
            {phoneDigits && (
              <a
                href={`tel:${phoneDigits}`}
                className="inline-flex items-center gap-1.5 font-semibold text-navy hover:text-crimson transition-colors tabular-nums"
              >
                <Phone className="w-3.5 h-3.5 text-crimson shrink-0" aria-hidden="true" />
                <span>{appt.phone}</span>
              </a>
            )}
            {phoneDigits && (
              <a
                href={`sms:${phoneDigits}`}
                className="inline-flex items-center gap-1 font-semibold text-slate-600 hover:text-navy transition-colors"
              >
                <MessageSquare className="w-3.5 h-3.5 text-navy shrink-0" aria-hidden="true" />
                <span>Quick SMS</span>
              </a>
            )}
            {appt.email && (
              <a
                href={`mailto:${encodeURIComponent(appt.email)}`}
                className="inline-flex items-center gap-1.5 text-slate-600 hover:text-navy transition-colors truncate max-w-full"
              >
                <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                <span className="truncate">{appt.email}</span>
              </a>
            )}
          </div>

          <div className="flex items-start gap-1.5 text-xs sm:text-sm text-slate-700 pt-0.5">
            <MapPin className="w-4 h-4 text-crimson shrink-0 mt-0.5" aria-hidden="true" />
            <span>{appt.address}</span>
          </div>
        </div>

        {/* Dark Navy Requested Slot Box */}
        <div className="bg-navy text-white rounded-xl px-4 py-3 sm:min-w-[210px] shrink-0 border border-slate-700 shadow-sm">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-chrome">
            <CalendarClock className="w-3.5 h-3.5 text-crimson-light" aria-hidden="true" />
            <span>Requested Slot</span>
          </div>
          <p className="font-slab text-base font-extrabold text-white mt-1 tabular-nums">
            {appt.date || 'Unscheduled'}
          </p>
          <p className="font-slab text-lg font-black text-crimson-light leading-tight tabular-nums">
            {appt.timeFrame}
          </p>
        </div>
      </div>

      {/* Middle 2-Column Specs & Package Grid */}
      <div className="p-4 sm:p-6 space-y-5">
        <div className="grid md:grid-cols-2 gap-4">
          {/* Vehicle & Specs Box */}
          <div className="bg-offwhite rounded-xl p-4 border border-slate-200 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                Vehicle &amp; Specs
              </span>
              {appt.mileage > 0 && (
                <span className="text-xs font-bold text-navy tabular-nums">
                  {formatNumberWithCommas(appt.mileage)} mi
                </span>
              )}
            </div>
            <p className="font-slab font-extrabold text-base text-navy">{vehicleTitle}</p>
            {(appt.engine || appt.driveType || appt.fuelType) && (
              <p className="text-xs text-slate-600">
                {[appt.engine, appt.driveType, appt.fuelType].filter(Boolean).join(' · ')}
              </p>
            )}

            {appt.vin ? (
              <div className="flex items-center justify-between gap-2 bg-white border border-slate-200 rounded-lg px-3 py-2">
                <div className="min-w-0">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">VIN</span>
                  <span className="font-mono text-xs font-bold text-navy tracking-wider break-all">
                    {appt.vin}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyVin()}
                  className="inline-flex items-center gap-1 bg-slate-100 hover:bg-navy hover:text-white text-navy text-xs font-bold px-2.5 py-1.5 rounded-lg transition-colors shrink-0"
                >
                  {copiedVin ? (
                    <>
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <ClipboardCopy className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Copy VIN</span>
                    </>
                  )}
                </button>
              </div>
            ) : (
              <p className="text-xs text-slate-400 italic">No VIN provided</p>
            )}
          </div>

          {/* Package & Add-Ons Box */}
          <div className="bg-offwhite rounded-xl p-4 border border-slate-200 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                Package &amp; Preferences
              </span>
              <span className="text-xs font-extrabold text-crimson tabular-nums">
                ${formatCurrency(appt.laborPrice)} Labor
              </span>
            </div>
            <p className="font-slab font-extrabold text-base text-navy">{appt.packageType}</p>
            <div className="text-xs text-slate-700 space-y-1">
              <p>
                <strong className="text-navy">Oil Type:</strong> {appt.oilType}
              </p>
              <p>
                <strong className="text-navy">Parts:</strong> {appt.partsOption}
              </p>
              {appt.partBrandPreferences && (
                <p className="bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5 text-amber-950">
                  <strong className="text-navy">Brand Prefs (not guaranteed):</strong>{' '}
                  {appt.partBrandPreferences}
                </p>
              )}
            </div>

            {appt.addons.length > 0 && (
              <div className="pt-1">
                <span className="text-[11px] font-bold text-emerald-700 block mb-1">
                  $0.00 FREE Labor Add-Ons:
                </span>
                <ul className="space-y-1 text-xs text-slate-700">
                  {appt.addons.map((addon) => {
                    let supplyTag = '';
                    if (addon === ZERO_LABOR_ADDONS[0].value) {
                      const s = resolveAddonSupply(appt.airFilterSupply, appt.partsOption);
                      supplyTag =
                        s === 'customer' ? 'Customer Providing Own' : 'Mechanic Quoting Part';
                    } else if (addon === ZERO_LABOR_ADDONS[1].value) {
                      const s = resolveAddonSupply(appt.wiperSupply, appt.partsOption);
                      supplyTag =
                        s === 'customer' ? 'Customer Providing Own' : 'Mechanic Quoting Parts';
                    }
                    return (
                      <li key={addon} className="flex flex-wrap items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>{addon}</span>
                        {supplyTag && (
                          <span
                            className={`text-[10px] font-extrabold px-2 py-0.5 rounded border ${
                              supplyTag.includes('Customer')
                                ? 'bg-slate-100 text-slate-700 border-slate-300'
                                : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            }`}
                          >
                            {supplyTag}
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            {appt.notes && (
              <div className="bg-white border border-slate-200 rounded-lg p-2.5 text-xs text-slate-700 mt-1">
                <strong className="text-navy">Customer Note:</strong> {appt.notes}
              </div>
            )}

            {appt.customerDeclineNote && (
              <div className="bg-orange-50 border border-orange-200 rounded-lg p-2.5 text-xs text-orange-900 mt-1 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-orange-600 shrink-0 mt-0.5" />
                <div>
                  <strong>Customer Decline Note:</strong> {appt.customerDeclineNote}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* VIN Factory Parts & Service Specs Decoder */}
        <VinPartsDecoderPanel
          appointment={appt}
          onApplySpecsToInvoice={handleApplySpecsToInvoice}
          onShowToast={onShowToast}
        />

        {/* Live Itemized Invoice & Quote Workbench */}
        <div className="rounded-xl border-2 border-navy/15 bg-slate-50/80 p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Wrench className="w-4 h-4 text-crimson" aria-hidden="true" />
              <h4 className="font-slab font-extrabold text-sm sm:text-base text-navy">
                Itemized Invoice &amp; Quote Builder
              </h4>
            </div>
            <span className="text-xs text-slate-500">
              Updates customer&apos;s My Appointments card &amp; live alert banner instantly
            </span>
          </div>

          {(appt.applyLoyaltyReward || appt.referralCodeUsed) && (
            <div className="rounded-xl bg-amber-50 border border-amber-300 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950">
              <div className="space-y-0.5">
                <p className="font-extrabold">
                  Loyalty / Referral Discounts Attached:
                  {appt.applyLoyaltyReward ? ' -$35.00 Loyalty Reward' : ''}
                  {appt.applyLoyaltyReward && appt.referralCodeUsed ? ' ·' : ''}
                  {appt.referralCodeUsed ? ` -$5.00 Referral (${appt.referralCodeUsed})` : ''}
                </p>
                <p className="text-[11px] text-amber-900">
                  Suggested net labor after discounts: $
                  {formatCurrency(
                    computeLoyaltyDiscounts({
                      laborPrice: appt.packageType === 'Basic Service' ? 35 : 50,
                      applyLoyaltyReward: Boolean(appt.applyLoyaltyReward),
                      hasValidReferralCode: Boolean(appt.referralCodeUsed),
                    }).estimatedLaborAfterDiscounts
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  const discounted = computeLoyaltyDiscounts({
                    laborPrice: appt.packageType === 'Basic Service' ? 35 : 50,
                    applyLoyaltyReward: Boolean(appt.applyLoyaltyReward),
                    hasValidReferralCode: Boolean(appt.referralCodeUsed),
                  }).estimatedLaborAfterDiscounts;
                  setLaborInput(String(discounted));
                }}
                className="bg-navy hover:bg-navy-light text-white font-bold text-[11px] px-3 py-1.5 rounded-lg whitespace-nowrap transition-colors"
              >
                Apply Discount to Labor Field
              </button>
            </div>
          )}

          <ItemizedInvoiceBuilder
            appointment={appt}
            laborInput={laborInput}
            onLaborInputChange={setLaborInput}
            distanceInput={distanceInput}
            onDistanceInputChange={setDistanceInput}
            manualTravelFeeInput={manualTravelFeeInput}
            onManualTravelFeeChange={setManualTravelFeeInput}
            travelFeeWaived={travelFeeWaived}
            onTravelFeeWaivedChange={setTravelFeeWaived}
            travelBreakdown={travelBreakdown}
            quoteLineItems={quoteLineItems}
            onChangeLineItems={setQuoteLineItems}
            mechanicNote={mechanicNote}
            onMechanicNoteChange={setMechanicNote}
          />

          {quoteError && (
            <div
              role="alert"
              className="rounded-xl bg-red-50 border border-red-300 px-3.5 py-2.5 text-xs font-bold text-red-900"
            >
              {quoteError}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              disabled={savingQuote}
              onClick={() => void handleSubmitQuote()}
              className="inline-flex items-center justify-center gap-2 bg-crimson hover:bg-crimson-dark disabled:opacity-60 text-white font-extrabold text-xs sm:text-sm px-4 py-2.5 rounded-xl shadow transition-colors"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
              <span>
                {savingQuote
                  ? 'Finalizing & Sending Quote...'
                  : normStatus === 'Quoted'
                    ? 'Update & Resend Final Quote'
                    : 'Finalize & Send Quote'}
              </span>
            </button>

            {normStatus === 'Quoted' && (
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-lg">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                <span>Quote Live on Customer Account</span>
              </span>
            )}

            {phoneDigits && (
              <a
                href={smsHref}
                className="inline-flex items-center justify-center gap-1.5 bg-white hover:bg-slate-100 text-navy border border-slate-300 font-bold text-xs sm:text-sm px-3.5 py-2.5 rounded-xl transition-colors"
              >
                <MessageSquare className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                <span>Text Quote (SMS)</span>
              </a>
            )}

            <button
              type="button"
              onClick={() => void handleCopySms()}
              className="inline-flex items-center justify-center gap-1.5 bg-white hover:bg-slate-100 text-navy border border-slate-300 font-bold text-xs sm:text-sm px-3.5 py-2.5 rounded-xl transition-colors"
            >
              {copiedSms ? (
                <>
                  <Check className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                  <span>Copied SMS</span>
                </>
              ) : (
                <>
                  <ClipboardCopy className="w-4 h-4 text-slate-500" aria-hidden="true" />
                  <span>Copy Quote SMS</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() =>
                onOpenEmailPreview({
                  appointment: appt,
                  laborPrice: parsedLabor,
                  partsQuote: parsedParts,
                  quoteLineItems: sanitizeQuoteLineItems(quoteLineItems),
                  mechanicNote,
                  distanceMiles: travelBreakdown.distanceMiles,
                  billableTravelMiles: travelBreakdown.billableTravelMiles,
                  travelRatePerMile: travelBreakdown.travelRatePerMile,
                  finalTravelFee: travelBreakdown.finalTravelFee,
                  travelFeeWaived: travelBreakdown.travelFeeWaived,
                  isOutsideStandardRadius: travelBreakdown.isOutsideStandardRadius,
                })
              }
              className="inline-flex items-center justify-center gap-1.5 bg-white hover:bg-slate-100 text-navy border border-slate-300 font-bold text-xs sm:text-sm px-3.5 py-2.5 rounded-xl transition-colors"
            >
              <Mail className="w-4 h-4 text-blue-600" aria-hidden="true" />
              <span>Email Branded Quote</span>
            </button>
          </div>
        </div>

        {/* Quick Status Controls & Delete */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-slate-500 mr-1">Quick Status:</span>
            <button
              type="button"
              disabled={updatingStatus || normStatus === 'Confirmed'}
              onClick={() => void handleStatusClick('Confirmed')}
              className={`inline-flex items-center gap-1.5 text-xs font-extrabold px-3 py-2 rounded-lg border transition-colors ${
                normStatus === 'Confirmed'
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-emerald-50 hover:bg-emerald-600 text-emerald-800 hover:text-white border-emerald-200'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Confirmed</span>
            </button>

            <button
              type="button"
              disabled={updatingStatus || normStatus === 'En Route'}
              onClick={() => void handleStatusClick('En Route')}
              className={`inline-flex items-center gap-1.5 text-xs font-extrabold px-3 py-2 rounded-lg border transition-colors ${
                normStatus === 'En Route'
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : 'bg-indigo-50 hover:bg-indigo-600 text-indigo-800 hover:text-white border-indigo-200'
              }`}
            >
              <Truck className="w-3.5 h-3.5" aria-hidden="true" />
              <span>En Route</span>
            </button>

            <button
              type="button"
              disabled={updatingStatus || normStatus === 'Completed'}
              onClick={() => void handleStatusClick('Completed')}
              className={`inline-flex items-center gap-1.5 text-xs font-extrabold px-3 py-2 rounded-lg border transition-colors ${
                normStatus === 'Completed'
                  ? 'bg-navy text-white border-navy'
                  : 'bg-slate-100 hover:bg-navy text-navy hover:text-white border-slate-300'
              }`}
            >
              <Check className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Completed</span>
            </button>

            <button
              type="button"
              disabled={updatingStatus || normStatus === 'Cancelled'}
              onClick={() => void handleStatusClick('Cancelled')}
              className={`inline-flex items-center gap-1.5 text-xs font-extrabold px-3 py-2 rounded-lg border transition-colors ${
                normStatus === 'Cancelled'
                  ? 'bg-crimson text-white border-crimson'
                  : 'bg-red-50 hover:bg-crimson text-crimson hover:text-white border-red-200'
              }`}
            >
              <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Cancel</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => onRequestDelete(appt)}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-crimson px-2.5 py-2 rounded-lg hover:bg-red-50 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Delete</span>
          </button>
        </div>

        {/* Driveway Rewards & Referral Fulfillment Bar (Shown when job is Completed) */}
        {normStatus === 'Completed' && (
          <div className="rounded-xl bg-navy/5 border border-navy/15 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <p className="text-xs font-extrabold text-navy flex items-center gap-1.5">
                <Award className="w-4 h-4 text-crimson" aria-hidden="true" />
                <span>Driveway Rewards Auto-Fulfillment</span>
              </p>
              <p className="text-[11px] text-slate-600">
                {matchedMember
                  ? `Loyalty member: ${matchedMember.name} (${matchedMember.stamps}/4 stamps · ${matchedMember.availableRewards} reward${matchedMember.availableRewards === 1 ? '' : 's'})`
                  : 'No loyalty member account matched by UID, email, or phone yet.'}
                {appt.referralCodeUsed && matchedReferrer
                  ? ` · Referrer: ${matchedReferrer.name} (${matchedReferrer.stamps}/4 stamps)`
                  : ''}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={
                  Boolean(appt.loyaltyStampAwarded) ||
                  !matchedMember ||
                  awardingAction === 'customer'
                }
                onClick={async () => {
                  if (!matchedMember) return;
                  setAwardingAction('customer');
                  try {
                    await onAwardLoyaltyStamp(appt, matchedMember);
                  } finally {
                    setAwardingAction(null);
                  }
                }}
                className={`inline-flex items-center gap-1.5 text-xs font-extrabold px-3.5 py-2 rounded-lg transition-colors ${
                  appt.loyaltyStampAwarded
                    ? 'bg-emerald-100 text-emerald-900 border border-emerald-300 cursor-default'
                    : matchedMember
                      ? 'bg-crimson hover:bg-crimson-dark text-white shadow-sm'
                      : 'bg-slate-200 text-slate-500 cursor-not-allowed'
                }`}
              >
                {appt.loyaltyStampAwarded ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                    <span>Customer Stamp Awarded</span>
                  </>
                ) : (
                  <>
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {awardingAction === 'customer'
                        ? 'Awarding...'
                        : 'Award Loyalty Stamp (+1)'}
                    </span>
                  </>
                )}
              </button>

              {appt.referralCodeUsed && (
                <button
                  type="button"
                  disabled={
                    Boolean(appt.referrerStampAwarded) ||
                    !matchedReferrer ||
                    awardingAction === 'referrer'
                  }
                  onClick={async () => {
                    if (!matchedReferrer) return;
                    setAwardingAction('referrer');
                    try {
                      await onAwardReferrerStamp(appt, matchedReferrer);
                    } finally {
                      setAwardingAction(null);
                    }
                  }}
                  className={`inline-flex items-center gap-1.5 text-xs font-extrabold px-3.5 py-2 rounded-lg transition-colors ${
                    appt.referrerStampAwarded
                      ? 'bg-emerald-100 text-emerald-900 border border-emerald-300 cursor-default'
                      : matchedReferrer
                        ? 'bg-navy hover:bg-navy-light text-white shadow-sm'
                        : 'bg-slate-200 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  {appt.referrerStampAwarded ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                      <span>Referrer +1 Stamp Awarded ({appt.referralCodeUsed})</span>
                    </>
                  ) : (
                    <>
                      <Tag className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {awardingAction === 'referrer'
                          ? 'Awarding...'
                          : `Award Referrer +1 Stamp (${appt.referralCodeUsed})`}
                      </span>
                    </>
                  )}
                </button>
              )}

              {appt.applyLoyaltyReward && (
                <button
                  type="button"
                  disabled={
                    Boolean(appt.loyaltyRewardRedeemed) ||
                    !matchedMember ||
                    matchedMember.availableRewards <= 0 ||
                    awardingAction === 'redeem'
                  }
                  onClick={async () => {
                    if (!matchedMember) return;
                    setAwardingAction('redeem');
                    try {
                      await onRedeemAppointmentReward(appt, matchedMember);
                    } finally {
                      setAwardingAction(null);
                    }
                  }}
                  className={`inline-flex items-center gap-1.5 text-xs font-extrabold px-3.5 py-2 rounded-lg transition-colors ${
                    appt.loyaltyRewardRedeemed
                      ? 'bg-amber-100 text-amber-950 border border-amber-300 cursor-default'
                      : matchedMember && matchedMember.availableRewards > 0
                        ? 'bg-amber-500 hover:bg-amber-600 text-white shadow-sm'
                        : 'bg-slate-200 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  <Gift className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {appt.loyaltyRewardRedeemed
                      ? '$35 Reward Redeemed'
                      : awardingAction === 'redeem'
                        ? 'Redeeming...'
                        : 'Mark $35 Reward Redeemed'}
                  </span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </article>
  );
}

export function OwnerDispatchTab({
  appointments,
  loyaltyMembers,
  siteBranding,
  ownerAuthToken,
  getFirebaseIdToken,
  emailServiceStatus,
  highlightAppointmentId,
  onSendQuote,
  onUpdateStatus,
  onAwardLoyaltyStamp,
  onAwardReferrerStamp,
  onRedeemAppointmentReward,
  onRequestDelete,
  onOpenNewBooking,
  onShowToast,
}: OwnerDispatchTabProps) {
  const [statusFilter, setStatusFilter] = useState<OwnerStatusFilter>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [emailPreviewPayload, setEmailPreviewPayload] =
    useState<QuoteEmailModalPayload | null>(null);

  const kpis = useMemo(() => computeOwnerKpis(appointments), [appointments]);

  const filtered = useMemo(
    () => filterOwnerAppointments(appointments, statusFilter, searchQuery),
    [appointments, statusFilter, searchQuery]
  );

  // If jumped to from Schedule tab, reset filter if the card isn't visible under current filter
  useEffect(() => {
    if (!highlightAppointmentId) return;
    const isVisible = filtered.some((a) => a.id === highlightAppointmentId);
    if (!isVisible) {
      setStatusFilter('All');
      setSearchQuery('');
    }
  }, [highlightAppointmentId, filtered]);

  return (
    <section aria-label="Quotes and Dispatch" className="tab-panel-active space-y-6">
      {/* 4 KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white rounded-2xl p-4 sm:p-5 chrome-border border-l-4 border-l-crimson">
          <p className="text-xs font-bold text-slate-500">Needs Quote</p>
          <p className="font-slab text-2xl sm:text-3xl font-black text-crimson mt-1 tabular-nums">
            {kpis.needsQuoteCount}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">Estimate Requested</p>
        </div>

        <div className="bg-white rounded-2xl p-4 sm:p-5 chrome-border border-l-4 border-l-blue-600">
          <p className="text-xs font-bold text-slate-500">Awaiting Approval</p>
          <p className="font-slab text-2xl sm:text-3xl font-black text-blue-700 mt-1 tabular-nums">
            {kpis.awaitingApprovalCount}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">Quoted &amp; Sent</p>
        </div>

        <div className="bg-white rounded-2xl p-4 sm:p-5 chrome-border border-l-4 border-l-emerald-600">
          <p className="text-xs font-bold text-slate-500">Confirmed Upcoming</p>
          <p className="font-slab text-2xl sm:text-3xl font-black text-emerald-700 mt-1 tabular-nums">
            {kpis.confirmedUpcomingCount}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">Confirmed + En Route</p>
        </div>

        <div className="bg-navy text-white rounded-2xl p-4 sm:p-5 shadow-md border border-slate-700">
          <p className="text-xs font-bold text-chrome">Completed / Revenue</p>
          <p className="font-slab text-2xl sm:text-3xl font-black text-white mt-1 tabular-nums">
            ${formatCurrency(kpis.completedRevenue)}
          </p>
          <p className="text-[11px] text-chrome mt-0.5 tabular-nums">
            {kpis.completedCount} job{kpis.completedCount === 1 ? '' : 's'} completed
          </p>
        </div>
      </div>

      {/* Filter Pills + Instant Search Bar */}
      <div className="bg-white rounded-2xl p-4 chrome-border space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 lg:pb-0">
            {FILTER_PILLS.map((pill) => {
              const active = statusFilter === pill.key;
              return (
                <button
                  key={pill.key}
                  type="button"
                  onClick={() => setStatusFilter(pill.key)}
                  className={`whitespace-nowrap shrink-0 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                    active
                      ? 'bg-navy text-white shadow-sm'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                  }`}
                >
                  {pill.label}
                </button>
              );
            })}
          </div>

          <div className="relative w-full lg:w-80 shrink-0">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, phone, code, address, VIN..."
              className="w-full pl-9 pr-3 py-2 bg-offwhite border border-slate-300 rounded-xl text-sm text-navy placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-navy"
            />
          </div>
        </div>
      </div>

      {/* Booking Cards List */}
      {filtered.length === 0 ? (
        <div className="bg-white rounded-2xl p-10 text-center chrome-border space-y-3">
          <p className="font-slab text-xl font-extrabold text-navy">
            {appointments.length === 0
              ? 'No Appointments Yet'
              : 'No Bookings Match Your Filter'}
          </p>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            {appointments.length === 0
              ? 'Incoming customer estimate requests appear here automatically, or you can log a phone/text booking manually right now.'
              : 'Try clearing your search term or selecting the All filter pill.'}
          </p>
          <div className="pt-2 flex flex-wrap items-center justify-center gap-2">
            {appointments.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setStatusFilter('All');
                  setSearchQuery('');
                }}
                className="bg-slate-100 hover:bg-slate-200 text-navy font-bold text-sm px-4 py-2.5 rounded-xl transition-colors"
              >
                Show All Bookings
              </button>
            )}
            <button
              type="button"
              onClick={onOpenNewBooking}
              className="inline-flex items-center gap-2 bg-crimson hover:bg-crimson-dark text-white font-extrabold text-sm px-5 py-2.5 rounded-xl shadow transition-colors"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Add Phone / Walk-In Booking</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((appt) => (
            <DispatchBookingCard
              key={appt.id}
              appt={appt}
              matchedMember={findMemberForAppointment(appt, loyaltyMembers)}
              matchedReferrer={findReferrerForAppointment(appt, loyaltyMembers)}
              highlighted={highlightAppointmentId === appt.id}
              onSendQuote={onSendQuote}
              onUpdateStatus={onUpdateStatus}
              onAwardLoyaltyStamp={onAwardLoyaltyStamp}
              onAwardReferrerStamp={onAwardReferrerStamp}
              onRedeemAppointmentReward={onRedeemAppointmentReward}
              onRequestDelete={onRequestDelete}
              onOpenEmailPreview={setEmailPreviewPayload}
              onShowToast={onShowToast}
            />
          ))}
        </div>
      )}

      <QuoteEmailModal
        payload={emailPreviewPayload}
        siteBranding={siteBranding}
        ownerAuthToken={ownerAuthToken}
        getFirebaseIdToken={getFirebaseIdToken}
        emailServiceStatus={emailServiceStatus}
        onClose={() => setEmailPreviewPayload(null)}
        onShowToast={onShowToast}
      />
    </section>
  );
}
