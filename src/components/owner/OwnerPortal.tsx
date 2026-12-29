import { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Award,
  CalendarClock,
  ClipboardList,
  CreditCard,
  ExternalLink,
  Image as ImageIcon,
  Inbox,
  LogOut,
  Mail,
  Plus,
  Receipt,
  ShieldCheck,
} from 'lucide-react';
import type {
  Appointment,
  AppointmentStatus,
  AuthorizedAdminEmail,
  BookedSlot,
  ContactMessage,
  DepositPaymentMethod,
  DepositStatus,
  FinalPaymentStatus,
  LoyaltyMember,
  OwnerTabKey,
  QuoteLineItems,
  SiteBranding,
  SitePaymentSettings,
  ToastMessage,
  WebsiteReview,
} from '../../types/booking';
import { auth } from '../../firebase';
import { DEFAULT_MECHANIC_NAME } from '../../utils/constants';
import { resolveAppointmentDepositState } from '../../utils/depositLogic';
import {
  fetchEmailServiceStatus,
  sendCustomerEmailViaApi,
  type EmailServiceStatus,
} from '../../utils/emailDeliveryClient';
import {
  OWNER_TAB_STORAGE_KEY,
  resolveInitialOwnerTab,
} from '../../utils/navigationState';
import { computeOwnerKpis } from '../../utils/ownerLogic';
import type { StripeCheckoutClientStatus } from '../../utils/paymentClient';
import {
  buildBrandedQuoteEmail,
  buildStatusUpdateEmail,
  resolveEmailLogoUrl,
} from '../../utils/quoteEmailTemplate';
import type { TravelZoneId } from '../../config/siteConfig';
import { resolveAppointmentTravelFields } from '../../utils/travelFeeLogic';
import { BrandLogo } from '../BrandLogo';
import { OwnerDispatchTab } from './OwnerDispatchTab';
import { OwnerScheduleTab } from './OwnerScheduleTab';
import { OwnerAccountingTab } from './OwnerAccountingTab';
import { OwnerInboxReviewsTab } from './OwnerInboxReviewsTab';
import { OwnerLoyaltyTab } from './OwnerLoyaltyTab';
import { OwnerPaymentsStaffTab } from './OwnerPaymentsStaffTab';
import { OwnerBrandingTab } from './OwnerBrandingTab';
import { OwnerLoginGate } from './OwnerLoginGate';
import {
  DeleteBookingModal,
  DeleteLoyaltyMemberModal,
  EditLoyaltyMemberModal,
  NewBookingModal,
  ResetDbModal,
} from './OwnerModals';

