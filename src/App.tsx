import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  addAuthorizedAdminEmailCloud,
  auth,
  cancelCloudAppointment,
  confirmCloudAppointment,
  createCloudAppointment,
  createContactMessageCloud,
  createLoyaltyProfileCloud,
  createWebsiteReviewCloud,
  declineCloudAppointment,
  deleteGarageVehicleCloud,
  fetchCustomerAppointmentsFromServer,
  hasActiveLoyaltyProfileCloud,
  isAccountDeactivatedCloud,
  lookupReferralCodeCloud,
  ownerAwardLoyaltyStampCloud,
  ownerAwardReferrerStampCloud,
  ownerBlockSlotCloud,
  ownerCreateCloudAppointment,
  ownerDeleteCloudAppointment,
  ownerDeleteContactMessageCloud,
  ownerDeleteLoyaltyMemberCloud,
  ownerDeleteWebsiteReviewCloud,
  ownerRecordDepositCloud,
  ownerRecordFinalPaymentCloud,
  ownerRedeemAppointmentRewardCloud,
  ownerSendQuoteCloud,
  ownerUnblockSlotCloud,
  ownerUpdateLoyaltyMemberCloud,
  ownerUpdateStatusCloud,
  ownerWipeDatabaseCloud,
  removeAuthorizedAdminEmailCloud,
  rescheduleCloudAppointment,
  saveGarageVehicleCloud,
  saveSiteBrandingCloud,
  saveSitePaymentSettingsCloud,
  signInWithGoogle,
  signOutUser,
  submitCustomerP2pDepositCloud,
  subscribeAllLoyaltyMembers,
  subscribeAuthorizedAdminEmails,
  subscribeCustomerAppointments,
  subscribeDeactivatedAccount,
  subscribeGarageVehicles,
  subscribeLoyaltyMember,
  subscribeOwnerAppointments,
  subscribeOwnerContactMessages,
  subscribePublicBookedSlots,
  subscribeSelfAdminEmailStatus,
  subscribeSiteBranding,
  subscribeSitePaymentSettings,
  subscribeToAuth,
  subscribeWebsiteReviews,
} from './firebase';
import type {
  AccountSubTab,
  Appointment,
  AppointmentStatus,
  AuthorizedAdminEmail,
  BookedSlot,
  BookingFormDraft,
  ContactMessage,
  CustomerNotification,
  DepositPaymentMethod,
  DepositStatus,
  FinalPaymentStatus,
  GarageVehicle,
  LoyaltyMember,
  PackageName,
  QuoteLineItems,
  ReferralCodeLookupResult,
  ServiceRadiusResult,
  SiteBranding,
  SitePaymentSettings,
  TabKey,
  ToastMessage,
  WebsiteReview,
} from './types/booking';
import {
  createEmptyBookingDraft,
  findActiveQuoteBannerTarget,
  formatCurrency,
  getBookedSlotsForDate,
  getQuoteAlertVersionKey,
  hasSubstantialBookingDraft,
  isQuoteNewlyReadyOrUpdated,
  normalizeStatus,
  sanitizeBookingDraft,
  sanitizeQuoteLineItems,
  sanitizeVin,
  splitFullName,
  type CustomerQuoteRemovalResult,
  type RemovableQuoteServiceKey,
} from './utils/bookingLogic';
import { OWNER_EMAIL, ZERO_LABOR_ADDONS } from './utils/constants';
import { formatGoogleAuthError } from './utils/authError';
import { DEFAULT_PAYMENT_SETTINGS } from './utils/depositLogic';
import {
  buildBookingDraftFromGarageVehicle,
  buildGarageVehicleFromDraft,
  isReturningCustomer,
  isVehicleAlreadyInGarage,
  sanitizeGarageVehicleInput,
} from './utils/garageLogic';
import {
  applyStampDelta,
  normalizeReferralCodeInput,
  planCompletionLoyaltyFulfillment,
  redeemLoyaltyReward,
  validateReferralUsageEligibility,
} from './utils/loyaltyLogic';
import { sanitizeBrandingInput } from './utils/ownerLogic';
import {
  fetchStripeCheckoutStatus,
  sendBookingLifecycleNotification,
  startStripeDepositCheckout,
  verifyStripeDepositReturn,
  type StripeCheckoutClientStatus,
} from './utils/paymentClient';
import type { ContactDraftInput, ReviewDraftInput } from './utils/reviewsContactLogic';
import { matchTravelZone, type TravelZoneId } from './config/siteConfig';
import { resolveAppointmentTravelFields } from './utils/travelFeeLogic';
import { splitServiceAddress } from './utils/serviceRadius';
import {
  CUSTOMER_ACCOUNT_SUBTAB_STORAGE_KEY,
  CUSTOMER_TAB_STORAGE_KEY,
  isOwnerRoute,
  parseCustomerTabFromHash,
  resolveInitialCustomerTab,
  serializeCustomerTabHash,
} from './utils/navigationState';
import { Header, type NavigateOptions } from './components/Header';
import { Footer } from './components/Footer';
import { HomeTab, type HeroQuickBookingInput } from './components/HomeTab';
import { BookNowTab } from './components/BookNowTab';
import { PackagesTab } from './components/PackagesTab';
import { ServiceAreaTab } from './components/ServiceAreaTab';
import { MeetMechanicTab } from './components/MeetMechanicTab';
import { MyAccountTab } from './components/MyAccountTab';
import { FaqTab } from './components/FaqTab';
import { TestimonialsTab } from './components/TestimonialsTab';
import { ContactTab } from './components/ContactTab';
import {
  CancelModal,
  DeclineQuoteModal,
  OutsideRadiusModal,
  RescheduleModal,
} from './components/Modals';
import { OwnerPortal } from './components/owner/OwnerPortal';

const SESSION_BOOKING_DRAFT_KEY = 'sts_booking_draft_v1';

const EMPTY_BRANDING: SiteBranding = {
  logoDataUrl: '',
  bannerDataUrl: '',
  heroHeadline: '',
  heroSubheadline: '',
  mechanicPhotoDataUrl: '',
  mechanicName: '',
  mechanicBio: '',
  updatedAt: null,
};

function loadSessionBookingDraft(): BookingFormDraft {
  try {
    const raw = window.sessionStorage.getItem(SESSION_BOOKING_DRAFT_KEY);
    if (!raw) return createEmptyBookingDraft();
    return sanitizeBookingDraft(JSON.parse(raw));
  } catch {
    return createEmptyBookingDraft();
  }
}

