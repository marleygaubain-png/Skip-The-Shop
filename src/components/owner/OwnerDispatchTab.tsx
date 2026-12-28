import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  CalendarClock,
  Check,
  CheckCircle2,
  ClipboardCopy,
  CreditCard,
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
  Wallet,
  Wrench,
  XCircle,
} from 'lucide-react';
import type {
  Appointment,
  AppointmentStatus,
  DepositPaymentMethod,
  DepositStatus,
  FinalPaymentStatus,
  LoyaltyMember,
  OwnerStatusFilter,
  QuoteLineItems,
  SiteBranding,
  SitePaymentSettings,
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
  computeEffectiveDepositAmount,
  resolveAppointmentDepositState,
} from '../../utils/depositLogic';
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
import type { TravelZoneId } from '../../config/siteConfig';
import {
  calculateZoneTravelFee,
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
  paymentSettings: SitePaymentSettings;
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
    depositRequired: boolean;
    depositAmount: number;
    travelZoneId?: TravelZoneId | null;
    isCustomQuote?: boolean;
    distanceMiles: number | null;
    freeRadiusMiles: number;
    travelRatePerMile: number;
    billableTravelMiles: number;
    calculatedTravelFee: number;
    finalTravelFee: number;
    travelFeeWaived: boolean;
    isOutsideStandardRadius: boolean;
  }) => Promise<void>;
  onRecordDeposit: (params: {
    appointment: Appointment;
    depositStatus: DepositStatus;
    depositPaidAmount: number;
    depositPaymentMethod: DepositPaymentMethod;
    confirmSlot?: boolean;
  }) => Promise<void>;
  onRecordFinalPayment: (params: {
    appointment: Appointment;
    finalPaymentStatus: FinalPaymentStatus;
    finalPaymentMethod: string;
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

function depositBadgeClass(tone: 'emerald' | 'amber' | 'crimson' | 'slate'): string {
  switch (tone) {
    case 'emerald':
      return 'bg-emerald-100 text-emerald-950 border-emerald-300';
    case 'amber':
      return 'bg-amber-100 text-amber-950 border-amber-400';
    case 'crimson':
      return 'bg-red-100 text-red-950 border-red-300';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-300';
  }
}

interface DispatchCardProps {
  appt: Appointment;
  paymentSettings: SitePaymentSettings;
  matchedMember: LoyaltyMember | null;
  matchedReferrer: LoyaltyMember | null;
  highlighted: boolean;
  onSendQuote: OwnerDispatchTabProps['onSendQuote'];
  onRecordDeposit: OwnerDispatchTabProps['onRecordDeposit'];
  onRecordFinalPayment: OwnerDispatchTabProps['onRecordFinalPayment'];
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
  paymentSettings,
  matchedMember,
  matchedReferrer,
  highlighted,
  onSendQuote,
  onRecordDeposit,
  onRecordFinalPayment,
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
  const [travelFeeWaived, setTravelFeeWaived] = useState<boolean>(() =>
    initialTravel.travelFeeWaived
  );
  const [flatTravelFeeInput, setFlatTravelFeeInput] = useState<string>(() =>
    initialTravel.travelFeeWaived || initialTravel.isCustomQuote
      ? ''
      : String(initialTravel.finalTravelFee)
  );
  const [quoteLineItems, setQuoteLineItems] = useState<QuoteLineItems>(() =>
    createDefaultQuoteLineItems(appt)
  );
  const [mechanicNote, setMechanicNote] = useState<string>(appt.mechanicNote || '');

  // Deposit configuration per quote (defaults to site paymentSettings unless already configured on appt)
  const [depositRequiredInput, setDepositRequiredInput] = useState<boolean>(() =>
    appt.depositRequired !== undefined
      ? appt.depositRequired
      : paymentSettings.depositEnabled
  );
  const [depositAmountInput, setDepositAmountInput] = useState<string>(() =>
    appt.depositAmount !== undefined && appt.depositRequired !== undefined
      ? String(appt.depositAmount)
      : String(paymentSettings.defaultDepositAmount)
  );

  const [savingQuote, setSavingQuote] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [recordingPayment, setRecordingPayment] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [awardingAction, setAwardingAction] = useState<string | null>(null);
  const [copiedVin, setCopiedVin] = useState(false);
  const [copiedSms, setCopiedSms] = useState(false);

  useEffect(() => {
    const syncedTravel = resolveAppointmentTravelFields(appt);
    setLaborInput(String(appt.laborPrice ?? (appt.packageType === 'Basic Service' ? 35 : 50)));
    setTravelFeeWaived(syncedTravel.travelFeeWaived);
    setFlatTravelFeeInput(
      syncedTravel.travelFeeWaived || syncedTravel.isCustomQuote
        ? ''
        : String(syncedTravel.finalTravelFee)
    );
    setQuoteLineItems(createDefaultQuoteLineItems(appt));
    setMechanicNote(appt.mechanicNote || '');
    setDepositRequiredInput(
      appt.depositRequired !== undefined
        ? appt.depositRequired
        : paymentSettings.depositEnabled
    );
    setDepositAmountInput(
      appt.depositAmount !== undefined && appt.depositRequired !== undefined
        ? String(appt.depositAmount)
        : String(paymentSettings.defaultDepositAmount)
    );
  }, [
    appt.id,
    appt.laborPrice,
    appt.travelZoneId,
    appt.finalTravelFee,
    appt.travelFeeWaived,
    appt.quoteUpdatedAt,
    appt.updatedAt,
    appt.mechanicNote,
    appt.packageType,
    appt.partsOption,
    appt.depositRequired,
    appt.depositAmount,
    paymentSettings.depositEnabled,
    paymentSettings.defaultDepositAmount,
  ]);

  const parsedLabor = Math.max(0, Math.min(500, parseFloat(laborInput) || 0));
  const parsedFlatTravelRaw =
    flatTravelFeeInput.trim() === '' ? null : parseFloat(flatTravelFeeInput);
  const parsedFlatTravel =
    !travelFeeWaived &&
    parsedFlatTravelRaw !== null &&
    Number.isFinite(parsedFlatTravelRaw) &&
    parsedFlatTravelRaw >= 0
      ? parsedFlatTravelRaw
      : null;

  const travelBreakdown = calculateZoneTravelFee({
    zoneId: initialTravel.zoneId,
    matchedCity: initialTravel.matchedCity,
    waived: travelFeeWaived,
    manualFinalFee: parsedFlatTravel,
  });

  const parsedParts = computeItemizedPartsTotal(quoteLineItems);
  const liveTotal = computeQuoteTotal(
    parsedLabor,
    parsedParts,
    travelBreakdown.finalTravelFee
  );

  const parsedConfiguredDeposit = Math.max(0, Math.min(500, parseFloat(depositAmountInput) || 0));
  const effectiveQuoteDeposit = computeEffectiveDepositAmount({
    totalQuote: liveTotal,
    configuredDepositAmount: parsedConfiguredDeposit,
    depositRequired: depositRequiredInput,
  });
  const effectiveDepositRequired = depositRequiredInput && effectiveQuoteDeposit > 0;

  const depositState = resolveAppointmentDepositState(appt, {
    defaultDepositAmount: paymentSettings.defaultDepositAmount,
    defaultDepositEnabled: paymentSettings.depositEnabled,
  });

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
    zoneId: travelBreakdown.zoneId,
    isCustomQuote: travelBreakdown.isCustomQuote,
    depositRequired: effectiveDepositRequired,
    depositAmount: effectiveQuoteDeposit,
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
        depositRequired: effectiveDepositRequired,
        depositAmount: effectiveQuoteDeposit,
        travelZoneId: travelBreakdown.zoneId,
        isCustomQuote: travelBreakdown.isCustomQuote,
        distanceMiles: null,
        freeRadiusMiles: 0,
        travelRatePerMile: 0,
        billableTravelMiles: 0,
        calculatedTravelFee: travelBreakdown.calculatedTravelFee,
        finalTravelFee: travelBreakdown.finalTravelFee,
        travelFeeWaived: travelBreakdown.travelFeeWaived,
        isOutsideStandardRadius: travelBreakdown.isOutsideStandardRadius,
      });
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Could not send quote to Firestore. Verify Owner Google Sign-In is connected and try again.';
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
          : 'Could not update appointment status. Verify Owner Google Sign-In is connected and try again.';
      setQuoteError(msg);
      onShowToast(msg, 'error');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleQuickDepositRecord = async (params: {
    depositStatus: DepositStatus;
    depositPaidAmount: number;
    depositPaymentMethod: DepositPaymentMethod;
    confirmSlot?: boolean;
    toastMsg: string;
  }) => {
    setRecordingPayment(true);
    try {
      await onRecordDeposit({
        appointment: appt,
        depositStatus: params.depositStatus,
        depositPaidAmount: params.depositPaidAmount,
        depositPaymentMethod: params.depositPaymentMethod,
        confirmSlot: params.confirmSlot,
      });
      onShowToast(params.toastMsg);
    } catch (err) {
      onShowToast(
        err instanceof Error ? err.message : 'Could not update deposit record.',
        'error'
      );
    } finally {
      setRecordingPayment(false);
    }
  };

  const handleQuickFinalPayment = async (
    finalPaymentStatus: FinalPaymentStatus,
    finalPaymentMethod: string
  ) => {
    setRecordingPayment(true);
    try {
      await onRecordFinalPayment({
        appointment: appt,
        finalPaymentStatus,
        finalPaymentMethod,
      });
      onShowToast(
        finalPaymentStatus === 'paid'
          ? `Marked remaining balance paid in full (${finalPaymentMethod})!`
          : 'Marked final balance unpaid.',
        finalPaymentStatus === 'paid' ? 'success' : 'info'
      );
    } catch (err) {
      onShowToast(
        err instanceof Error ? err.message : 'Could not update final payment status.',
        'error'
      );
    } finally {
      setRecordingPayment(false);
    }
  };

  const isZone3 = travelBreakdown.zoneId === 'zone-3';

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
            {(normStatus !== 'Estimate Requested' ||
              depositState.isPaid ||
              depositState.isPendingVerification) && (
              <span
                className={`text-xs font-extrabold px-2.5 py-1 rounded-md border inline-flex items-center gap-1 tabular-nums ${depositBadgeClass(
                  depositState.badgeTone
                )}`}
              >
                <CreditCard className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{depositState.badgeLabel}</span>
              </span>
            )}
            {travelBreakdown.zoneId && (
              <span
                className={`text-xs font-bold px-2.5 py-1 rounded-md border tabular-nums ${
                  travelBreakdown.travelFeeWaived
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : isZone3
                      ? 'bg-amber-100 text-amber-950 border-amber-300'
                      : travelBreakdown.finalTravelFee > 0
                        ? 'bg-red-50 text-crimson border-red-200'
                        : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                }`}
              >
                {travelBreakdown.travelFeeWaived
                  ? 'Travel Waived ($0)'
                  : travelBreakdown.isCustomQuote
                    ? 'Zone 3 · Custom Flat Quote'
                    : isZone3
                      ? `Zone 3 · +$${formatCurrency(travelBreakdown.finalTravelFee)} Flat`
                      : travelBreakdown.finalTravelFee > 0
                        ? `Zone 2 · +$${formatCurrency(travelBreakdown.finalTravelFee)} Flat`
                        : 'Zone 1 · $0 Included'}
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
        {/* Pending P2P Verification Alert Banner */}
        {depositState.isPendingVerification && (
          <div
            role="status"
            className="rounded-xl bg-amber-50 border-2 border-amber-400 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="space-y-1">
              <p className="text-xs sm:text-sm font-extrabold text-amber-950 flex items-center gap-1.5">
                <Wallet className="w-4 h-4 text-amber-700 shrink-0" aria-hidden="true" />
                <span>
                  Customer Reported ${formatCurrency(depositState.depositAmount)} Deposit via{' '}
                  {depositState.depositMethodLabel || 'Transfer'} — Verify &amp; Lock Slot
                </span>
              </p>
              {appt.customerPaymentReference && (
                <p className="text-xs text-amber-900">
                  <strong>Customer Transfer Note / Handle:</strong> {appt.customerPaymentReference}
                </p>
              )}
            </div>
            <button
              type="button"
              disabled={recordingPayment}
              onClick={() =>
                void handleQuickDepositRecord({
                  depositStatus: 'paid',
                  depositPaidAmount: depositState.depositAmount,
                  depositPaymentMethod: appt.depositPaymentMethod || 'manual_owner',
                  confirmSlot: true,
                  toastMsg: `Verified $${formatCurrency(depositState.depositAmount)} deposit & locked ${appt.date} @ ${appt.timeFrame}!`,
                })
              }
              className="inline-flex items-center justify-center gap-1.5 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white font-extrabold text-xs px-4 py-2.5 rounded-xl shrink-0 transition-colors"
            >
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              <span>Verify Deposit &amp; Confirm Slot</span>
            </button>
          </div>
        )}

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
            flatTravelFeeInput={flatTravelFeeInput}
            onFlatTravelFeeChange={setFlatTravelFeeInput}
            travelFeeWaived={travelFeeWaived}
            onTravelFeeWaivedChange={setTravelFeeWaived}
            travelBreakdown={travelBreakdown}
            quoteLineItems={quoteLineItems}
            onChangeLineItems={setQuoteLineItems}
            mechanicNote={mechanicNote}
            onMechanicNoteChange={setMechanicNote}
          />

          {/* Per-Quote Slot Deposit Requirement Controls */}
          <div className="rounded-xl bg-white border border-slate-200 p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <CreditCard className="w-4 h-4 text-crimson" aria-hidden="true" />
                <span className="text-xs sm:text-sm font-extrabold text-navy">
                  Slot Deposit Required to Confirm Quote
                </span>
                {depositState.isPaid && (
                  <span className="text-[11px] font-extrabold px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 border border-emerald-300">
                    Already Paid (${formatCurrency(depositState.depositPaidAmount)})
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-600">
                {effectiveDepositRequired ? (
                  <>
                    Customer pays{' '}
                    <strong className="text-navy tabular-nums">
                      ${formatCurrency(effectiveQuoteDeposit)}
                    </strong>{' '}
                    online via Stripe Checkout to lock {appt.date} @ {appt.timeFrame} · Remaining
                    driveway balance:{' '}
                    <strong className="text-navy tabular-nums">
                      ${formatCurrency(Math.max(0, liveTotal - effectiveQuoteDeposit))}
                    </strong>
                  </>
                ) : (
                  'Deposit waived on this quote — customer can confirm slot in one tap with $0 upfront.'
                )}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setDepositRequiredInput(true);
                  setDepositAmountInput(String(paymentSettings.defaultDepositAmount || 25));
                }}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-extrabold border transition-colors ${
                  depositRequiredInput &&
                  Number(depositAmountInput) === (paymentSettings.defaultDepositAmount || 25)
                    ? 'bg-navy text-white border-navy'
                    : 'bg-offwhite hover:bg-slate-200 text-navy border-slate-300'
                }`}
              >
                ${paymentSettings.defaultDepositAmount || 25} Standard
              </button>
              <button
                type="button"
                onClick={() => {
                  setDepositRequiredInput(true);
                  setDepositAmountInput('50');
                }}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-extrabold border transition-colors ${
                  depositRequiredInput && Number(depositAmountInput) === 50
                    ? 'bg-navy text-white border-navy'
                    : 'bg-offwhite hover:bg-slate-200 text-navy border-slate-300'
                }`}
              >
                $50 Parts Hold
              </button>
              <button
                type="button"
                onClick={() => {
                  setDepositRequiredInput(false);
                  setDepositAmountInput('0');
                }}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-extrabold border transition-colors ${
                  !depositRequiredInput || Number(depositAmountInput) === 0
                    ? 'bg-emerald-700 text-white border-emerald-700'
                    : 'bg-offwhite hover:bg-slate-200 text-slate-700 border-slate-300'
                }`}
              >
                $0 Waive
              </button>
              <div className="inline-flex items-center gap-1 bg-offwhite border border-slate-300 rounded-lg px-2 py-1">
                <span className="text-xs font-bold text-slate-500">$</span>
                <input
                  type="number"
                  min={0}
                  max={500}
                  step="1"
                  aria-label="Custom deposit amount"
                  value={depositRequiredInput ? depositAmountInput : '0'}
                  onChange={(e) => {
                    const val = e.target.value;
                    setDepositAmountInput(val);
                    setDepositRequiredInput((parseFloat(val) || 0) > 0);
                  }}
                  className="w-16 bg-transparent text-xs font-mono font-extrabold text-navy focus:outline-none tabular-nums"
                />
              </div>
            </div>
          </div>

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
                  depositRequired: effectiveDepositRequired,
                  depositAmount: effectiveQuoteDeposit,
                  mechanicNote,
                  zoneId: travelBreakdown.zoneId,
                  isCustomQuote: travelBreakdown.isCustomQuote,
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

        {/* Deposit & Driveway Balance Tracking Strip */}
        {(normStatus === 'Quoted' ||
          normStatus === 'Confirmed' ||
          normStatus === 'En Route' ||
          normStatus === 'Completed' ||
          depositState.isPaid) && (
          <div className="rounded-xl bg-offwhite border border-slate-200 px-4 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="font-extrabold text-navy flex items-center gap-1.5">
                <Wallet className="w-4 h-4 text-crimson" aria-hidden="true" />
                <span>Payments:</span>
              </span>
              <span className="font-semibold text-slate-700 tabular-nums">
                Total:{' '}
                <strong className="text-navy">${formatCurrency(depositState.effectiveTotal)}</strong>
              </span>
              <span className="text-slate-300" aria-hidden="true">·</span>
              <span className="font-semibold text-slate-700 tabular-nums">
                Deposit Paid:{' '}
                <strong className={depositState.isPaid ? 'text-emerald-700' : 'text-slate-700'}>
                  ${formatCurrency(depositState.depositPaidAmount)}
                </strong>
                {depositState.depositMethodLabel ? ` (${depositState.depositMethodLabel})` : ''}
              </span>
              <span className="text-slate-300" aria-hidden="true">·</span>
              <span className="font-semibold text-slate-700 tabular-nums">
                Driveway Balance Due:{' '}
                <strong
                  className={
                    depositState.remainingBalance === 0 ? 'text-emerald-700' : 'text-crimson'
                  }
                >
                  ${formatCurrency(depositState.remainingBalance)}
                </strong>
                {depositState.finalPaymentStatus === 'paid' && depositState.finalPaymentMethod
                  ? ` (Paid — ${depositState.finalPaymentMethod})`
                  : ''}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {normStatus === 'Quoted' &&
                !depositState.isPaid &&
                !depositState.isWaived &&
                depositState.depositAmount > 0 && (
                  <>
                    <button
                      type="button"
                      disabled={recordingPayment}
                      onClick={() =>
                        void handleQuickDepositRecord({
                          depositStatus: 'paid',
                          depositPaidAmount: depositState.depositAmount,
                          depositPaymentMethod: appt.depositPaymentMethod || 'manual_owner',
                          confirmSlot: true,
                          toastMsg: `Recorded $${formatCurrency(depositState.depositAmount)} deposit & confirmed slot!`,
                        })
                      }
                      className="bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white font-extrabold px-3 py-1.5 rounded-lg transition-colors"
                    >
                      Mark ${formatCurrency(depositState.depositAmount)} Deposit Paid &amp; Confirm
                    </button>
                    <button
                      type="button"
                      disabled={recordingPayment}
                      onClick={() =>
                        void handleQuickDepositRecord({
                          depositStatus: 'waived',
                          depositPaidAmount: 0,
                          depositPaymentMethod: 'manual_owner',
                          confirmSlot: false,
                          toastMsg: 'Deposit waived for this quote.',
                        })
                      }
                      className="bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 font-bold px-3 py-1.5 rounded-lg transition-colors"
                    >
                      Waive Deposit
                    </button>
                  </>
                )}

              {(normStatus === 'Confirmed' ||
                normStatus === 'En Route' ||
                normStatus === 'Completed') &&
                (depositState.finalPaymentStatus !== 'paid' ? (
                  <>
                    <button
                      type="button"
                      disabled={recordingPayment}
                      onClick={() => void handleQuickFinalPayment('paid', 'Card / Tap-to-Pay')}
                      className="bg-navy hover:bg-navy-light disabled:opacity-60 text-white font-extrabold px-3 py-1.5 rounded-lg transition-colors"
                    >
                      Mark Balance Paid (Card)
                    </button>
                    <button
                      type="button"
                      disabled={recordingPayment}
                      onClick={() => void handleQuickFinalPayment('paid', 'Cash / Transfer')}
                      className="bg-white hover:bg-slate-100 border border-slate-300 text-navy font-bold px-3 py-1.5 rounded-lg transition-colors"
                    >
                      Mark Paid (Cash / P2P)
                    </button>
                  </>
                ) : (
                  <span className="inline-flex items-center gap-1 text-emerald-800 font-extrabold bg-emerald-100 border border-emerald-300 px-2.5 py-1 rounded-lg">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                    <span>Paid in Full</span>
                  </span>
                ))}
            </div>
          </div>
        )}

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
  paymentSettings,
  getFirebaseIdToken,
  emailServiceStatus,
  highlightAppointmentId,
  onSendQuote,
  onRecordDeposit,
  onRecordFinalPayment,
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
              paymentSettings={paymentSettings}
              matchedMember={findMemberForAppointment(appt, loyaltyMembers)}
              matchedReferrer={findReferrerForAppointment(appt, loyaltyMembers)}
              highlighted={highlightAppointmentId === appt.id}
              onSendQuote={onSendQuote}
              onRecordDeposit={onRecordDeposit}
              onRecordFinalPayment={onRecordFinalPayment}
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
        getFirebaseIdToken={getFirebaseIdToken}
        emailServiceStatus={emailServiceStatus}
        onClose={() => setEmailPreviewPayload(null)}
        onShowToast={onShowToast}
      />
    </section>
  );
}