interface OwnerPortalProps {
  user: User | null;
  authLoading?: boolean;
  authPopupFallbackNeeded?: boolean;
  isVerifiedOwner: boolean;
  appointments: Appointment[];
  bookedSlots: BookedSlot[];
  loyaltyMembers: LoyaltyMember[];
  contactMessages: ContactMessage[];
  websiteReviews: WebsiteReview[];
  siteBranding: SiteBranding;
  paymentSettings: SitePaymentSettings;
  stripeStatus: StripeCheckoutClientStatus;
  authorizedAdmins: AuthorizedAdminEmail[];
  toasts: ToastMessage[];
  onSignInWithGoogle: () => Promise<void> | void;
  onSignOut: () => Promise<void> | void;
  onBackToCustomer: () => void;
  onCreateOwnerBooking: (draft: Omit<Appointment, 'id'>) => Promise<void>;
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
    distanceMiles?: number | null;
    freeRadiusMiles?: number;
    travelRatePerMile?: number;
    billableTravelMiles?: number;
    calculatedTravelFee?: number;
    finalTravelFee?: number;
    travelFeeWaived?: boolean;
    isOutsideStandardRadius?: boolean;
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
  onManualAdjustStamps: (member: LoyaltyMember, delta: 1 | -1) => Promise<void>;
  onManualRedeemReward: (member: LoyaltyMember) => Promise<void>;
  onEditLoyaltyMember: (updatedMember: LoyaltyMember) => Promise<void>;
  onDeleteLoyaltyMember: (member: LoyaltyMember) => Promise<void>;
  onDeleteBooking: (appointment: Appointment) => Promise<void>;
  onDeleteContactMessage: (messageId: string) => Promise<void>;
  onDeleteWebsiteReview: (reviewId: string) => Promise<void>;
  onBlockSlot: (date: string, timeFrame: string) => Promise<void>;
  onUnblockSlot: (date: string, timeFrame: string) => Promise<void>;
  onBulkBlockOpen: (date: string, timeFrames: string[]) => Promise<void>;
  onBulkUnblockManual: (date: string, timeFrames: string[]) => Promise<void>;
  onSavePaymentSettings: (settings: SitePaymentSettings) => Promise<void>;
  onAddAdminEmail: (params: {
    email: string;
    name: string;
    roleTitle: string;
    receiveAlerts: boolean;
  }) => Promise<void>;
  onRemoveAdminEmail: (email: string) => Promise<void>;
  onRefreshStripeStatus: () => Promise<void>;
  onPublishBranding: (branding: SiteBranding) => Promise<void>;
  onResetDatabase: (options?: {
    includeLoyalty?: boolean;
    includeReviews?: boolean;
  }) => Promise<void>;
  onShowToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

const OWNER_AUTO_EMAIL_STORAGE_KEY = 'sts_owner_auto_email_v1';

function loadInitialOwnerAutoEmail(): boolean {
  try {
    const raw = window.localStorage.getItem(OWNER_AUTO_EMAIL_STORAGE_KEY);
    if (raw === 'false') return false;
    return true;
  } catch {
    return true;
  }
}

function loadInitialOwnerTab(): OwnerTabKey {
  try {
    return resolveInitialOwnerTab(window.sessionStorage.getItem(OWNER_TAB_STORAGE_KEY));
  } catch {
    return 'dispatch';
  }
}

function resolveDeliverableEmailLogoUrl(customLogoDataUrl?: string, origin?: string): string {
  const trimmed = (customLogoDataUrl || '').trim();
  if (trimmed.startsWith('data:image/') && trimmed.length > 60_000) {
    return resolveEmailLogoUrl('', origin);
  }
  return resolveEmailLogoUrl(trimmed, origin);
}

export function OwnerPortal({
  user,
  authLoading = false,
  authPopupFallbackNeeded = false,
  isVerifiedOwner,
  appointments,
  bookedSlots,
  loyaltyMembers,
  contactMessages,
  websiteReviews,
  siteBranding,
  paymentSettings,
  stripeStatus,
  authorizedAdmins,
  toasts,
  onSignInWithGoogle,
  onSignOut,
  onBackToCustomer,
  onCreateOwnerBooking,
  onSendQuote,
  onRecordDeposit,
  onRecordFinalPayment,
  onUpdateStatus,
  onAwardLoyaltyStamp,
  onAwardReferrerStamp,
  onRedeemAppointmentReward,
  onManualAdjustStamps,
  onManualRedeemReward,
  onEditLoyaltyMember,
  onDeleteLoyaltyMember,
  onDeleteBooking,
  onDeleteContactMessage,
  onDeleteWebsiteReview,
  onBlockSlot,
  onUnblockSlot,
  onBulkBlockOpen,
  onBulkUnblockManual,
  onSavePaymentSettings,
  onAddAdminEmail,
  onRemoveAdminEmail,
  onRefreshStripeStatus,
  onPublishBranding,
  onResetDatabase,
  onShowToast,
}: OwnerPortalProps) {
  const [activeTab, setActiveTab] = useState<OwnerTabKey>(loadInitialOwnerTab);
  const [autoEmailEnabled, setAutoEmailEnabled] = useState<boolean>(loadInitialOwnerAutoEmail);
  const [emailServiceStatus, setEmailServiceStatus] = useState<EmailServiceStatus>({
    checked: false,
    configured: false,
    provider: null,
  });
  const [highlightAppointmentId, setHighlightAppointmentId] = useState<string | null>(null);
  const [newBookingOpen, setNewBookingOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Appointment | null>(null);
  const [editMemberTarget, setEditMemberTarget] = useState<LoyaltyMember | null>(null);
  const [deleteMemberTarget, setDeleteMemberTarget] = useState<LoyaltyMember | null>(null);
  const [resetDbOpen, setResetDbOpen] = useState(false);

  const kpis = useMemo(() => computeOwnerKpis(appointments), [appointments]);
  const pendingVerificationCount = useMemo(
    () => appointments.filter((a) => a.depositStatus === 'pending_verification').length,
    [appointments]
  );

  useEffect(() => {
    try {
      window.sessionStorage.setItem(OWNER_TAB_STORAGE_KEY, activeTab);
    } catch {
      // Ignore storage quota errors
    }
  }, [activeTab]);

  useEffect(() => {
    try {
      window.localStorage.setItem(OWNER_AUTO_EMAIL_STORAGE_KEY, String(autoEmailEnabled));
    } catch {
      // Ignore storage quota errors
    }
  }, [autoEmailEnabled]);

  const getFirebaseIdToken = useCallback(
    async (forceRefresh = false): Promise<string | undefined> => {
      const activeUser = user ?? auth.currentUser;
      if (!activeUser) return undefined;
      try {
        return await activeUser.getIdToken(forceRefresh);
      } catch {
        return undefined;
      }
    },
    [user]
  );

  const refreshEmailServiceStatus = useCallback(async () => {
    if (!isVerifiedOwner || (!user && !auth.currentUser)) {
      setEmailServiceStatus({ checked: false, configured: false, provider: null });
      return;
    }
    const firebaseIdToken = await getFirebaseIdToken(false);
    let status = await fetchEmailServiceStatus(firebaseIdToken);
    if (!status.configured && (user || auth.currentUser)) {
      const freshToken = await getFirebaseIdToken(true);
      if (freshToken && freshToken !== firebaseIdToken) {
        status = await fetchEmailServiceStatus(freshToken);
      }
    }
    setEmailServiceStatus(status);
  }, [isVerifiedOwner, user, getFirebaseIdToken]);

  useEffect(() => {
    void refreshEmailServiceStatus();
  }, [refreshEmailServiceStatus]);

  const refreshAllIntegrationStatuses = useCallback(async () => {
    await Promise.all([onRefreshStripeStatus(), refreshEmailServiceStatus()]);
  }, [onRefreshStripeStatus, refreshEmailServiceStatus]);

  const handleSelectOwnerTab = useCallback((tab: OwnerTabKey) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleSendQuoteWithAutoEmail = useCallback<OwnerPortalProps['onSendQuote']>(
    async (params) => {
      await onSendQuote(params);

      const recipientEmail = (params.appointment.email || '').trim();
      if (!autoEmailEnabled || !recipientEmail) {
        return;
      }
      const firebaseIdToken = await getFirebaseIdToken();
      if (!firebaseIdToken) {
        return;
      }

      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      const vehicleTitle =
        `${params.appointment.year} ${params.appointment.make} ${params.appointment.model}`.trim() ||
        'Your Vehicle';
      const resolvedTravel = resolveAppointmentTravelFields(params.appointment);

      const built = buildBrandedQuoteEmail({
        email: recipientEmail,
        customerName: params.appointment.customerName,
        code: params.appointment.code,
        vehicleTitle,
        engine: params.appointment.engine,
        address: params.appointment.address,
        date: params.appointment.date,
        timeFrame: params.appointment.timeFrame,
        packageType: params.appointment.packageType,
        oilType: params.appointment.oilType,
        partsOption: params.appointment.partsOption,
        airFilterSupply: params.appointment.airFilterSupply,
        wiperSupply: params.appointment.wiperSupply,
        partBrandPreferences: params.appointment.partBrandPreferences,
        addons: params.appointment.addons,
        laborPrice: params.laborPrice,
        partsQuote: params.partsQuote,
        zoneId:
          params.travelZoneId !== undefined ? params.travelZoneId : resolvedTravel.zoneId,
        isCustomQuote: params.isCustomQuote ?? resolvedTravel.isCustomQuote,
        finalTravelFee: params.finalTravelFee ?? resolvedTravel.finalTravelFee,
        travelFeeWaived: params.travelFeeWaived ?? resolvedTravel.travelFeeWaived,
        quoteLineItems: params.quoteLineItems ?? params.appointment.quoteLineItems ?? null,
        depositRequired: params.depositRequired,
        depositAmount: params.depositAmount,
        mechanicNote: params.mechanicNote,
        ownerName: siteBranding.mechanicName?.trim() || DEFAULT_MECHANIC_NAME,
        logoUrl: resolveDeliverableEmailLogoUrl(siteBranding.logoDataUrl, origin),
        siteUrl: origin,
      });

      let res = await sendCustomerEmailViaApi({
        firebaseIdToken,
        to: built.to,
        subject: built.subject,
        html: built.html,
        plainText: built.plainText,
      });
      if (!res.sent && res.status === 401) {
        const refreshedToken = await getFirebaseIdToken(true);
        if (refreshedToken) {
          res = await sendCustomerEmailViaApi({
            firebaseIdToken: refreshedToken,
            to: built.to,
            subject: built.subject,
            html: built.html,
            plainText: built.plainText,
          });
        }
      }

      if (res.sent) {
        setEmailServiceStatus({
          checked: true,
          configured: true,
          provider: res.provider,
        });
        onShowToast(`Quote emailed automatically to ${recipientEmail}!`);
      } else if (!res.configured) {
        setEmailServiceStatus({ checked: true, configured: false, provider: null });
      } else if (res.error) {
        onShowToast(`Quote saved, but auto-email failed: ${res.error}`, 'error');
      }
    },
    [
      onSendQuote,
      autoEmailEnabled,
      getFirebaseIdToken,
      siteBranding.mechanicName,
      siteBranding.logoDataUrl,
      onShowToast,
    ]
  );

  const handleUpdateStatusWithAutoEmail = useCallback<OwnerPortalProps['onUpdateStatus']>(
    async (appointment, newStatus) => {
      await onUpdateStatus(appointment, newStatus);

      if (
        newStatus !== 'Confirmed' &&
        newStatus !== 'En Route' &&
        newStatus !== 'Completed' &&
        newStatus !== 'Cancelled'
      ) {
        return;
      }

      const recipientEmail = (appointment.email || '').trim();
      if (!autoEmailEnabled || !recipientEmail) {
        return;
      }
      const firebaseIdToken = await getFirebaseIdToken();
      if (!firebaseIdToken) {
        return;
      }

      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      const vehicleTitle =
        `${appointment.year} ${appointment.make} ${appointment.model}`.trim() || 'Your Vehicle';
      const resolvedTravel = resolveAppointmentTravelFields(appointment);
      const depositState = resolveAppointmentDepositState({
        ...appointment,
        status: newStatus,
      });

      const built = buildStatusUpdateEmail({
        email: recipientEmail,
        customerName: appointment.customerName,
        code: appointment.code,
        status: newStatus,
        vehicleTitle,
        engine: appointment.engine,
        address: appointment.address,
        date: appointment.date,
        timeFrame: appointment.timeFrame,
        packageType: appointment.packageType,
        oilType: appointment.oilType,
        totalQuote: appointment.totalQuote,
        laborPrice: appointment.laborPrice,
        partsQuote: appointment.partsQuote,
        finalTravelFee: resolvedTravel.finalTravelFee,
        depositPaidAmount: depositState.depositPaidAmount,
        remainingBalance: depositState.remainingBalance,
        mechanicNote: appointment.mechanicNote,
        ownerName: siteBranding.mechanicName?.trim() || DEFAULT_MECHANIC_NAME,
        logoUrl: resolveDeliverableEmailLogoUrl(siteBranding.logoDataUrl, origin),
        siteUrl: origin,
      });

      let res = await sendCustomerEmailViaApi({
        firebaseIdToken,
        to: built.to,
        subject: built.subject,
        html: built.html,
        plainText: built.plainText,
      });
      if (!res.sent && res.status === 401) {
        const refreshedToken = await getFirebaseIdToken(true);
        if (refreshedToken) {
          res = await sendCustomerEmailViaApi({
            firebaseIdToken: refreshedToken,
            to: built.to,
            subject: built.subject,
            html: built.html,
            plainText: built.plainText,
          });
        }
      }

      if (res.sent) {
        setEmailServiceStatus({
          checked: true,
          configured: true,
          provider: res.provider,
        });
        onShowToast(`${newStatus} update emailed automatically to ${recipientEmail}!`);
      } else if (!res.configured) {
        setEmailServiceStatus({ checked: true, configured: false, provider: null });
      } else if (res.error) {
        onShowToast(`Status updated, but auto-email failed: ${res.error}`, 'error');
      }
    },
    [
      onUpdateStatus,
      autoEmailEnabled,
      getFirebaseIdToken,
      siteBranding.mechanicName,
      siteBranding.logoDataUrl,
      onShowToast,
    ]
  );

  const handleJumpToAppointment = useCallback((appointmentId: string) => {
    setActiveTab('dispatch');
    setHighlightAppointmentId(appointmentId);
    setTimeout(() => {
      const el = document.getElementById(`owner-appt-card-${appointmentId}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 80);
  }, []);

  // Mandatory single-step Google login gate: require verified primary owner or authorized staff email
  if (authLoading || !user || !isVerifiedOwner) {
    return (
      <OwnerLoginGate
        user={user}
        authLoading={authLoading}
        authPopupFallbackNeeded={authPopupFallbackNeeded}
        siteBranding={siteBranding}
        onSignInWithGoogle={onSignInWithGoogle}
        onSignOut={onSignOut}
        onBackToCustomer={onBackToCustomer}
      />
    );
  }

  const dispatchBadgeCount = kpis.needsQuoteCount + pendingVerificationCount;

  return (
    <div className="min-h-screen flex flex-col bg-offwhite text-slate-900">
      <header className="sticky top-0 z-40 navy-enamel-bar text-white">
        <div className="enamel-red-stripe" />

        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center justify-between gap-2.5 py-3">
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <BrandLogo
                variant="dark-surface"
                customLogoUrl={siteBranding.logoDataUrl}
                className="h-10 w-10 sm:h-12 sm:w-12 shrink-0"
              />
              <div className="min-w-0">
                <h1 className="font-slab font-extrabold text-xs sm:text-base tracking-wide text-white truncate">
                  SKIP THE SHOP <span className="text-crimson-light">L.L.C.</span>{' '}
                  <span className="hidden sm:inline font-condensed tracking-wider text-chrome-light font-bold">
                    — OWNER &amp; DISPATCH
                  </span>
                </h1>
                <div className="flex items-center gap-2 text-[11px] text-chrome">
                  <span className="w-2 h-2 rounded-full shrink-0 bg-emerald-400" />
                  <span className="truncate">
                    Live Cloud Sync · <strong className="text-white">{user.email}</strong>
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
              <div className="hidden xl:flex items-center gap-2 mr-1 text-xs font-bold">
                <span className="px-2.5 py-1 rounded-lg bg-crimson/20 border border-crimson/50 text-red-100 tabular-nums">
                  Needs Quote: {kpis.needsQuoteCount}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-100 tabular-nums">
                  Confirmed: {kpis.confirmedUpcomingCount}
                </span>
              </div>

              <button
                type="button"
                onClick={onBackToCustomer}
                className="inline-flex items-center gap-1.5 bg-navy-light/60 hover:bg-navy-light border border-chrome-dark/40 text-chrome-light hover:text-white font-bold text-xs px-2.5 sm:px-3 py-2 rounded-lg transition-colors whitespace-nowrap"
              >
                <ExternalLink className="w-3.5 h-3.5 text-crimson-light" aria-hidden="true" />
                <span>Customer Site</span>
              </button>

              <button
                type="button"
                onClick={() => void onSignOut()}
                className="inline-flex items-center gap-1.5 bg-navy-light/60 hover:bg-navy-light border border-chrome-dark/40 text-chrome-light hover:text-white font-bold text-xs px-2.5 sm:px-3 py-2 rounded-lg transition-colors whitespace-nowrap"
                title="Sign out of the Owner & Dispatch Portal"
              >
                <LogOut className="w-3.5 h-3.5 text-crimson-light" aria-hidden="true" />
                <span>Sign Out</span>
              </button>

              <button
                type="button"
                onClick={() => setNewBookingOpen(true)}
                className="btn-enamel-red inline-flex items-center gap-1.5 font-extrabold text-xs px-3 sm:px-4 py-2 rounded-lg whitespace-nowrap"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>New Booking</span>
              </button>
            </div>
          </div>

          {/* 7-Tab Command Bar */}
          <nav
            aria-label="Owner Portal Tabs"
            className="flex items-center gap-1 sm:gap-1.5 overflow-x-auto no-scrollbar py-2 border-t border-charcoal-border"
          >
            <button
              type="button"
              onClick={() => handleSelectOwnerTab('dispatch')}
              aria-current={activeTab === 'dispatch' ? 'page' : undefined}
              className={`whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold transition-colors ${
                activeTab === 'dispatch'
                  ? 'bg-white text-charcoal shadow-sm'
                  : 'text-slate-300 hover:text-white hover:bg-charcoal-surface'
              }`}
            >
              <ClipboardList className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
              <span>Quotes &amp; Dispatch</span>
              {dispatchBadgeCount > 0 && (
                <span className="min-w-[18px] h-4.5 px-1.5 rounded-full bg-crimson text-white text-[10px] font-black inline-flex items-center justify-center tabular-nums">
                  {dispatchBadgeCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => handleSelectOwnerTab('schedule')}
              aria-current={activeTab === 'schedule' ? 'page' : undefined}
              className={`whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold transition-colors ${
                activeTab === 'schedule'
                  ? 'bg-white text-charcoal shadow-sm'
                  : 'text-slate-300 hover:text-white hover:bg-charcoal-surface'
              }`}
            >
              <CalendarClock className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
              <span>Schedule</span>
            </button>

            <button
              type="button"
              onClick={() => handleSelectOwnerTab('accounting')}
              aria-current={activeTab === 'accounting' ? 'page' : undefined}
              className={`whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold transition-colors ${
                activeTab === 'accounting'
                  ? 'bg-white text-charcoal shadow-sm'
                  : 'text-slate-300 hover:text-white hover:bg-charcoal-surface'
              }`}
            >
              <Receipt className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
              <span>Accounting</span>
              {appointments.length > 0 && (
                <span className="min-w-[18px] h-4.5 px-1.5 rounded-full bg-slate-700 text-white text-[10px] font-black inline-flex items-center justify-center tabular-nums">
                  {appointments.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => handleSelectOwnerTab('inbox')}
              aria-current={activeTab === 'inbox' ? 'page' : undefined}
              className={`whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold transition-colors ${
                activeTab === 'inbox'
                  ? 'bg-white text-charcoal shadow-sm'
                  : 'text-slate-300 hover:text-white hover:bg-charcoal-surface'
              }`}
            >
              <Inbox className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
              <span>Inbox &amp; Reviews</span>
              {contactMessages.length > 0 && (
                <span className="min-w-[18px] h-4.5 px-1.5 rounded-full bg-crimson text-white text-[10px] font-black inline-flex items-center justify-center tabular-nums">
                  {contactMessages.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => handleSelectOwnerTab('loyalty')}
              aria-current={activeTab === 'loyalty' ? 'page' : undefined}
              className={`whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold transition-colors ${
                activeTab === 'loyalty'
                  ? 'bg-white text-charcoal shadow-sm'
                  : 'text-slate-300 hover:text-white hover:bg-charcoal-surface'
              }`}
            >
              <Award className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
              <span>Loyalty</span>
              {loyaltyMembers.length > 0 && (
                <span className="min-w-[18px] h-4.5 px-1.5 rounded-full bg-amber-400 text-charcoal text-[10px] font-black inline-flex items-center justify-center tabular-nums">
                  {loyaltyMembers.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => handleSelectOwnerTab('payments')}
              aria-current={activeTab === 'payments' ? 'page' : undefined}
              className={`whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold transition-colors ${
                activeTab === 'payments'
                  ? 'bg-white text-charcoal shadow-sm'
                  : 'text-slate-300 hover:text-white hover:bg-charcoal-surface'
              }`}
            >
              <CreditCard className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
              <span>Payments &amp; Staff</span>
            </button>

            <button
              type="button"
              onClick={() => handleSelectOwnerTab('branding')}
              aria-current={activeTab === 'branding' ? 'page' : undefined}
              className={`whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold transition-colors ${
                activeTab === 'branding'
                  ? 'bg-white text-charcoal shadow-sm'
                  : 'text-slate-300 hover:text-white hover:bg-charcoal-surface'
              }`}
            >
              <ImageIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
              <span>Photos &amp; Bio</span>
            </button>
          </nav>
        </div>
      </header>

      {/* Live Status & Auto-Email Bar */}
      <div className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-700">
            <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-800">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
              <span>Live Cloud Sync</span>
            </span>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <CreditCard
                className={`w-3.5 h-3.5 shrink-0 ${
                  stripeStatus.configured ? 'text-emerald-600' : 'text-amber-600'
                }`}
                aria-hidden="true"
              />
              <span>
                Stripe Deposits:{' '}
                {stripeStatus.configured ? (
                  <strong className="text-emerald-700">
                    Active ({(stripeStatus.mode || 'live').toUpperCase()})
                  </strong>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleSelectOwnerTab('payments')}
                    className="underline font-bold text-amber-800 hover:text-crimson"
                  >
                    Configure in Payments &amp; Staff
                  </button>
                )}
              </span>
            </span>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <Mail
                className={`w-3.5 h-3.5 shrink-0 ${
                  emailServiceStatus.configured ? 'text-emerald-600' : 'text-amber-600'
                }`}
                aria-hidden="true"
              />
              <span>
                Emails:{' '}
                {emailServiceStatus.configured ? (
                  <strong className="text-emerald-700">
                    Active ({emailServiceStatus.provider?.toUpperCase()})
                  </strong>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleSelectOwnerTab('payments')}
                    className="underline font-bold text-amber-800 hover:text-crimson"
                  >
                    Configure in Payments &amp; Staff
                  </button>
                )}
              </span>
            </span>
          </div>

          <label className="inline-flex items-center gap-2 self-start sm:self-auto cursor-pointer select-none font-bold text-navy">
            <input
              type="checkbox"
              checked={autoEmailEnabled}
              onChange={(e) => {
                setAutoEmailEnabled(e.target.checked);
                onShowToast(
                  e.target.checked
                    ? 'Automatic customer status & quote emails turned ON.'
                    : 'Automatic customer emails paused (you can still copy or send manually).',
                  'info'
                );
              }}
              className="w-4 h-4 rounded border-slate-300 text-crimson focus:ring-crimson"
            />
            <span>Auto-Email on Quote &amp; Status Change</span>
          </label>
        </div>
      </div>

      {/* Main Workspace */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-6">
        {activeTab === 'dispatch' && (
          <OwnerDispatchTab
            appointments={appointments}
            loyaltyMembers={loyaltyMembers}
            siteBranding={siteBranding}
            paymentSettings={paymentSettings}
            getFirebaseIdToken={getFirebaseIdToken}
            emailServiceStatus={emailServiceStatus}
            highlightAppointmentId={highlightAppointmentId}
            onSendQuote={handleSendQuoteWithAutoEmail}
            onRecordDeposit={onRecordDeposit}
            onRecordFinalPayment={onRecordFinalPayment}
            onUpdateStatus={handleUpdateStatusWithAutoEmail}
            onAwardLoyaltyStamp={onAwardLoyaltyStamp}
            onAwardReferrerStamp={onAwardReferrerStamp}
            onRedeemAppointmentReward={onRedeemAppointmentReward}
            onRequestDelete={(appt) => setDeleteTarget(appt)}
            onOpenNewBooking={() => setNewBookingOpen(true)}
            onShowToast={onShowToast}
          />
        )}

        {activeTab === 'schedule' && (
          <OwnerScheduleTab
            appointments={appointments}
            bookedSlots={bookedSlots}
            onBlockSlot={onBlockSlot}
            onUnblockSlot={onUnblockSlot}
            onBulkBlockOpen={onBulkBlockOpen}
            onBulkUnblockManual={onBulkUnblockManual}
            onJumpToAppointment={handleJumpToAppointment}
          />
        )}

        {activeTab === 'accounting' && (
          <OwnerAccountingTab
            appointments={appointments}
            loyaltyMembers={loyaltyMembers}
            siteBranding={siteBranding}
            onJumpToAppointment={handleJumpToAppointment}
            onOpenNewBooking={() => setNewBookingOpen(true)}
            onShowToast={onShowToast}
          />
        )}

        {activeTab === 'inbox' && (
          <OwnerInboxReviewsTab
            contactMessages={contactMessages}
            websiteReviews={websiteReviews}
            siteBranding={siteBranding}
            emailServiceStatus={emailServiceStatus}
            getFirebaseIdToken={getFirebaseIdToken}
            onDeleteContactMessage={onDeleteContactMessage}
            onDeleteWebsiteReview={onDeleteWebsiteReview}
            onShowToast={onShowToast}
          />
        )}

        {activeTab === 'loyalty' && (
          <OwnerLoyaltyTab
            members={loyaltyMembers}
            onManualAdjustStamps={onManualAdjustStamps}
            onManualRedeemReward={onManualRedeemReward}
            onRequestEditMember={(member) => setEditMemberTarget(member)}
            onRequestDeleteMember={(member) => setDeleteMemberTarget(member)}
          />
        )}

        {activeTab === 'payments' && (
          <OwnerPaymentsStaffTab
            currentUserEmail={user.email || ''}
            paymentSettings={paymentSettings}
            stripeStatus={stripeStatus}
            emailServiceStatus={emailServiceStatus}
            authorizedAdmins={authorizedAdmins}
            getFirebaseIdToken={getFirebaseIdToken}
            onIntegrationsUpdated={refreshAllIntegrationStatuses}
            onSavePaymentSettings={onSavePaymentSettings}
            onAddAdminEmail={onAddAdminEmail}
            onRemoveAdminEmail={onRemoveAdminEmail}
            onOpenResetDb={() => setResetDbOpen(true)}
            onShowToast={onShowToast}
          />
        )}

        {activeTab === 'branding' && (
          <OwnerBrandingTab
            currentBranding={siteBranding}
            onPublishBranding={onPublishBranding}
            onShowToast={onShowToast}
          />
        )}
      </main>

      {/* Modals */}
      <NewBookingModal
        open={newBookingOpen}
        appointments={appointments}
        bookedSlots={bookedSlots}
        onClose={() => setNewBookingOpen(false)}
        onCreateOwnerBooking={onCreateOwnerBooking}
        onShowToast={onShowToast}
      />

      <DeleteBookingModal
        appointment={deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirmDelete={onDeleteBooking}
      />

      <EditLoyaltyMemberModal
        member={editMemberTarget}
        onClose={() => setEditMemberTarget(null)}
        onSaveMember={onEditLoyaltyMember}
      />

      <DeleteLoyaltyMemberModal
        member={deleteMemberTarget}
        onClose={() => setDeleteMemberTarget(null)}
        onConfirmDelete={onDeleteLoyaltyMember}
      />

      <ResetDbModal
        open={resetDbOpen}
        totalAppointments={appointments.length}
        totalLoyaltyMembers={loyaltyMembers.length}
        onClose={() => setResetDbOpen(false)}
        onConfirmReset={onResetDatabase}
      />

      {/* Toast Notifications */}
      <div
        aria-live="polite"
        className="fixed bottom-4 right-4 z-50 space-y-2 max-w-sm w-[calc(100%-2rem)] pointer-events-none"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto text-white px-4 py-3 rounded-xl shadow-xl text-sm font-semibold ${
              t.tone === 'error'
                ? 'bg-crimson'
                : t.tone === 'info'
                  ? 'bg-navy'
                  : 'bg-emerald-600'
            }`}
          >
            {t.message}
          </div>
        ))}
      </div>
    </div>
  );
}