function saveSessionBookingDraft(draft: BookingFormDraft): void {
  try {
    window.sessionStorage.setItem(SESSION_BOOKING_DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // Ignore storage quota errors
  }
}

function loadInitialCustomerNavState(): { tab: TabKey; accountSubTab: AccountSubTab } {
  try {
    return resolveInitialCustomerTab({
      hash: window.location.hash,
      storedTab: window.sessionStorage.getItem(CUSTOMER_TAB_STORAGE_KEY),
      storedAccountSubTab: window.sessionStorage.getItem(CUSTOMER_ACCOUNT_SUBTAB_STORAGE_KEY),
    });
  } catch {
    return resolveInitialCustomerTab({ hash: window.location.hash });
  }
}

export default function App() {
  const [viewMode, setViewMode] = useState<'customer' | 'owner'>(() =>
    isOwnerRoute(window.location.pathname, window.location.hash, window.location.search)
      ? 'owner'
      : 'customer'
  );

  const initialCustomerNav = useMemo(loadInitialCustomerNavState, []);
  const [activeTab, setActiveTab] = useState<TabKey>(initialCustomerNav.tab);
  const [accountSubTab, setAccountSubTab] = useState<AccountSubTab>(
    initialCustomerNav.accountSubTab
  );
  const [selectedPackage, setSelectedPackage] = useState<PackageName>('Full Service Package');
  const [bookingDraft, setBookingDraft] = useState<BookingFormDraft>(loadSessionBookingDraft);
  const [pendingApplyReward, setPendingApplyReward] = useState(false);
  const [showRewardsTutorial, setShowRewardsTutorial] = useState(false);
  const [scrollToBookingReferral, setScrollToBookingReferral] = useState(false);
  const [garagePrefillVehicle, setGaragePrefillVehicle] = useState<GarageVehicle | null>(null);
  const [signedInViaExistingAccount, setSignedInViaExistingAccount] = useState(false);

  // Auth & Firestore state (100% live cloud — zero localStorage ghost entities)
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authPopupFallbackNeeded, setAuthPopupFallbackNeeded] = useState(false);
  const [isSelfAdminEmail, setIsSelfAdminEmail] = useState(false);
  const [adminCheckReady, setAdminCheckReady] = useState(true);

  const [cloudAppointments, setCloudAppointments] = useState<Appointment[]>([]);
  const [ownerCloudAppointments, setOwnerCloudAppointments] = useState<Appointment[]>([]);
  const [publicBookedSlots, setPublicBookedSlots] = useState<BookedSlot[]>([]);
  const [cloudBranding, setCloudBranding] = useState<SiteBranding | null>(null);
  const [paymentSettings, setPaymentSettings] =
    useState<SitePaymentSettings>(DEFAULT_PAYMENT_SETTINGS);
  const [stripeStatus, setStripeStatus] = useState<StripeCheckoutClientStatus>({
    checked: false,
    configured: false,
    mode: 'unconfigured',
    webhookConfigured: false,
    adminWriteReady: false,
  });
  const [cloudWebsiteReviews, setCloudWebsiteReviews] = useState<WebsiteReview[]>([]);
  const [ownerContactMessages, setOwnerContactMessages] = useState<ContactMessage[]>([]);
  const [authorizedAdmins, setAuthorizedAdmins] = useState<AuthorizedAdminEmail[]>([]);

  // Driveway Rewards Loyalty & My Garage state
  const [cloudLoyaltyMember, setCloudLoyaltyMember] = useState<LoyaltyMember | null>(null);
  const [ownerCloudLoyaltyMembers, setOwnerCloudLoyaltyMembers] = useState<LoyaltyMember[]>([]);
  const [cloudGarageVehicles, setCloudGarageVehicles] = useState<GarageVehicle[]>([]);

  // Notifications & Alerts
  const [notifications, setNotifications] = useState<CustomerNotification[]>([]);
  const [liveBanner, setLiveBanner] = useState<{
    appointmentId: string;
    versionKey?: string;
    title: string;
    sub: string;
  } | null>(null);
  const [dismissedBannerVersions, setDismissedBannerVersions] = useState<Set<string>>(
    () => new Set()
  );
  const [refreshingAppointments, setRefreshingAppointments] = useState(false);
  const [highlightAppointmentId, setHighlightAppointmentId] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [browserNotifPermission, setBrowserNotifPermission] = useState<
    NotificationPermission | 'unsupported'
  >(() => ('Notification' in window ? Notification.permission : 'unsupported'));

  // Customer Modals
  const [outsideRadiusModalResult, setOutsideRadiusModalResult] =
    useState<ServiceRadiusResult | null>(null);
  const [declineModalAppt, setDeclineModalAppt] = useState<Appointment | null>(null);
  const [rescheduleModalAppt, setRescheduleModalAppt] = useState<Appointment | null>(null);
  const [cancelModalAppt, setCancelModalAppt] = useState<Appointment | null>(null);

  const snapshotTrackerRef = useRef<
    Map<string, { status: string; quoteUpdatedAt: number; totalQuote: string }>
  >(new Map());
  const initialCloudLoadRef = useRef(false);
  const authSignUpInProgressRef = useRef(false);
  const deactivationHandledUidRef = useRef<string | null>(null);
  const stripeReturnHandledRef = useRef(false);

  const isPrimaryOwnerEmail = Boolean(
    authUser?.emailVerified && authUser.email?.toLowerCase() === OWNER_EMAIL.toLowerCase()
  );
  const isVerifiedOwner = Boolean(
    authUser?.emailVerified && (isPrimaryOwnerEmail || isSelfAdminEmail)
  );

  const showToast = useCallback(
    (
      message: string,
      tone: 'success' | 'error' | 'info' = 'success',
      durationMs = 4200
    ) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev, { id, message, tone }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, durationMs);
    },
    []
  );

  useEffect(() => {
    saveSessionBookingDraft(bookingDraft);
  }, [bookingDraft]);

  // Persist customer active tab & account sub-tab across page refreshes (URL hash + sessionStorage)
  useEffect(() => {
    if (viewMode !== 'customer') return;
    try {
      window.sessionStorage.setItem(CUSTOMER_TAB_STORAGE_KEY, activeTab);
      window.sessionStorage.setItem(CUSTOMER_ACCOUNT_SUBTAB_STORAGE_KEY, accountSubTab);
    } catch {
      // Ignore storage quota errors
    }

    const desiredHash = serializeCustomerTabHash(activeTab, accountSubTab);
    if (window.location.hash !== desiredHash) {
      const nextUrl = `${window.location.pathname}${window.location.search}${desiredHash}`;
      window.history.replaceState(null, '', nextUrl);
    }
  }, [viewMode, activeTab, accountSubTab]);

  // Sync browser back/forward navigation and hash changes between / and /owner
  useEffect(() => {
    const syncFromLocation = () => {
      const nextIsOwner = isOwnerRoute(
        window.location.pathname,
        window.location.hash,
        window.location.search
      );
      setViewMode(nextIsOwner ? 'owner' : 'customer');
      if (!nextIsOwner) {
        const parsed = parseCustomerTabFromHash(window.location.hash);
        if (parsed) {
          setActiveTab(parsed.tab);
          if (parsed.accountSubTab) {
            setAccountSubTab(parsed.accountSubTab);
          }
        }
      }
    };
    window.addEventListener('popstate', syncFromLocation);
    window.addEventListener('hashchange', syncFromLocation);
    return () => {
      window.removeEventListener('popstate', syncFromLocation);
      window.removeEventListener('hashchange', syncFromLocation);
    };
  }, []);

  // Firebase Auth listener
  useEffect(() => {
    const unsub = subscribeToAuth((user) => {
      setAuthUser(user);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Check authorized co-owner / staff status via /adminEmails/{emailLower}
  useEffect(() => {
    if (!authUser?.emailVerified || !authUser.email) {
      setIsSelfAdminEmail(false);
      setAdminCheckReady(true);
      return;
    }
    if (authUser.email.toLowerCase() === OWNER_EMAIL.toLowerCase()) {
      setIsSelfAdminEmail(true);
      setAdminCheckReady(true);
      return;
    }
    setAdminCheckReady(false);
    const unsub = subscribeSelfAdminEmailStatus(authUser.email, (allowed) => {
      setIsSelfAdminEmail(allowed);
      setAdminCheckReady(true);
    });
    return unsub;
  }, [authUser]);

  const refreshStripeStatus = useCallback(async () => {
    const status = await fetchStripeCheckoutStatus();
    setStripeStatus(status);
  }, []);

  // Stripe Checkout config status probe
  useEffect(() => {
    void refreshStripeStatus();
  }, [refreshStripeStatus]);

  // Public Firestore listeners (Booked Slots, Branding, Payment Settings, Website Reviews)
  useEffect(() => {
    const unsubSlots = subscribePublicBookedSlots(setPublicBookedSlots);
    const unsubBranding = subscribeSiteBranding(setCloudBranding);
    const unsubPayments = subscribeSitePaymentSettings(setPaymentSettings);
    const unsubReviews = subscribeWebsiteReviews(setCloudWebsiteReviews);
    return () => {
      unsubSlots();
      unsubBranding();
      unsubPayments();
      unsubReviews();
    };
  }, []);

  // Owner live Firestore listeners (only when verified owner or authorized staff)
  useEffect(() => {
    if (!authReady || !isVerifiedOwner) {
      setOwnerCloudAppointments([]);
      setOwnerCloudLoyaltyMembers([]);
      setOwnerContactMessages([]);
      setAuthorizedAdmins([]);
      return;
    }
    const unsubAppts = subscribeOwnerAppointments(setOwnerCloudAppointments, (err) => {
      console.warn('Owner appointments listener warning:', err.message);
    });
    const unsubMembers = subscribeAllLoyaltyMembers(setOwnerCloudLoyaltyMembers, (err) => {
      console.warn('Owner loyalty members listener warning:', err.message);
    });
    const unsubInbox = subscribeOwnerContactMessages(setOwnerContactMessages, (err) => {
      console.warn('Owner contact inbox listener warning:', err.message);
    });
    const unsubAdmins = subscribeAuthorizedAdminEmails(setAuthorizedAdmins, (err) => {
      console.warn('Owner adminEmails listener warning:', err.message);
    });
    return () => {
      unsubAppts();
      unsubMembers();
      unsubInbox();
      unsubAdmins();
    };
  }, [authReady, isVerifiedOwner]);

  // Customer Loyalty Member live listener + deactivation enforcement
  useEffect(() => {
    if (!authReady || !authUser?.uid) {
      setCloudLoyaltyMember(null);
      deactivationHandledUidRef.current = null;
      return;
    }

    const uid = authUser.uid;

    const enforceDeactivatedSignOut = (reason: string) => {
      if (isVerifiedOwner || authSignUpInProgressRef.current) return;
      if (deactivationHandledUidRef.current === uid) return;
      deactivationHandledUidRef.current = uid;
      setCloudLoyaltyMember(null);
      setCloudGarageVehicles([]);
      setSignedInViaExistingAccount(false);
      void signOutUser().catch(() => {});
      showToast(reason, 'error', 8000);
    };

    const unsubMember = subscribeLoyaltyMember(uid, (member) => {
      setCloudLoyaltyMember(member);
      if (member) {
        deactivationHandledUidRef.current = null;
      }
    });

    const unsubDeactivated = isVerifiedOwner
      ? () => {}
      : subscribeDeactivatedAccount(uid, (isDeactivated) => {
          if (isDeactivated && !authSignUpInProgressRef.current) {
            enforceDeactivatedSignOut(
              'Your account has been deactivated and removed from Driveway Rewards.'
            );
          }
        });

    return () => {
      unsubMember();
      unsubDeactivated();
    };
  }, [authReady, authUser, isVerifiedOwner, showToast]);

  // Customer My Garage live listener
  useEffect(() => {
    if (!authReady || !authUser?.uid) {
      setCloudGarageVehicles([]);
      return;
    }
    return subscribeGarageVehicles(authUser.uid, setCloudGarageVehicles);
  }, [authReady, authUser]);

  // Process incoming customer appointments
  const processIncomingCustomerAppointments = useCallback(
    (incoming: Appointment[], options?: { forceLiveToast?: boolean }) => {
      const newlyAddedNotifs: CustomerNotification[] = [];

      incoming.forEach((a) => {
        const normStatus = normalizeStatus(a.status);
        const quoteStamp = Number(a.quoteUpdatedAt || 0);
        const totalStr =
          a.totalQuote !== null && a.totalQuote !== undefined ? String(a.totalQuote) : '';
        const prev = snapshotTrackerRef.current.get(a.id);
        const vehicleTitle = `${a.year} ${a.make} ${a.model}`.trim() || 'Your Vehicle';
        const versionKey = getQuoteAlertVersionKey(a);

        const isLiveTransition = initialCloudLoadRef.current || Boolean(options?.forceLiveToast);
        const quoteNewlyReady = isLiveTransition && isQuoteNewlyReadyOrUpdated(prev, a);
        const quoteReadyOnInitialLoad = !initialCloudLoadRef.current && normStatus === 'Quoted';

        if (quoteNewlyReady || quoteReadyOnInitialLoad) {
          const formattedTotal =
            a.totalQuote !== null && a.totalQuote !== undefined
              ? `$${formatCurrency(a.totalQuote)}`
              : 'Ready';
          const notif: CustomerNotification = {
            id: `quote-${versionKey}`,
            appointmentId: a.id,
            code: a.code,
            title: `Quote Ready for ${vehicleTitle} (${formattedTotal})`,
            message: `${a.code}: Review your itemized quote and pay your slot deposit to lock in ${a.timeFrame}.`,
            type: 'quote',
            timestamp: Number(a.quoteUpdatedAt || a.updatedAt || Date.now()),
            unread: true,
          };
          newlyAddedNotifs.push(notif);

          if (quoteNewlyReady && 'Notification' in window && Notification.permission === 'granted') {
            try {
              new Notification(notif.title, { body: notif.message });
            } catch {
              // Ignore sandboxed notification limits
            }
          }
        } else if (isLiveTransition && prev && normStatus !== prev.status) {
          if (normStatus === 'En Route' || normStatus === 'Completed') {
            const title =
              normStatus === 'En Route'
                ? `Mechanic En Route (${a.code})`
                : `Service Completed (${a.code})`;
            const message =
              normStatus === 'En Route'
                ? `Skip The Shop L.L.C. is on the way to ${a.address} for your ${vehicleTitle}!`
                : `Your mobile oil change for ${vehicleTitle} is complete. Thank you!`;
            newlyAddedNotifs.push({
              id: `status-${a.id}-${normStatus}-${Date.now()}`,
              appointmentId: a.id,
              code: a.code,
              title,
              message,
              type: 'status',
              timestamp: Date.now(),
              unread: true,
            });
            showToast(`${title}: ${message}`, 'info');
          }
        }

        snapshotTrackerRef.current.set(a.id, {
          status: normStatus,
          quoteUpdatedAt: quoteStamp,
          totalQuote: totalStr,
        });
      });

      if (newlyAddedNotifs.length > 0) {
        setNotifications((old) => {
          const existingIds = new Set(old.map((n) => n.id));
          const uniqueNew = newlyAddedNotifs.filter((n) => !existingIds.has(n.id));
          if (uniqueNew.length === 0) return old;
          return [...uniqueNew, ...old].slice(0, 30);
        });
      }

      initialCloudLoadRef.current = true;
      setCloudAppointments(incoming);
    },
    [showToast]
  );

  // Customer cloud appointments live listener
  useEffect(() => {
    snapshotTrackerRef.current.clear();
    initialCloudLoadRef.current = false;

    if (!authReady || !authUser?.uid) {
      setCloudAppointments([]);
      return;
    }

    return subscribeCustomerAppointments(authUser.uid, (incoming) => {
      processIncomingCustomerAppointments(incoming);
    });
  }, [authReady, authUser?.uid, processIncomingCustomerAppointments]);

  // Handle Stripe Checkout redirect return (?payment=success&session_id=...&appt=... or ?payment=cancelled)
  useEffect(() => {
    if (!authReady || stripeReturnHandledRef.current) return;
    const params = new URLSearchParams(window.location.search);
    const paymentState = params.get('payment');
    if (!paymentState) return;

    stripeReturnHandledRef.current = true;
    const sessionId = params.get('session_id') || '';
    const apptId = params.get('appt') || '';

    // Clean Stripe params from URL immediately so page refresh doesn't re-verify
    params.delete('payment');
    params.delete('session_id');
    params.delete('appt');
    const cleanQuery = params.toString();
    const cleanUrl = `${window.location.pathname}${cleanQuery ? `?${cleanQuery}` : ''}#account/appointments`;
    window.history.replaceState(null, '', cleanUrl);

    setViewMode('customer');
    setAccountSubTab('appointments');
    setActiveTab('account');
    if (apptId) {
      setHighlightAppointmentId(apptId);
    }

    if (paymentState === 'cancelled') {
      showToast(
        'Stripe Checkout cancelled — your quote is still ready whenever you want to lock your slot.',
        'info',
        6000
      );
      return;
    }

    if (paymentState === 'success' && sessionId) {
      void (async () => {
        showToast('Verifying your Stripe deposit & locking your appointment slot...', 'info', 4000);
        const token = auth.currentUser
          ? await auth.currentUser.getIdToken().catch(() => undefined)
          : undefined;
        const verified = await verifyStripeDepositReturn({
          sessionId,
          appointmentId: apptId || undefined,
          firebaseIdToken: token,
        });

        if (verified.confirmed) {
          if (verified.appointmentId) {
            setHighlightAppointmentId(verified.appointmentId);
          }
          if (auth.currentUser?.uid) {
            try {
              const fresh = await fetchCustomerAppointmentsFromServer(auth.currentUser.uid);
              processIncomingCustomerAppointments(fresh, { forceLiveToast: true });
            } catch {
              // Live onSnapshot listener will also receive the update
            }
          }
          const paidText =
            typeof verified.depositPaidAmount === 'number'
              ? `$${formatCurrency(verified.depositPaidAmount)} `
              : '';
          showToast(
            `Deposit paid (${paidText}credited toward your total) & your appointment slot is confirmed!`,
            'success',
            7000
          );
        } else {
          showToast(
            verified.error ||
              'Deposit received — refreshing your appointment confirmation status...',
            verified.paid ? 'info' : 'error',
            6500
          );
        }
      })();
    }
  }, [authReady, processIncomingCustomerAppointments, showToast]);

  const handleRefreshCustomerAppointments = useCallback(async () => {
    if (!authUser?.uid) {
      showToast('Sign in with Google to check for live quote updates.', 'info');
      return;
    }
    setRefreshingAppointments(true);
    try {
      const fresh = await fetchCustomerAppointmentsFromServer(authUser.uid);
      processIncomingCustomerAppointments(fresh, { forceLiveToast: true });
      const quotedCount = fresh.filter((a) => normalizeStatus(a.status) === 'Quoted').length;
      if (quotedCount > 0) {
        showToast(
          `${quotedCount} quote${quotedCount === 1 ? ' is' : 's are'} ready for your review!`
        );
      } else {
        showToast('Checked for updates — your appointments are up to date.', 'info');
      }
    } catch (err) {
      console.error('Manual appointment refresh failed:', err);
      showToast('Could not reach cloud server right now. Please try again in a moment.', 'error');
    } finally {
      setRefreshingAppointments(false);
    }
  }, [authUser?.uid, processIncomingCustomerAppointments, showToast]);

  const effectiveSiteBranding = useMemo<SiteBranding>(
    () => cloudBranding ?? EMPTY_BRANDING,
    [cloudBranding]
  );

  const returningCustomer = useMemo(
    () =>
      isReturningCustomer({
        isSignedIn: Boolean(authUser?.uid),
        member: cloudLoyaltyMember,
        appointments: cloudAppointments,
        signedInViaExistingAccount,
      }),
    [authUser?.uid, cloudLoyaltyMember, cloudAppointments, signedInViaExistingAccount]
  );

  const hasPendingQuote = useMemo(
    () => cloudAppointments.some((a) => normalizeStatus(a.status) === 'Quoted'),
    [cloudAppointments]
  );

  useEffect(() => {
    const candidate = findActiveQuoteBannerTarget(cloudAppointments, dismissedBannerVersions);
    if (!candidate) {
      setLiveBanner(null);
      return;
    }
    setLiveBanner({
      appointmentId: candidate.appointment.id,
      versionKey: candidate.versionKey,
      title: candidate.title,
      sub: candidate.sub,
    });
  }, [cloudAppointments, dismissedBannerVersions]);

  const handleSwitchTab = useCallback((tab: TabKey) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleNavigate = useCallback(
    (tab: TabKey, options?: NavigateOptions) => {
      if (tab === 'account' && options?.accountIntent) {
        if (options.accountIntent === 'login') {
          setAccountSubTab(authUser?.uid ? 'appointments' : 'rewards');
        } else if (options.accountIntent === 'signup') {
          setAccountSubTab('rewards');
        } else {
          setAccountSubTab(options.accountIntent);
        }
      }

      setActiveTab(tab);

      if (tab === 'home' && options?.section && options.section !== 'overview') {
        const targetId = options.section;
        setTimeout(() => {
          const el = document.getElementById(targetId);
          if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
        }, 60);
        return;
      }

      window.scrollTo({ top: 0, behavior: 'smooth' });

      if (tab === 'book-now' && options?.bookIntent === 'quote') {
        showToast('Enter your vehicle details below to get your free itemized quote!', 'info');
      }
    },
    [authUser?.uid, showToast]
  );

  const handleQuickScheduleFromHero = useCallback(
    (input: HeroQuickBookingInput) => {
      const nextPkg: PackageName =
        input.serviceChoice === 'basic' ? 'Basic Service' : 'Full Service Package';
      const nextAddons: string[] =
        input.serviceChoice === 'full-addons'
          ? [ZERO_LABOR_ADDONS[0].value, ZERO_LABOR_ADDONS[1].value]
          : [];

      const parsedHint = input.locationHint ? splitServiceAddress(input.locationHint) : null;
      const cleanHeroVin = sanitizeVin(input.vin || '');
      setSelectedPackage(nextPkg);
      setBookingDraft((prev) => {
        const vinChanged = cleanHeroVin && cleanHeroVin !== prev.vin;
        return {
          ...prev,
          vin: cleanHeroVin || prev.vin,
          year: input.entryMode === 'manual' ? input.year || prev.year : vinChanged ? '' : prev.year,
          make: input.entryMode === 'manual' ? input.make || prev.make : vinChanged ? '' : prev.make,
          model: input.entryMode === 'manual' ? input.model || prev.model : vinChanged ? '' : prev.model,
          engine: vinChanged ? '' : prev.engine,
          decodedSpecs: vinChanged ? null : prev.decodedSpecs,
          streetAddress: parsedHint?.streetAddress || prev.streetAddress,
          zipCode: parsedHint?.zipCode || prev.zipCode,
          inferredCity: parsedHint?.city || prev.inferredCity,
          inferredState: parsedHint?.state || prev.inferredState,
          selectedAddressCoords: null,
          address: input.locationHint || prev.address,
          selectedAddons: nextAddons.length > 0 ? nextAddons : prev.selectedAddons,
        };
      });
      setActiveTab('book-now');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      const vehicleLabel = [input.year, input.make, input.model].filter(Boolean).join(' ');
      if (cleanHeroVin) {
        showToast(`VIN ${cleanHeroVin} carried over — decoding your vehicle specs below!`);
      } else if (vehicleLabel) {
        showToast(
          `Pre-filled ${vehicleLabel} — add your 17-digit VIN below to submit your quote!`
        );
      } else {
        showToast(`Selected ${nextPkg} — enter your 17-digit VIN below to request a quote!`);
      }
    },
    [showToast]
  );

  const handleQuickBookServiceFromHome = useCallback(
    (
      pkg: PackageName,
      options?: { addAirFilter?: boolean; addWipers?: boolean }
    ) => {
      setSelectedPackage(pkg);
      if (options?.addAirFilter || options?.addWipers) {
        setBookingDraft((prev) => {
          const next = new Set(prev.selectedAddons);
          if (options.addAirFilter) next.add(ZERO_LABOR_ADDONS[0].value);
          if (options.addWipers) next.add(ZERO_LABOR_ADDONS[1].value);
          return { ...prev, selectedAddons: Array.from(next) };
        });
      }
      handleSwitchTab('book-now');
      showToast(`Selected: ${pkg}`);
    },
    [handleSwitchTab, showToast]
  );

  const handleSignInWithGoogle = useCallback(async (): Promise<User | null> => {
    try {
      setAuthPopupFallbackNeeded(false);
      const user = await signInWithGoogle();
      if (user) {
        const isPrimary =
          user.emailVerified && user.email?.toLowerCase() === OWNER_EMAIL.toLowerCase();
        if (!isPrimary) {
          const [deactivated, hasProfile] = await Promise.all([
            isAccountDeactivatedCloud(user.uid),
            hasActiveLoyaltyProfileCloud(user.uid),
          ]);
          if (deactivated && !hasProfile) {
            await signOutUser();
            showToast(
              'This account was previously deactivated. Contact us if you would like it restored.',
              'error',
              8000
            );
            return null;
          }
          setSignedInViaExistingAccount(hasProfile);
        }
        showToast('Signed in with Google!');
        return user;
      }
      return null;
    } catch (err) {
      const formatted = formatGoogleAuthError(err, window.location.hostname);
      if (
        formatted.code.includes('popup-blocked') ||
        formatted.code.includes('unauthorized-domain') ||
        formatted.code.includes('operation-not-supported')
      ) {
        setAuthPopupFallbackNeeded(true);
      }
      console.error('Google sign-in error:', formatted.code, err);
      showToast(formatted.message, formatted.tone, formatted.durationMs);
      return null;
    }
  }, [showToast]);

  const handleSubmitWebsiteReview = useCallback(
    async (input: ReviewDraftInput) => {
      let activeUser = authUser ?? auth.currentUser;
      if (!activeUser) {
        activeUser = await handleSignInWithGoogle();
      }
      if (!activeUser?.uid) {
        throw new Error('Please sign in with Google to publish your verified customer review.');
      }
      await createWebsiteReviewCloud(activeUser.uid, input);
      showToast('Thank you! Your website review is now live.');
    },
    [authUser, handleSignInWithGoogle, showToast]
  );

  const handleSubmitContactMessage = useCallback(
    async (input: ContactDraftInput) => {
      let activeUser = authUser ?? auth.currentUser;
      if (!activeUser) {
        activeUser = await handleSignInWithGoogle();
      }
      if (!activeUser?.uid) {
        throw new Error('Please sign in with Google to send your inquiry.');
      }
      const created = await createContactMessageCloud(activeUser.uid, input);
      const token = await activeUser.getIdToken().catch(() => undefined);
      void sendBookingLifecycleNotification({
        event: 'contact_message',
        messageId: created.id,
        name: created.name,
        email: created.email,
        topic: created.topic,
        vehicle: created.vehicle,
        message: created.message,
        firebaseIdToken: token,
      });
      showToast('Message sent! We will reply to your email shortly.');
    },
    [authUser, handleSignInWithGoogle, showToast]
  );

  const handleSelectPackage = useCallback(
    (pkg: PackageName) => {
      setSelectedPackage(pkg);
      handleSwitchTab('book-now');
      showToast(`Selected: ${pkg}`);
    },
    [handleSwitchTab, showToast]
  );

  const handleBackToCustomer = useCallback(() => {
    window.history.pushState({}, '', '/');
    setViewMode('customer');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleSignOut = useCallback(async () => {
    await signOutUser();
    setSignedInViaExistingAccount(false);
    setGaragePrefillVehicle(null);
    setCloudGarageVehicles([]);
    showToast('Signed out.', 'info');
  }, [showToast]);

  const handleRequestBrowserAlerts = useCallback(async () => {
    if (!('Notification' in window)) {
      showToast('Live on-screen banner & bell notifications are active!', 'info');
      return;
    }
    try {
      const result = await Notification.requestPermission();
      setBrowserNotifPermission(result);
      if (result === 'granted') {
        showToast('Browser notifications enabled! We will alert you when your quote is ready.');
      } else {
        showToast('You will still receive instant on-screen banner & bell quote alerts.', 'info');
      }
    } catch {
      showToast('Live on-screen quote alerts are active!', 'info');
    }
  }, [showToast]);

  const handleUpdateBookingDraft = useCallback(
    (updater: Partial<BookingFormDraft> | ((prev: BookingFormDraft) => BookingFormDraft)) => {
      setBookingDraft((prev) =>
        typeof updater === 'function' ? updater(prev) : { ...prev, ...updater }
      );
    },
    []
  );

  const handleResetBookingDraft = useCallback(
    (preserveContact?: { customerName: string; phone: string; email: string }) => {
      const next = createEmptyBookingDraft();
      if (preserveContact) {
        next.customerName = preserveContact.customerName;
        next.phone = preserveContact.phone;
        next.email = preserveContact.email;
      }
      setBookingDraft(next);
      try {
        window.sessionStorage.removeItem(SESSION_BOOKING_DRAFT_KEY);
      } catch {
        // Ignore storage errors
      }
    },
    []
  );

  const savedBookingDraftExists = useMemo(
    () => hasSubstantialBookingDraft(bookingDraft),
    [bookingDraft]
  );

  const loyaltyDraftPrefill = useMemo(() => {
    const { firstName, lastName } = splitFullName(bookingDraft.customerName);
    return {
      firstName,
      lastName,
      email: bookingDraft.email.trim(),
      phone: bookingDraft.phone.trim(),
    };
  }, [bookingDraft.customerName, bookingDraft.email, bookingDraft.phone]);

  const draftVehicleSummary = useMemo(() => {
    const year = bookingDraft.year.replace(/\D/g, '').slice(0, 4);
    const make = bookingDraft.make.trim();
    const model = bookingDraft.model.trim();
    if (year.length !== 4 || !make || !model) return null;
    return `${year} ${make} ${model}`;
  }, [bookingDraft.year, bookingDraft.make, bookingDraft.model]);

  const draftVehicleAlreadySaved = useMemo(() => {
    if (!draftVehicleSummary) return false;
    return Boolean(
      isVehicleAlreadyInGarage(cloudGarageVehicles, {
        vin: bookingDraft.vin,
        year: bookingDraft.year,
        make: bookingDraft.make,
        model: bookingDraft.model,
        engine: bookingDraft.engine,
      })
    );
  }, [
    draftVehicleSummary,
    cloudGarageVehicles,
    bookingDraft.vin,
    bookingDraft.year,
    bookingDraft.make,
    bookingDraft.model,
    bookingDraft.engine,
  ]);

  const defaultGarageAddress = useMemo(
    () => bookingDraft.address.trim() || cloudAppointments[0]?.address || '',
    [bookingDraft.address, cloudAppointments]
  );

  // ==================== MY GARAGE HANDLERS ====================
  const handleSaveGarageVehicle = useCallback(
    async (
      input: Omit<GarageVehicle, 'id' | 'createdAt' | 'updatedAt'>,
      existingId?: string
    ) => {
      if (!authUser?.uid) {
        throw new Error('Please sign in with Google first to save vehicles to My Garage.');
      }
      const clean = sanitizeGarageVehicleInput(input);
      await saveGarageVehicleCloud(authUser.uid, clean, existingId);
      showToast(
        existingId
          ? `Updated ${clean.year} ${clean.make} ${clean.model} in My Garage.`
          : `Saved ${clean.year} ${clean.make} ${clean.model} to My Garage!`
      );
    },
    [authUser?.uid, showToast]
  );

  const handleDeleteGarageVehicle = useCallback(
    async (vehicleId: string) => {
      if (!authUser?.uid) return;
      await deleteGarageVehicleCloud(authUser.uid, vehicleId);
      if (garagePrefillVehicle?.id === vehicleId) {
        setGaragePrefillVehicle(null);
      }
      showToast('Removed vehicle from My Garage.', 'info');
    },
    [authUser?.uid, garagePrefillVehicle?.id, showToast]
  );

  const handleAddDraftVehicleToGarage = useCallback(async () => {
    const vehiclePayload = buildGarageVehicleFromDraft({
      draft: bookingDraft,
      packageType: selectedPackage,
    });
    if (!vehiclePayload) {
      showToast('Enter a valid Year, Make, and Model first to save to My Garage.', 'error');
      return;
    }
    const existing = isVehicleAlreadyInGarage(cloudGarageVehicles, vehiclePayload);
    if (existing) {
      showToast(
        `${vehiclePayload.year} ${vehiclePayload.make} ${vehiclePayload.model} is already in My Garage!`,
        'info'
      );
      return;
    }
    await handleSaveGarageVehicle(vehiclePayload);
  }, [bookingDraft, selectedPackage, cloudGarageVehicles, handleSaveGarageVehicle, showToast]);

  const handleBookFromGarage = useCallback(
    (vehicle: GarageVehicle) => {
      const { draft, packageType } = buildBookingDraftFromGarageVehicle({
        vehicle,
        member: cloudLoyaltyMember,
        fallbackContact: {
          customerName: bookingDraft.customerName || authUser?.displayName || '',
          phone: bookingDraft.phone,
          email: bookingDraft.email || authUser?.email || '',
          address: bookingDraft.address || cloudAppointments[0]?.address || '',
        },
      });
      setSelectedPackage(packageType);
      setBookingDraft(draft);
      setGaragePrefillVehicle(vehicle);
      setShowRewardsTutorial(false);
      setActiveTab('book-now');
      showToast(
        `Autofilled ${vehicle.year} ${vehicle.make} ${vehicle.model} — just update your current mileage and submit!`
      );
    },
    [
      cloudLoyaltyMember,
      authUser?.displayName,
      authUser?.email,
      bookingDraft.address,
      bookingDraft.customerName,
      bookingDraft.email,
      bookingDraft.phone,
      cloudAppointments,
      showToast,
    ]
  );

  // ==================== LOYALTY PROFILE & REFERRAL HANDLERS ====================
  const handleCompleteLoyaltyProfile = useCallback(
    async (params: {
      firstName: string;
      lastName: string;
      email: string;
      phone: string;
    }) => {
      if (!authUser?.uid) {
        throw new Error('Please sign in with Google first.');
      }
      authSignUpInProgressRef.current = true;
      try {
        const member = await createLoyaltyProfileCloud(authUser.uid, params);
        setCloudLoyaltyMember(member);
        deactivationHandledUidRef.current = null;
        setSignedInViaExistingAccount(false);
        setAccountSubTab('rewards');
        setShowRewardsTutorial(true);

        let savedVehicleLabel = '';
        if (bookingDraft.saveVehicleToGarage !== false) {
          const vehiclePayload = buildGarageVehicleFromDraft({
            draft: bookingDraft,
            packageType: selectedPackage,
          });
          if (vehiclePayload) {
            try {
              await saveGarageVehicleCloud(member.uid, vehiclePayload);
              savedVehicleLabel = ` & saved your ${vehiclePayload.year} ${vehiclePayload.make} ${vehiclePayload.model} to My Garage`;
            } catch (garageErr) {
              console.warn('Non-fatal garage auto-save warning:', garageErr);
            }
          }
        }

        showToast(
          `Driveway Rewards activated! Your referral code is ${member.referralCode}${savedVehicleLabel}.`
        );
      } finally {
        authSignUpInProgressRef.current = false;
      }
    },
    [authUser, bookingDraft, selectedPackage, showToast]
  );

  const handleBookWithLoyaltyReward = useCallback(() => {
    setPendingApplyReward(true);
    setShowRewardsTutorial(false);
    handleSwitchTab('book-now');
    showToast('$35 Driveway Rewards Labor Credit pre-applied to your booking!');
  }, [handleSwitchTab, showToast]);

  const handleReturnToBookingFromRewards = useCallback(() => {
    setShowRewardsTutorial(false);
    setScrollToBookingReferral(true);
    setActiveTab('book-now');
  }, []);

  const handleLookupReferralCode = useCallback(
    async (rawCode: string): Promise<ReferralCodeLookupResult> => {
      const normalized = normalizeReferralCodeInput(rawCode);
      const eligibility = validateReferralUsageEligibility({
        currentUid: authUser?.uid ?? null,
        currentMemberCode: cloudLoyaltyMember?.referralCode ?? null,
        code: normalized,
      });
      if (!eligibility.allowed) {
        return {
          valid: false,
          code: normalized,
          error: eligibility.error,
        };
      }

      const cloudResult = await lookupReferralCodeCloud(rawCode, authUser?.uid);
      if (cloudResult.valid) {
        const ownerCheck = validateReferralUsageEligibility({
          currentUid: authUser?.uid ?? null,
          currentMemberCode: cloudLoyaltyMember?.referralCode ?? null,
          code: normalized,
          referrerUid: cloudResult.ownerUid,
        });
        if (!ownerCheck.allowed) {
          return { valid: false, code: normalized, error: ownerCheck.error };
        }
        return cloudResult;
      }

      return cloudResult;
    },
    [cloudLoyaltyMember, authUser]
  );

  // ==================== CUSTOMER BOOKING & DEPOSIT ACTIONS ====================
  const handleCreateAppointment = useCallback(
    async (
      draft: Omit<Appointment, 'id'>,
      options?: { saveVehicleToGarage?: boolean; pendingReferralCode?: string }
    ): Promise<Appointment> => {
      let activeUser = authUser ?? auth.currentUser;
      if (!activeUser) {
        activeUser = await handleSignInWithGoogle();
      }
      if (!activeUser?.uid) {
        throw new Error(
          'Please complete Google Sign-In in the popup window to submit your appointment request.'
        );
      }

      const uid = activeUser.uid;
      let finalDraft = { ...draft };

      // Auto-provision Driveway Rewards profile on first booking if not yet created
      let hasProfile = Boolean(cloudLoyaltyMember && cloudLoyaltyMember.uid === uid);
      if (!hasProfile) {
        hasProfile = await hasActiveLoyaltyProfileCloud(uid);
      }

      if (!hasProfile) {
        authSignUpInProgressRef.current = true;
        try {
          const { firstName, lastName } = splitFullName(
            draft.customerName || activeUser.displayName || 'Valued Customer'
          );
          let validRefCode = '';
          let validRefOwner = '';

          if (options?.pendingReferralCode) {
            const refLookup = await lookupReferralCodeCloud(options.pendingReferralCode, uid);
            if (refLookup.valid && refLookup.code && refLookup.ownerUid !== uid) {
              validRefCode = refLookup.code;
              validRefOwner = refLookup.ownerUid || '';
            }
          }

          const createdProfile = await createLoyaltyProfileCloud(uid, {
            firstName: firstName || 'Valued',
            lastName: lastName || 'Customer',
            email: draft.email || activeUser.email || '',
            phone: draft.phone,
            referredBy: validRefCode,
          });
          setCloudLoyaltyMember(createdProfile);

          if (validRefCode && validRefOwner) {
            finalDraft = {
              ...finalDraft,
              referralCodeUsed: validRefCode,
              referrerUid: validRefOwner,
            };
          }
        } catch (profileErr) {
          console.warn('Non-fatal auto-profile creation warning:', profileErr);
        } finally {
          authSignUpInProgressRef.current = false;
        }
      }

      const created = await createCloudAppointment(uid, finalDraft);

      // Fire background owner/customer email notification
      void activeUser
        .getIdToken()
        .then((token) =>
          sendBookingLifecycleNotification({
            event: 'estimate_requested',
            appointmentId: created.id,
            firebaseIdToken: token,
          })
        )
        .catch(() => {});

      // Save vehicle to My Garage if requested
      try {
        const existingMatch = isVehicleAlreadyInGarage(cloudGarageVehicles, {
          vin: draft.vin,
          year: draft.year,
          make: draft.make,
          model: draft.model,
          engine: draft.engine,
        });

        if (!existingMatch && options?.saveVehicleToGarage) {
          const vehiclePayload = sanitizeGarageVehicleInput({
            nickname: '',
            vin: draft.vin,
            year: draft.year,
            make: draft.make,
            model: draft.model,
            engine: draft.engine,
            driveType: draft.driveType || '',
            fuelType: draft.fuelType || '',
            lastMileage: draft.mileage,
            preferredOilType: draft.oilType,
            preferredPartsOption: draft.partsOption,
            preferredPackage: draft.packageType,
            airFilterSupply: draft.airFilterSupply,
            wiperSupply: draft.wiperSupply,
            preferOemParts: bookingDraft.preferOemParts,
            oilBrandPref: bookingDraft.oilBrandPref,
            oilFilterBrandPref: bookingDraft.oilFilterBrandPref,
            airFilterBrandPref: bookingDraft.airFilterBrandPref,
            wiperBrandPref: bookingDraft.wiperBrandPref,
            savedAddress: draft.address,
          });
          await saveGarageVehicleCloud(uid, vehiclePayload);
        } else if (existingMatch && draft.mileage > 0) {
          const refreshedPayload = sanitizeGarageVehicleInput({
            ...existingMatch,
            lastMileage: draft.mileage,
            savedAddress: existingMatch.savedAddress || draft.address,
          });
          await saveGarageVehicleCloud(uid, refreshedPayload, existingMatch.id);
        }
      } catch (garageErr) {
        console.warn('Non-fatal garage sync after booking:', garageErr);
      }

      setGaragePrefillVehicle(null);
      return created;
    },
    [authUser, cloudLoyaltyMember, cloudGarageVehicles, bookingDraft, handleSignInWithGoogle]
  );

  const handlePayStripeDeposit = useCallback(
    async (appt: Appointment, removedServices: RemovableQuoteServiceKey[]) => {
      const booked = getBookedSlotsForDate(
        appt.date,
        cloudAppointments,
        publicBookedSlots,
        appt.id
      );
      if (booked.has(appt.timeFrame)) {
        showToast(
          `The ${appt.timeFrame} slot on ${appt.date} was already booked. Please pick an open time first.`,
          'error'
        );
        setRescheduleModalAppt(appt);
        return;
      }

      const activeUser = authUser ?? auth.currentUser;
      if (!activeUser) {
        showToast('Please sign in with Google to pay your slot deposit.', 'error');
        return;
      }

      const firebaseIdToken = await activeUser.getIdToken();
      const checkout = await startStripeDepositCheckout({
        firebaseIdToken,
        appointmentId: appt.id,
        removedServices,
      });

      if (!checkout.ok || !checkout.url) {
        showToast(
          checkout.error || 'Could not start Stripe Checkout right now. Please try again.',
          'error',
          6500
        );
        return;
      }

      window.location.assign(checkout.url);
    },
    [authUser, cloudAppointments, publicBookedSlots, showToast]
  );

  const handleSubmitP2pDeposit = useCallback(
    async (params: {
      appointment: Appointment;
      method: 'venmo' | 'zelle' | 'cashapp';
      reference: string;
      adjustments?: CustomerQuoteRemovalResult;
    }) => {
      await submitCustomerP2pDepositCloud(params);
      const activeUser = authUser ?? auth.currentUser;
      if (activeUser) {
        void activeUser
          .getIdToken()
          .then((token) =>
            sendBookingLifecycleNotification({
              event: 'p2p_deposit_submitted',
              appointmentId: params.appointment.id,
              firebaseIdToken: token,
            })
          )
          .catch(() => {});
      }
      showToast(
        'Deposit transfer submitted! Ryan has been alerted to verify your transfer and lock your slot.',
        'success',
        6000
      );
    },
    [authUser, showToast]
  );

  const handleConfirmQuote = useCallback(
    async (appt: Appointment, adjustments?: CustomerQuoteRemovalResult) => {
      const booked = getBookedSlotsForDate(
        appt.date,
        cloudAppointments,
        publicBookedSlots,
        appt.id
      );
      if (booked.has(appt.timeFrame)) {
        showToast(
          `The ${appt.timeFrame} slot on ${appt.date} was already booked. Please pick an open time first.`,
          'error'
        );
        setRescheduleModalAppt(appt);
        return;
      }

      await confirmCloudAppointment(appt, adjustments);

      const activeUser = authUser ?? auth.currentUser;
      if (activeUser) {
        void activeUser
          .getIdToken()
          .then((token) =>
            sendBookingLifecycleNotification({
              event: 'quote_confirmed',
              appointmentId: appt.id,
              firebaseIdToken: token,
            })
          )
          .catch(() => {});
      }

      if (liveBanner?.appointmentId === appt.id) {
        setLiveBanner(null);
      }
      if (adjustments?.hasChanges) {
        const count = adjustments.removedLabels.length;
        showToast(
          `Appointment Confirmed at $${formatCurrency(adjustments.totalQuote)} (${count} optional ${count === 1 ? 'service' : 'services'} removed)! Skip The Shop L.L.C. has been notified.`
        );
      } else {
        showToast('Appointment Confirmed! Skip The Shop L.L.C. has been notified.');
      }
    },
    [authUser, cloudAppointments, publicBookedSlots, liveBanner, showToast]
  );

  const handleDeclineQuote = useCallback(
    async (appt: Appointment, reason: string) => {
      await declineCloudAppointment(appt.id, reason);
      const activeUser = authUser ?? auth.currentUser;
      if (activeUser) {
        void activeUser
          .getIdToken()
          .then((token) =>
            sendBookingLifecycleNotification({
              event: 'quote_declined',
              appointmentId: appt.id,
              firebaseIdToken: token,
            })
          )
          .catch(() => {});
      }
      if (liveBanner?.appointmentId === appt.id) {
        setLiveBanner(null);
      }
      showToast(
        'Quote declined. Send us a note via our Contact Form anytime if you need an adjusted quote.',
        'info'
      );
    },
    [authUser, liveBanner, showToast]
  );

  const handleReschedule = useCallback(
    async (appt: Appointment, newDate: string, newTimeFrame: string) => {
      await rescheduleCloudAppointment(appt, newDate, newTimeFrame);
      const activeUser = authUser ?? auth.currentUser;
      if (activeUser) {
        void activeUser
          .getIdToken()
          .then((token) =>
            sendBookingLifecycleNotification({
              event: 'rescheduled',
              appointmentId: appt.id,
              firebaseIdToken: token,
            })
          )
          .catch(() => {});
      }
      showToast(`Appointment rescheduled to ${newDate} at ${newTimeFrame}!`);
    },
    [authUser, showToast]
  );

  const handleCancel = useCallback(
    async (appt: Appointment) => {
      await cancelCloudAppointment(appt);
      const activeUser = authUser ?? auth.currentUser;
      if (activeUser) {
        void activeUser
          .getIdToken()
          .then((token) =>
            sendBookingLifecycleNotification({
              event: 'cancelled',
              appointmentId: appt.id,
              firebaseIdToken: token,
            })
          )
          .catch(() => {});
      }
      showToast('Appointment cancelled.', 'info');
    },
    [authUser, showToast]
  );

  // ==================== OWNER DISPATCH ACTIONS ====================
  const handleOwnerCreateBooking = useCallback(
    async (draft: Omit<Appointment, 'id'>) => {
      if (!isVerifiedOwner || !authUser?.uid) {
        throw new Error('Sign in with an authorized Owner Google Account to create bookings.');
      }
      await ownerCreateCloudAppointment(authUser.uid, draft);
      showToast(`Booking ${draft.code} saved to live Firestore!`);
    },
    [isVerifiedOwner, authUser, showToast]
  );

  const handleOwnerSendQuote = useCallback(
    async (params: {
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
    }) => {
      if (!isVerifiedOwner) {
        throw new Error('Sign in with an authorized Owner Google Account to finalize quotes.');
      }
      const { appointment, laborPrice, partsQuote, totalQuote, quoteLineItems, mechanicNote } =
        params;
      const sanitizedItems = sanitizeQuoteLineItems(quoteLineItems);
      const fallbackTravel = resolveAppointmentTravelFields(appointment);
      const calculatedTravelFee =
        params.calculatedTravelFee ?? fallbackTravel.calculatedTravelFee;
      const finalTravelFee = params.finalTravelFee ?? fallbackTravel.finalTravelFee;
      const travelFeeWaived = params.travelFeeWaived ?? fallbackTravel.travelFeeWaived;
      const isOutsideStandardRadius =
        params.isOutsideStandardRadius ?? fallbackTravel.isOutsideStandardRadius;

      await ownerSendQuoteCloud({
        appointmentId: appointment.id,
        laborPrice,
        partsQuote,
        totalQuote,
        quoteLineItems: sanitizedItems,
        mechanicNote,
        address: appointment.address,
        zoneId: params.travelZoneId !== undefined ? params.travelZoneId : fallbackTravel.zoneId,
        calculatedTravelFee,
        finalTravelFee,
        travelFeeWaived,
        isOutsideStandardRadius,
        depositRequired: params.depositRequired,
        depositAmount: params.depositAmount,
        existingDepositStatus: appointment.depositStatus,
        existingDepositPaidAmount: appointment.depositPaidAmount,
      });
      showToast(`Quote ($${formatCurrency(totalQuote)}) sent live to ${appointment.customerName}!`);
    },
    [isVerifiedOwner, showToast]
  );

  const handleOwnerRecordDeposit = useCallback(
    async (params: {
      appointment: Appointment;
      depositStatus: DepositStatus;
      depositPaidAmount: number;
      depositPaymentMethod: DepositPaymentMethod;
      confirmSlot?: boolean;
    }) => {
      if (!isVerifiedOwner) {
        throw new Error('Sign in with an authorized Owner Google Account to record deposits.');
      }
      if (params.confirmSlot) {
        const booked = getBookedSlotsForDate(
          params.appointment.date,
          ownerCloudAppointments,
          publicBookedSlots,
          params.appointment.id
        );
        if (booked.has(params.appointment.timeFrame)) {
          throw new Error(
            `${params.appointment.timeFrame} on ${params.appointment.date} is already locked or blocked. Unblock or reschedule first.`
          );
        }
      }
      await ownerRecordDepositCloud(params);
    },
    [isVerifiedOwner, ownerCloudAppointments, publicBookedSlots]
  );

  const handleOwnerRecordFinalPayment = useCallback(
    async (params: {
      appointment: Appointment;
      finalPaymentStatus: FinalPaymentStatus;
      finalPaymentMethod: string;
    }) => {
      if (!isVerifiedOwner) {
        throw new Error('Sign in with an authorized Owner Google Account to record payments.');
      }
      await ownerRecordFinalPaymentCloud(params);
    },
    [isVerifiedOwner]
  );

  const handleOwnerRedeemAppointmentReward = useCallback(
    async (appointment: Appointment, member: LoyaltyMember) => {
      if (appointment.loyaltyRewardRedeemed || !isVerifiedOwner) return;
      const res = await ownerRedeemAppointmentRewardCloud(appointment, member);
      if (res.redeemed) {
        showToast(
          `Redeemed 1× $35 Loyalty Reward for ${member.name} (${res.nextMember.availableRewards} remaining).`
        );
      } else {
        showToast(`${member.name} has no available $35 rewards to redeem.`, 'error');
      }
    },
    [isVerifiedOwner, showToast]
  );

  const handleOwnerAwardLoyaltyStamp = useCallback(
    async (appointment: Appointment, member: LoyaltyMember) => {
      if (appointment.loyaltyStampAwarded || !isVerifiedOwner) return;
      const { nextMember, unlockedRewardsCount } = await ownerAwardLoyaltyStampCloud(
        appointment,
        member
      );
      showToast(
        unlockedRewardsCount > 0
          ? `+1 Stamp awarded to ${member.name}! 4 stamps reached — $35 Labor Credit unlocked!`
          : `+1 Stamp awarded to ${member.name} (${nextMember.stamps}/4 stamps).`
      );
    },
    [isVerifiedOwner, showToast]
  );

  const handleOwnerAwardReferrerStamp = useCallback(
    async (appointment: Appointment, referrer: LoyaltyMember) => {
      if (appointment.referrerStampAwarded || !isVerifiedOwner) return;
      const { nextMember, unlockedRewardsCount } = await ownerAwardReferrerStampCloud(
        appointment,
        referrer
      );
      showToast(
        unlockedRewardsCount > 0
          ? `+1 Referral Bonus Stamp awarded to ${referrer.name} — $35 Labor Credit unlocked!`
          : `+1 Referral Bonus Stamp awarded to ${referrer.name} (${nextMember.stamps}/4 stamps).`
      );
    },
    [isVerifiedOwner, showToast]
  );

  const handleOwnerManualAdjustStamps = useCallback(
    async (member: LoyaltyMember, delta: 1 | -1) => {
      if (!isVerifiedOwner) return;
      const { nextMember, unlockedRewardsCount } = applyStampDelta(member, delta, {
        note: delta > 0 ? 'Owner manual +1 stamp adjustment' : 'Owner manual -1 stamp adjustment',
        type: 'manual-adjustment',
        incrementLifetimeServices: false,
      });
      await ownerUpdateLoyaltyMemberCloud(nextMember);
      showToast(
        unlockedRewardsCount > 0
          ? `${member.name} reached 4 stamps — $35 Labor Credit unlocked!`
          : `Updated ${member.name}: ${nextMember.stamps}/4 stamps.`
      );
    },
    [isVerifiedOwner, showToast]
  );

  const handleOwnerManualRedeemReward = useCallback(
    async (member: LoyaltyMember) => {
      if (!isVerifiedOwner) return;
      const res = redeemLoyaltyReward(member, {
        note: 'Owner manual $35 Labor Credit redemption',
      });
      if (!res.redeemed) {
        showToast(`${member.name} has no available rewards to redeem.`, 'error');
        return;
      }
      await ownerUpdateLoyaltyMemberCloud(res.nextMember);
      showToast(
        `Redeemed 1× $35 reward for ${member.name} (${res.nextMember.availableRewards} remaining).`
      );
    },
    [isVerifiedOwner, showToast]
  );

  const handleOwnerEditLoyaltyMember = useCallback(
    async (updatedMember: LoyaltyMember) => {
      if (!isVerifiedOwner) {
        throw new Error('Sign in with an authorized Owner Google Account to edit members.');
      }
      await ownerUpdateLoyaltyMemberCloud(updatedMember);
      showToast(`Saved changes for ${updatedMember.name}.`);
    },
    [isVerifiedOwner, showToast]
  );

  const handleOwnerDeleteLoyaltyMember = useCallback(
    async (member: LoyaltyMember) => {
      if (!isVerifiedOwner) {
        throw new Error('Sign in with an authorized Owner Google Account to delete members.');
      }
      await ownerDeleteLoyaltyMemberCloud(member);
      showToast(
        `Permanently deleted & deactivated ${member.name || member.referralCode} (invite code ${member.referralCode} disabled).`,
        'info',
        5500
      );
    },
    [isVerifiedOwner, showToast]
  );

  const handleOwnerUpdateStatus = useCallback(
    async (appointment: Appointment, newStatus: AppointmentStatus) => {
      if (!isVerifiedOwner) {
        throw new Error('Sign in with an authorized Owner Google Account to update status.');
      }
      if (newStatus === 'Confirmed') {
        const booked = getBookedSlotsForDate(
          appointment.date,
          ownerCloudAppointments,
          publicBookedSlots,
          appointment.id
        );
        if (booked.has(appointment.timeFrame)) {
          showToast(
            `${appointment.timeFrame} on ${appointment.date} is already locked or blocked. Unblock or reschedule first.`,
            'error'
          );
          return;
        }
      }

      await ownerUpdateStatusCloud(appointment, newStatus);
      showToast(`${appointment.code} marked as ${newStatus}.`);

      if (newStatus === 'Completed') {
        const plan = planCompletionLoyaltyFulfillment(appointment, ownerCloudLoyaltyMembers);

        if (plan.shouldRedeemReward && plan.customerMember) {
          await handleOwnerRedeemAppointmentReward(appointment, plan.customerMember);
        }

        if (plan.shouldAwardCustomerStamp && plan.customerMember) {
          await handleOwnerAwardLoyaltyStamp(appointment, plan.customerMember);
        }

        if (plan.shouldAwardReferrerStamp && plan.referrerMember) {
          await handleOwnerAwardReferrerStamp(appointment, plan.referrerMember);
        }
      }
    },
    [
      isVerifiedOwner,
      ownerCloudAppointments,
      publicBookedSlots,
      ownerCloudLoyaltyMembers,
      handleOwnerRedeemAppointmentReward,
      handleOwnerAwardLoyaltyStamp,
      handleOwnerAwardReferrerStamp,
      showToast,
    ]
  );

  const handleOwnerDeleteBooking = useCallback(
    async (appointment: Appointment) => {
      if (!isVerifiedOwner) {
        throw new Error('Sign in with an authorized Owner Google Account to delete bookings.');
      }
      await ownerDeleteCloudAppointment(appointment);
      showToast(`Deleted booking ${appointment.code}.`, 'info');
    },
    [isVerifiedOwner, showToast]
  );

  const handleOwnerBlockSlot = useCallback(
    async (date: string, timeFrame: string) => {
      if (!isVerifiedOwner) return;
      await ownerBlockSlotCloud(date, timeFrame);
      showToast(`Blocked ${timeFrame} on ${date}.`, 'info');
    },
    [isVerifiedOwner, showToast]
  );

  const handleOwnerUnblockSlot = useCallback(
    async (date: string, timeFrame: string) => {
      if (!isVerifiedOwner) return;
      await ownerUnblockSlotCloud(date, timeFrame);
      showToast(`Unblocked ${timeFrame} on ${date}.`);
    },
    [isVerifiedOwner, showToast]
  );

  const handleOwnerBulkBlockOpen = useCallback(
    async (date: string, timeFrames: string[]) => {
      if (!isVerifiedOwner) return;
      await Promise.all(timeFrames.map((tf) => ownerBlockSlotCloud(date, tf)));
      showToast(`Blocked ${timeFrames.length} open hour(s) on ${date}.`, 'info');
    },
    [isVerifiedOwner, showToast]
  );

  const handleOwnerBulkUnblockManual = useCallback(
    async (date: string, timeFrames: string[]) => {
      if (!isVerifiedOwner) return;
      await Promise.all(timeFrames.map((tf) => ownerUnblockSlotCloud(date, tf)));
      showToast(`Unblocked ${timeFrames.length} manual block(s) on ${date}.`);
    },
    [isVerifiedOwner, showToast]
  );

  const handleOwnerSavePaymentSettings = useCallback(
    async (settings: SitePaymentSettings) => {
      if (!isVerifiedOwner) {
        throw new Error('Sign in with an authorized Owner Google Account to save payment settings.');
      }
      await saveSitePaymentSettingsCloud(settings);
    },
    [isVerifiedOwner]
  );

  const handleOwnerAddAdminEmail = useCallback(
    async (params: {
      email: string;
      name: string;
      roleTitle: string;
      receiveAlerts: boolean;
    }) => {
      if (!isVerifiedOwner || !authUser?.email) {
        throw new Error('Sign in with an authorized Owner Google Account to manage staff access.');
      }
      await addAuthorizedAdminEmailCloud({
        ...params,
        addedByEmail: authUser.email,
      });
    },
    [isVerifiedOwner, authUser?.email]
  );

  const handleOwnerRemoveAdminEmail = useCallback(
    async (email: string) => {
      if (!isVerifiedOwner) {
        throw new Error('Sign in with an authorized Owner Google Account to manage staff access.');
      }
      await removeAuthorizedAdminEmailCloud(email);
    },
    [isVerifiedOwner]
  );

  const handleOwnerPublishBranding = useCallback(
    async (branding: SiteBranding) => {
      if (!isVerifiedOwner) {
        throw new Error('Sign in with an authorized Owner Google Account to publish branding.');
      }
      const clean = sanitizeBrandingInput({ ...branding, updatedAt: Date.now() });
      await saveSiteBrandingCloud(clean);
      showToast('Site photos, branding & mechanic bio published live!');
    },
    [isVerifiedOwner, showToast]
  );

  const handleOwnerResetDatabase = useCallback(
    async (options?: { includeLoyalty?: boolean; includeReviews?: boolean }) => {
      if (!isVerifiedOwner) return;
      await ownerWipeDatabaseCloud(options);
      setNotifications([]);
      setLiveBanner(null);
      const extras: string[] = [];
      if (options?.includeLoyalty) extras.push('loyalty accounts & invite codes');
      if (options?.includeReviews) extras.push('website reviews');
      const suffix = extras.length > 0 ? ` along with ${extras.join(' and ')}` : '';
      showToast(`All bookings and manual hourly blocks${suffix} have been cleared.`, 'info');
    },
    [isVerifiedOwner, showToast]
  );

  const dismissCurrentBanner = useCallback(() => {
    setLiveBanner((current) => {
      if (current?.versionKey) {
        const key = current.versionKey;
        setDismissedBannerVersions((prev) => {
          const next = new Set(prev);
          next.add(key);
          return next;
        });
      }
      return null;
    });
  }, []);

  const jumpToAppointment = useCallback(
    (appointmentId: string) => {
      setHighlightAppointmentId(appointmentId);
      dismissCurrentBanner();
      setAccountSubTab('appointments');
      setActiveTab('account');
      setTimeout(() => {
        const el = document.getElementById(`appt-card-${appointmentId}`);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }, 80);
    },
    [dismissCurrentBanner]
  );

  if (viewMode === 'owner') {
    return (
      <OwnerPortal
        user={authUser}
        authLoading={!authReady || !adminCheckReady}
        authPopupFallbackNeeded={authPopupFallbackNeeded}
        isVerifiedOwner={isVerifiedOwner}
        appointments={ownerCloudAppointments}
        bookedSlots={publicBookedSlots}
        loyaltyMembers={ownerCloudLoyaltyMembers}
        contactMessages={ownerContactMessages}
        websiteReviews={cloudWebsiteReviews}
        siteBranding={effectiveSiteBranding}
        paymentSettings={paymentSettings}
        stripeStatus={stripeStatus}
        authorizedAdmins={authorizedAdmins}
        toasts={toasts}
        onSignInWithGoogle={async () => {
          await handleSignInWithGoogle();
        }}
        onSignOut={handleSignOut}
        onBackToCustomer={handleBackToCustomer}
        onCreateOwnerBooking={handleOwnerCreateBooking}
        onSendQuote={handleOwnerSendQuote}
        onRecordDeposit={handleOwnerRecordDeposit}
        onRecordFinalPayment={handleOwnerRecordFinalPayment}
        onUpdateStatus={handleOwnerUpdateStatus}
        onAwardLoyaltyStamp={handleOwnerAwardLoyaltyStamp}
        onAwardReferrerStamp={handleOwnerAwardReferrerStamp}
        onRedeemAppointmentReward={handleOwnerRedeemAppointmentReward}
        onManualAdjustStamps={handleOwnerManualAdjustStamps}
        onManualRedeemReward={handleOwnerManualRedeemReward}
        onEditLoyaltyMember={handleOwnerEditLoyaltyMember}
        onDeleteLoyaltyMember={handleOwnerDeleteLoyaltyMember}
        onDeleteBooking={handleOwnerDeleteBooking}
        onDeleteContactMessage={ownerDeleteContactMessageCloud}
        onDeleteWebsiteReview={ownerDeleteWebsiteReviewCloud}
        onBlockSlot={handleOwnerBlockSlot}
        onUnblockSlot={handleOwnerUnblockSlot}
        onBulkBlockOpen={handleOwnerBulkBlockOpen}
        onBulkUnblockManual={handleOwnerBulkUnblockManual}
        onSavePaymentSettings={handleOwnerSavePaymentSettings}
        onAddAdminEmail={handleOwnerAddAdminEmail}
        onRemoveAdminEmail={handleOwnerRemoveAdminEmail}
        onRefreshStripeStatus={refreshStripeStatus}
        onPublishBranding={handleOwnerPublishBranding}
        onResetDatabase={handleOwnerResetDatabase}
        onShowToast={showToast}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-offwhite text-slate-800">
      <Header
        activeTab={activeTab}
        siteBranding={effectiveSiteBranding}
        loyaltyMember={cloudLoyaltyMember}
        isSignedIn={Boolean(authUser?.uid)}
        onNavigate={handleNavigate}
        notifications={notifications}
        hasPendingQuote={hasPendingQuote}
        browserNotifPermission={browserNotifPermission}
        onRequestBrowserAlerts={() => void handleRequestBrowserAlerts()}
        onMarkAllRead={() =>
          setNotifications((prev) => prev.map((n) => ({ ...n, unread: false })))
        }
        onClearNotifs={() => setNotifications([])}
        onSelectNotification={(n) => {
          setNotifications((prev) =>
            prev.map((item) => (item.id === n.id ? { ...item, unread: false } : item))
          );
          jumpToAppointment(n.appointmentId);
        }}
        liveBanner={liveBanner}
        onReviewBanner={() => {
          if (liveBanner) jumpToAppointment(liveBanner.appointmentId);
        }}
        onDismissBanner={dismissCurrentBanner}
      />

      <main className="flex-1">
        {activeTab === 'home' && (
          <HomeTab
            siteBranding={effectiveSiteBranding}
            reviews={cloudWebsiteReviews}
            onSubmitReview={handleSubmitWebsiteReview}
            onQuickSchedule={handleQuickScheduleFromHero}
            onQuickBookService={handleQuickBookServiceFromHome}
            onNavigate={handleNavigate}
          />
        )}

        {activeTab === 'account' && (
          <MyAccountTab
            activeSubTab={accountSubTab}
            onSelectSubTab={setAccountSubTab}
            isSignedIn={Boolean(authUser?.uid)}
            authEmail={authUser?.email ?? null}
            authDisplayName={authUser?.displayName ?? null}
            member={cloudLoyaltyMember}
            appointments={cloudAppointments}
            paymentSettings={paymentSettings}
            stripeStatus={stripeStatus}
            garageVehicles={cloudGarageVehicles}
            defaultAddress={defaultGarageAddress}
            bookingDraftPrefill={loyaltyDraftPrefill}
            draftVehicleSummary={draftVehicleSummary}
            draftVehicleAlreadySaved={draftVehicleAlreadySaved}
            saveVehicleOnSignup={bookingDraft.saveVehicleToGarage !== false}
            onToggleSaveVehicleOnSignup={(checked) =>
              handleUpdateBookingDraft({ saveVehicleToGarage: checked })
            }
            onAddDraftVehicleToGarage={handleAddDraftVehicleToGarage}
            hasSavedBookingDraft={savedBookingDraftExists}
            showTutorial={showRewardsTutorial}
            onDismissTutorial={() => setShowRewardsTutorial(false)}
            onReturnToBooking={handleReturnToBookingFromRewards}
            onCompleteProfile={handleCompleteLoyaltyProfile}
            onSignInWithGoogle={() => void handleSignInWithGoogle()}
            authPopupFallbackNeeded={authPopupFallbackNeeded}
            onSignOut={handleSignOut}
            onBookWithReward={handleBookWithLoyaltyReward}
            onSaveGarageVehicle={handleSaveGarageVehicle}
            onDeleteGarageVehicle={handleDeleteGarageVehicle}
            onBookFromGarage={handleBookFromGarage}
            browserNotifPermission={browserNotifPermission}
            onRequestBrowserAlerts={() => void handleRequestBrowserAlerts()}
            onConfirmQuote={handleConfirmQuote}
            onPayStripeDeposit={handlePayStripeDeposit}
            onSubmitP2pDeposit={handleSubmitP2pDeposit}
            onOpenDecline={(appt) => setDeclineModalAppt(appt)}
            onOpenReschedule={(appt) => setRescheduleModalAppt(appt)}
            onOpenCancel={(appt) => setCancelModalAppt(appt)}
            highlightAppointmentId={highlightAppointmentId}
            onRefreshAppointments={handleRefreshCustomerAppointments}
            refreshingAppointments={refreshingAppointments}
            onSwitchTab={handleSwitchTab}
            onShowToast={showToast}
          />
        )}

        {activeTab === 'book-now' && (
          <BookNowTab
            selectedPackage={selectedPackage}
            onChangePackage={setSelectedPackage}
            bookingDraft={bookingDraft}
            onUpdateBookingDraft={handleUpdateBookingDraft}
            onResetBookingDraft={handleResetBookingDraft}
            scrollToReferralSection={scrollToBookingReferral}
            onClearScrollToReferral={() => setScrollToBookingReferral(false)}
            appointments={cloudAppointments}
            publicBookedSlots={publicBookedSlots}
            isSignedIn={Boolean(authUser?.uid)}
            isReturning={returningCustomer}
            loyaltyMember={cloudLoyaltyMember}
            garageVehicles={cloudGarageVehicles}
            garagePrefillVehicle={garagePrefillVehicle}
            onClearGaragePrefill={() => setGaragePrefillVehicle(null)}
            onSelectGarageVehicle={handleBookFromGarage}
            pendingApplyReward={pendingApplyReward}
            onClearPendingReward={() => setPendingApplyReward(false)}
            onLookupReferralCode={handleLookupReferralCode}
            onSignInWithGoogle={async () => {
              await handleSignInWithGoogle();
            }}
            authPopupFallbackNeeded={authPopupFallbackNeeded}
            browserNotifPermission={browserNotifPermission}
            onRequestBrowserAlerts={() => void handleRequestBrowserAlerts()}
            onCreateAppointment={handleCreateAppointment}
            onOutsideRadiusBlocked={(res) => setOutsideRadiusModalResult(res)}
            onSwitchTab={handleSwitchTab}
            onShowToast={showToast}
          />
        )}

        {activeTab === 'services' && (
          <PackagesTab
            onSelectPackage={handleSelectPackage}
            onSwitchTab={handleSwitchTab}
          />
        )}

        {activeTab === 'service-area' && (
          <ServiceAreaTab
            onBookWithAddress={(addr) => {
              const split = splitServiceAddress(addr);
              const matched = matchTravelZone({
                address: addr,
                city: split.city,
                zipCode: split.zipCode,
              });
              handleUpdateBookingDraft({
                streetAddress: split.streetAddress || '',
                address: addr,
                zipCode: split.zipCode || '',
                inferredCity: matched?.matchedCity || split.city || '',
                selectedZoneOption: matched?.matchedCity || '',
              });
              handleSwitchTab('book-now');
            }}
          />
        )}

        {activeTab === 'testimonials' && (
          <TestimonialsTab
            reviews={cloudWebsiteReviews}
            onSubmitReview={handleSubmitWebsiteReview}
            onBookNow={() => handleSwitchTab('book-now')}
          />
        )}

        {activeTab === 'meet-mechanic' && (
          <MeetMechanicTab
            siteBranding={effectiveSiteBranding}
            onSwitchTab={handleSwitchTab}
          />
        )}

        {activeTab === 'faq' && <FaqTab onSwitchTab={handleSwitchTab} />}

        {activeTab === 'contact' && (
          <ContactTab
            onSubmitMessage={handleSubmitContactMessage}
            onBookNow={() => handleSwitchTab('book-now')}
            onGoToFaq={() => handleSwitchTab('faq')}
          />
        )}
      </main>

      <Footer
        siteBranding={effectiveSiteBranding}
        onNavigate={handleNavigate}
      />

      {/* Modals */}
      <OutsideRadiusModal
        result={outsideRadiusModalResult}
        onClose={() => setOutsideRadiusModalResult(null)}
        onViewCoveredCities={() => {
          setOutsideRadiusModalResult(null);
          handleSwitchTab('service-area');
        }}
      />

      <DeclineQuoteModal
        appointment={declineModalAppt}
        onClose={() => setDeclineModalAppt(null)}
        onConfirmDecline={handleDeclineQuote}
      />

      <RescheduleModal
        appointment={rescheduleModalAppt}
        appointments={cloudAppointments}
        publicBookedSlots={publicBookedSlots}
        onClose={() => setRescheduleModalAppt(null)}
        onSaveReschedule={handleReschedule}
      />

      <CancelModal
        appointment={cancelModalAppt}
        onClose={() => setCancelModalAppt(null)}
        onConfirmCancel={handleCancel}
      />

      {/* Toast Container */}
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
