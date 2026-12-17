import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  cancelCloudAppointment,
  completeGoogleRedirectSignIn,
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
  ownerDeleteLoyaltyMemberCloud,
  ownerRedeemAppointmentRewardCloud,
  ownerSendQuoteCloud,
  ownerUnblockSlotCloud,
  ownerUpdateLoyaltyMemberCloud,
  ownerUpdateStatusCloud,
  ownerWipeDatabaseCloud,
  rescheduleCloudAppointment,
  saveGarageVehicleCloud,
  saveSiteBrandingCloud,
  sendPasswordResetCloud,
  signInWithEmailPasswordCloud,
  signInWithGoogle,
  signOutUser,
  signUpLoyaltyWithEmailPasswordCloud,
  subscribeAllLoyaltyMembers,
  subscribeCustomerAppointments,
  subscribeDeactivatedAccount,
  subscribeGarageVehicles,
  subscribeLoyaltyMember,
  subscribeOwnerAppointments,
  subscribePublicBookedSlots,
  subscribeSiteBranding,
  subscribeToAuth,
  subscribeWebsiteReviews,
} from './firebase';
import type {
  AccountSubTab,
  Appointment,
  AppointmentStatus,
  BookedSlot,
  BookingFormDraft,
  CustomerNotification,
  GarageVehicle,
  LoyaltyMember,
  PackageName,
  QuoteLineItems,
  ReferralCodeLookupResult,
  ServiceRadiusResult,
  SiteBranding,
  TabKey,
  ToastMessage,
  WebsiteReview,
} from './types/booking';
import {
  buildSlotId,
  createEmptyBookingDraft,
  findActiveQuoteBannerTarget,
  formatCurrency,
  getBookedSlotsForDate,
  getQuoteAlertVersionKey,
  hasSubstantialBookingDraft,
  isQuoteNewlyReadyOrUpdated,
  normalizeStatus,
  sanitizeAppointmentInput,
  sanitizeBookingDraft,
  sanitizeQuoteLineItems,
  sanitizeVin,
  splitFullName,
  type CustomerQuoteRemovalResult,
} from './utils/bookingLogic';
import {
  OWNER_BLOCK_APPOINTMENT_ID,
  OWNER_EMAIL,
  ZERO_LABOR_ADDONS,
} from './utils/constants';
import { formatEmailAuthError, formatGoogleAuthError } from './utils/authError';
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
  sanitizeWebsiteReviewInput,
  type ContactDraftInput,
  type ReviewDraftInput,
} from './utils/reviewsContactLogic';
import { matchTravelZone, type TravelZoneId } from './config/siteConfig';
import {
  formatCustomerTravelLine,
  resolveAppointmentTravelFields,
} from './utils/travelFeeLogic';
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
import { IntroVideoOverlay } from './components/IntroVideoOverlay';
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

const LOCAL_APPOINTMENTS_KEY = 'sts_customer_appointments_v1';
const LOCAL_BLOCKS_KEY = 'sts_owner_manual_blocks_v1';
const LOCAL_BRANDING_KEY = 'sts_site_branding_v1';
const LOCAL_LOYALTY_MEMBERS_KEY = 'sts_loyalty_members_v1';
const LOCAL_GARAGE_KEY = 'sts_garage_vehicles_v1';
const LOCAL_REVIEWS_KEY = 'sts_website_reviews_v1';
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

function loadLocalAppointments(): Appointment[] {
  try {
    const raw = window.localStorage.getItem(LOCAL_APPOINTMENTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Appointment[]) : [];
  } catch {
    return [];
  }
}

function saveLocalAppointments(items: Appointment[]): void {
  try {
    window.localStorage.setItem(LOCAL_APPOINTMENTS_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors
  }
}

function loadLocalBlocks(): BookedSlot[] {
  try {
    const raw = window.localStorage.getItem(LOCAL_BLOCKS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as BookedSlot[]) : [];
  } catch {
    return [];
  }
}

function saveLocalBlocks(slots: BookedSlot[]): void {
  try {
    window.localStorage.setItem(LOCAL_BLOCKS_KEY, JSON.stringify(slots));
  } catch {
    // Ignore storage quota errors
  }
}

function loadLocalBranding(): SiteBranding {
  try {
    const raw = window.localStorage.getItem(LOCAL_BRANDING_KEY);
    if (!raw) return EMPTY_BRANDING;
    return sanitizeBrandingInput(JSON.parse(raw) as Partial<SiteBranding>);
  } catch {
    return EMPTY_BRANDING;
  }
}

function saveLocalBranding(branding: SiteBranding): void {
  try {
    window.localStorage.setItem(LOCAL_BRANDING_KEY, JSON.stringify(branding));
  } catch {
    // Ignore storage quota errors
  }
}

function loadLocalLoyaltyMembers(): LoyaltyMember[] {
  try {
    const raw = window.localStorage.getItem(LOCAL_LOYALTY_MEMBERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as LoyaltyMember[]) : [];
  } catch {
    return [];
  }
}

function saveLocalLoyaltyMembers(members: LoyaltyMember[]): void {
  try {
    window.localStorage.setItem(LOCAL_LOYALTY_MEMBERS_KEY, JSON.stringify(members));
  } catch {
    // Ignore storage quota errors
  }
}

function loadLocalGarageVehicles(): GarageVehicle[] {
  try {
    const raw = window.localStorage.getItem(LOCAL_GARAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as GarageVehicle[]) : [];
  } catch {
    return [];
  }
}

function saveLocalGarageVehicles(vehicles: GarageVehicle[]): void {
  try {
    window.localStorage.setItem(LOCAL_GARAGE_KEY, JSON.stringify(vehicles));
  } catch {
    // Ignore storage quota errors
  }
}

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

function loadLocalWebsiteReviews(): WebsiteReview[] {
  try {
    const raw = window.localStorage.getItem(LOCAL_REVIEWS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as WebsiteReview[]) : [];
  } catch {
    return [];
  }
}

function saveLocalWebsiteReviews(reviews: WebsiteReview[]): void {
  try {
    window.localStorage.setItem(LOCAL_REVIEWS_KEY, JSON.stringify(reviews));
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
  const [returnToBookingAfterAuth, setReturnToBookingAfterAuth] = useState(false);
  const [showRewardsTutorial, setShowRewardsTutorial] = useState(false);
  const [scrollToBookingReferral, setScrollToBookingReferral] = useState(false);
  const [garagePrefillVehicle, setGaragePrefillVehicle] = useState<GarageVehicle | null>(null);
  const [signedInViaExistingAccount, setSignedInViaExistingAccount] = useState(false);

  // Auth & Firestore state
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [cloudAppointments, setCloudAppointments] = useState<Appointment[]>([]);
  const [ownerCloudAppointments, setOwnerCloudAppointments] = useState<Appointment[]>([]);
  const [localAppointments, setLocalAppointments] = useState<Appointment[]>(loadLocalAppointments);
  const [publicBookedSlots, setPublicBookedSlots] = useState<BookedSlot[]>([]);
  const [localBlockedSlots, setLocalBlockedSlots] = useState<BookedSlot[]>(loadLocalBlocks);
  const [cloudBranding, setCloudBranding] = useState<SiteBranding | null>(null);
  const [localBranding, setLocalBranding] = useState<SiteBranding>(loadLocalBranding);
  const [cloudWebsiteReviews, setCloudWebsiteReviews] = useState<WebsiteReview[]>([]);
  const [localWebsiteReviews, setLocalWebsiteReviews] = useState<WebsiteReview[]>(
    loadLocalWebsiteReviews
  );

  // Driveway Rewards Loyalty & My Garage state
  const [cloudLoyaltyMember, setCloudLoyaltyMember] = useState<LoyaltyMember | null>(null);
  const [ownerCloudLoyaltyMembers, setOwnerCloudLoyaltyMembers] = useState<LoyaltyMember[]>([]);
  const [localLoyaltyMembers, setLocalLoyaltyMembers] = useState<LoyaltyMember[]>(
    loadLocalLoyaltyMembers
  );
  const [cloudGarageVehicles, setCloudGarageVehicles] = useState<GarageVehicle[]>([]);
  const [localGarageVehicles, setLocalGarageVehicles] = useState<GarageVehicle[]>(
    loadLocalGarageVehicles
  );
  const [loyaltyAuthModeIntent, setLoyaltyAuthModeIntent] = useState<'signin' | 'signup'>('signin');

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
  const allowGoogleSignupProfileRef = useRef(false);
  const deactivationHandledUidRef = useRef<string | null>(null);

  const isVerifiedOwner = Boolean(
    authUser?.emailVerified &&
      authUser.email?.toLowerCase() === OWNER_EMAIL.toLowerCase()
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

  // Persist local session state & keep open tabs in sync for local-only appointments
  useEffect(() => {
    saveLocalAppointments(localAppointments);
  }, [localAppointments]);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === LOCAL_APPOINTMENTS_KEY) {
        setLocalAppointments(loadLocalAppointments());
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  useEffect(() => {
    saveLocalBlocks(localBlockedSlots);
  }, [localBlockedSlots]);

  useEffect(() => {
    saveLocalBranding(localBranding);
  }, [localBranding]);

  useEffect(() => {
    saveLocalLoyaltyMembers(localLoyaltyMembers);
  }, [localLoyaltyMembers]);

  useEffect(() => {
    saveLocalGarageVehicles(localGarageVehicles);
  }, [localGarageVehicles]);

  useEffect(() => {
    saveLocalWebsiteReviews(localWebsiteReviews);
  }, [localWebsiteReviews]);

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

  // Firebase Auth listener + handle redirect return on standalone hosts (e.g. mobile/Vercel)
  useEffect(() => {
    const unsub = subscribeToAuth((user) => {
      setAuthUser(user);
      setAuthReady(true);
    });

    void completeGoogleRedirectSignIn()
      .then((redirectUser) => {
        if (redirectUser) {
          showToast('Signed in with Google! Live cloud sync is now active.');
        }
      })
      .catch((err) => {
        const formatted = formatGoogleAuthError(err, window.location.hostname);
        console.error('Google redirect sign-in error:', formatted.code, err);
        showToast(formatted.message, formatted.tone, formatted.durationMs);
      });

    return unsub;
  }, [showToast]);

  // Public Booked Slots real-time listener (non-PII, includes owner manual blocks)
  useEffect(() => {
    const unsub = subscribePublicBookedSlots((slots) => {
      setPublicBookedSlots(slots);
    });
    return unsub;
  }, []);

  // Live Site Branding listener (public read)
  useEffect(() => {
    const unsub = subscribeSiteBranding((branding) => {
      setCloudBranding(branding);
    });
    return unsub;
  }, []);

  // Live Website Reviews listener (public read)
  useEffect(() => {
    const unsub = subscribeWebsiteReviews((reviews) => {
      setCloudWebsiteReviews(reviews);
    });
    return unsub;
  }, []);

  // Owner cloud appointments & loyalty members live listeners (only when verified owner)
  useEffect(() => {
    if (!authReady || !isVerifiedOwner) {
      setOwnerCloudAppointments([]);
      setOwnerCloudLoyaltyMembers([]);
      return;
    }
    const unsubAppts = subscribeOwnerAppointments(
      (items) => {
        setOwnerCloudAppointments(items);
      },
      (err) => {
        console.warn('Owner appointments listener warning:', err.message);
      }
    );
    const unsubMembers = subscribeAllLoyaltyMembers(
      (members) => {
        setOwnerCloudLoyaltyMembers(members);
      },
      (err) => {
        console.warn('Owner loyalty members listener warning:', err.message);
      }
    );
    return () => {
      unsubAppts();
      unsubMembers();
    };
  }, [authReady, isVerifiedOwner]);

  // Customer Loyalty Member live listener + automatic permanent deactivation enforcement
  useEffect(() => {
    if (!authReady || !authUser?.uid) {
      setCloudLoyaltyMember(null);
      deactivationHandledUidRef.current = null;
      return;
    }

    const uid = authUser.uid;
    const isPasswordProvider = authUser.providerData.some((p) => p.providerId === 'password');

    const enforceDeactivatedSignOut = (reason: string) => {
      if (isVerifiedOwner || authSignUpInProgressRef.current) return;
      if (deactivationHandledUidRef.current === uid) return;
      deactivationHandledUidRef.current = uid;
      setCloudLoyaltyMember(null);
      setCloudGarageVehicles([]);
      setSignedInViaExistingAccount(false);
      setLocalLoyaltyMembers((prev) => prev.filter((m) => m.uid !== uid));
      setLocalGarageVehicles([]);
      void signOutUser().catch(() => {
        // Ignore sign-out errors if already signed out
      });
      showToast(reason, 'error', 8000);
    };

    const unsubMember = subscribeLoyaltyMember(uid, (member, meta) => {
      setCloudLoyaltyMember(member);
      if (member) {
        allowGoogleSignupProfileRef.current = false;
        deactivationHandledUidRef.current = null;
        return;
      }
      // If Firestore server confirms an email/password account has no loyalty profile,
      // it was permanently deleted by the owner — immediately sign out so refresh never restores it.
      if (!meta.fromCache && isPasswordProvider && !isVerifiedOwner && !authSignUpInProgressRef.current) {
        enforceDeactivatedSignOut(
          'This account has been deactivated. Switch to Create Account if you would like to sign up again.'
        );
      }
    });

    const unsubDeactivated = isVerifiedOwner
      ? () => {}
      : subscribeDeactivatedAccount(uid, (isDeactivated) => {
          if (isDeactivated && !allowGoogleSignupProfileRef.current && !authSignUpInProgressRef.current) {
            enforceDeactivatedSignOut(
              'Your account has been deactivated and removed from Driveway Rewards. Create a new account if you would like to sign up again.'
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
    const unsub = subscribeGarageVehicles(authUser.uid, (vehicles) => {
      setCloudGarageVehicles(vehicles);
    });
    return unsub;
  }, [authReady, authUser]);

  // Push local guest bookings up to Firestore automatically once customer signs in
  useEffect(() => {
    if (!authReady || !authUser?.uid || isVerifiedOwner) return;
    if (localAppointments.length === 0) return;

    const unsynced = localAppointments.filter(
      (a) => a.source !== 'cloud' && a.status === 'Estimate Requested'
    );
    if (unsynced.length === 0) return;

    let cancelled = false;
    (async () => {
      for (const item of unsynced) {
        if (cancelled) break;
        try {
          const { id: _oldId, source: _oldSrc, ...rest } = item;
          await createCloudAppointment(authUser.uid, rest);
          if (!cancelled) {
            setLocalAppointments((prev) => prev.filter((x) => x.id !== item.id));
          }
        } catch (err) {
          console.error('Could not sync local appointment to cloud:', err);
        }
      }
      if (!cancelled && unsynced.length > 0) {
        showToast('Your estimate request is now synced for live quote updates!');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authReady, authUser, isVerifiedOwner, localAppointments, showToast]);

  // Process incoming customer appointments (both live onSnapshot and manual server refresh)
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
            message: `${a.code}: Review your itemized Labor + Oil/Parts quote and Confirm or Decline your ${a.timeFrame} appointment.`,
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

  // Customer cloud appointments live listener + quote change notifications
  useEffect(() => {
    snapshotTrackerRef.current.clear();
    initialCloudLoadRef.current = false;

    if (!authReady || !authUser?.uid) {
      setCloudAppointments([]);
      return;
    }

    const unsub = subscribeCustomerAppointments(authUser.uid, (incoming) => {
      processIncomingCustomerAppointments(incoming);
    });

    return unsub;
  }, [authReady, authUser?.uid, processIncomingCustomerAppointments]);

  const handleRefreshCustomerAppointments = useCallback(async () => {
    if (!authUser?.uid) {
      showToast('Sign in to check for live quote updates.', 'info');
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

  const effectiveSiteBranding = useMemo<SiteBranding>(() => {
    if (cloudBranding && (cloudBranding.updatedAt || 0) >= (localBranding.updatedAt || 0)) {
      return cloudBranding;
    }
    return localBranding;
  }, [cloudBranding, localBranding]);

  const combinedBookedSlots = useMemo<BookedSlot[]>(() => {
    const byId = new Map<string, BookedSlot>();
    for (const s of publicBookedSlots) byId.set(s.id, s);
    for (const s of localBlockedSlots) {
      if (!byId.has(s.id)) byId.set(s.id, s);
    }
    return Array.from(byId.values());
  }, [publicBookedSlots, localBlockedSlots]);

  const mergedAppointments = useMemo(() => {
    const cloudCodes = new Set(cloudAppointments.map((a) => a.code));
    const localOnly = localAppointments.filter((a) => !cloudCodes.has(a.code));
    return [...cloudAppointments, ...localOnly].sort((a, b) => b.createdAt - a.createdAt);
  }, [cloudAppointments, localAppointments]);

  const ownerAppointments = useMemo(() => {
    if (isVerifiedOwner) {
      return [...ownerCloudAppointments].sort((a, b) => b.createdAt - a.createdAt);
    }
    const cloudCodes = new Set(cloudAppointments.map((a) => a.code));
    const localOnly = localAppointments.filter((a) => !cloudCodes.has(a.code));
    return [...cloudAppointments, ...localOnly].sort((a, b) => b.createdAt - a.createdAt);
  }, [isVerifiedOwner, ownerCloudAppointments, cloudAppointments, localAppointments]);

  const ownerLoyaltyMembers = useMemo(() => {
    if (isVerifiedOwner) {
      return [...ownerCloudLoyaltyMembers].sort((a, b) => b.updatedAt - a.updatedAt);
    }
    const cloudSource = cloudLoyaltyMember ? [cloudLoyaltyMember] : [];
    const cloudUids = new Set(cloudSource.map((m) => m.uid));
    const localOnly = localLoyaltyMembers.filter((m) => !cloudUids.has(m.uid));
    return [...cloudSource, ...localOnly].sort((a, b) => b.updatedAt - a.updatedAt);
  }, [isVerifiedOwner, ownerCloudLoyaltyMembers, cloudLoyaltyMember, localLoyaltyMembers]);

  const activeLoyaltyMember = useMemo(() => {
    if (authUser?.uid) {
      return cloudLoyaltyMember;
    }
    return null;
  }, [cloudLoyaltyMember, authUser]);

  const activeGarageVehicles = useMemo(() => {
    if (authUser?.uid) {
      return cloudGarageVehicles;
    }
    return localGarageVehicles;
  }, [authUser?.uid, cloudGarageVehicles, localGarageVehicles]);

  const returningCustomer = useMemo(
    () =>
      isReturningCustomer({
        isSignedIn: Boolean(authUser?.uid),
        member: activeLoyaltyMember,
        appointments: mergedAppointments,
        signedInViaExistingAccount,
      }),
    [authUser?.uid, activeLoyaltyMember, mergedAppointments, signedInViaExistingAccount]
  );

  const hasPendingQuote = useMemo(
    () => mergedAppointments.some((a) => normalizeStatus(a.status) === 'Quoted'),
    [mergedAppointments]
  );

  // Automatically surface the Quote Ready top banner on BOTH live updates and page refresh
  useEffect(() => {
    const candidate = findActiveQuoteBannerTarget(mergedAppointments, dismissedBannerVersions);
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
  }, [mergedAppointments, dismissedBannerVersions]);

  const mergedWebsiteReviews = useMemo<WebsiteReview[]>(() => {
    const byId = new Map<string, WebsiteReview>();
    for (const r of cloudWebsiteReviews) byId.set(r.id, r);
    for (const r of localWebsiteReviews) {
      if (!byId.has(r.id)) byId.set(r.id, r);
    }
    return Array.from(byId.values()).sort((a, b) => b.createdAt - a.createdAt);
  }, [cloudWebsiteReviews, localWebsiteReviews]);

  const handleSwitchTab = useCallback((tab: TabKey) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleNavigate = useCallback(
    (tab: TabKey, options?: NavigateOptions) => {
      if (tab === 'account' && options?.accountIntent) {
        if (options.accountIntent === 'login') {
          setLoyaltyAuthModeIntent('signin');
          setAccountSubTab(authUser?.uid ? 'appointments' : 'rewards');
        } else if (options.accountIntent === 'signup') {
          setLoyaltyAuthModeIntent('signup');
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

  const handleSubmitWebsiteReview = useCallback(
    async (input: ReviewDraftInput) => {
      try {
        const created = await createWebsiteReviewCloud(input);
        setLocalWebsiteReviews((prev) => [created, ...prev.filter((r) => r.id !== created.id)]);
      } catch (err) {
        console.warn('Cloud review save fallback to local device:', err);
        const clean = sanitizeWebsiteReviewInput(input);
        const fallbackReview: WebsiteReview = {
          id: `local-review-${Date.now()}`,
          ...clean,
          source: 'local',
          createdAt: Date.now(),
        };
        setLocalWebsiteReviews((prev) => [fallbackReview, ...prev]);
      }
      showToast('Thank you! Your website review is now live.');
    },
    [showToast]
  );

  const handleSubmitContactMessage = useCallback(
    async (input: ContactDraftInput) => {
      try {
        await createContactMessageCloud(input);
      } catch (err) {
        console.warn('Contact message cloud write warning:', err);
      }
      showToast('Message sent! We will reply to your email shortly.');
    },
    [showToast]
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

  const handleSignInWithGoogle = useCallback(async () => {
    try {
      const signingUpIntent = loyaltyAuthModeIntent === 'signup';
      if (signingUpIntent) {
        allowGoogleSignupProfileRef.current = true;
      }
      const user = await signInWithGoogle();
      if (user) {
        const isOwnerAccount =
          user.emailVerified && user.email?.toLowerCase() === OWNER_EMAIL.toLowerCase();
        if (!isOwnerAccount && !signingUpIntent) {
          const [deactivated, hasProfile] = await Promise.all([
            isAccountDeactivatedCloud(user.uid),
            hasActiveLoyaltyProfileCloud(user.uid),
          ]);
          if (deactivated && !hasProfile) {
            allowGoogleSignupProfileRef.current = false;
            await signOutUser();
            showToast(
              'This account has been deactivated. Switch to Create Account to sign up again.',
              'error',
              8000
            );
            return;
          }
        }
        setSignedInViaExistingAccount(!signingUpIntent);
        showToast('Signed in with Google! Live cloud sync is now active.');
      }
    } catch (err) {
      allowGoogleSignupProfileRef.current = false;
      const formatted = formatGoogleAuthError(err, window.location.hostname);
      console.error('Google sign-in error:', formatted.code, err);
      showToast(formatted.message, formatted.tone, formatted.durationMs);
    }
  }, [loyaltyAuthModeIntent, showToast]);

  const handleSignOut = useCallback(async () => {
    allowGoogleSignupProfileRef.current = false;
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
      setReturnToBookingAfterAuth(false);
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
      isVehicleAlreadyInGarage(activeGarageVehicles, {
        vin: bookingDraft.vin,
        year: bookingDraft.year,
        make: bookingDraft.make,
        model: bookingDraft.model,
        engine: bookingDraft.engine,
      })
    );
  }, [
    draftVehicleSummary,
    activeGarageVehicles,
    bookingDraft.vin,
    bookingDraft.year,
    bookingDraft.make,
    bookingDraft.model,
    bookingDraft.engine,
  ]);

  const defaultGarageAddress = useMemo(
    () => bookingDraft.address.trim() || mergedAppointments[0]?.address || '',
    [bookingDraft.address, mergedAppointments]
  );

  // ==================== MY GARAGE HANDLERS ====================
  const handleSaveGarageVehicle = useCallback(
    async (
      input: Omit<GarageVehicle, 'id' | 'createdAt' | 'updatedAt'>,
      existingId?: string
    ) => {
      const clean = sanitizeGarageVehicleInput(input);
      if (authUser?.uid) {
        await saveGarageVehicleCloud(authUser.uid, clean, existingId);
        showToast(
          existingId
            ? `Updated ${clean.year} ${clean.make} ${clean.model} in My Garage.`
            : `Saved ${clean.year} ${clean.make} ${clean.model} to My Garage!`
        );
        return;
      }

      const now = Date.now();
      setLocalGarageVehicles((prev) => {
        if (existingId) {
          return prev.map((v) =>
            v.id === existingId ? { ...v, ...clean, updatedAt: now } : v
          );
        }
        const created: GarageVehicle = {
          ...clean,
          id: `garage-${now}-${Math.random().toString(36).slice(2, 6)}`,
          createdAt: now,
          updatedAt: now,
        };
        return [created, ...prev];
      });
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
      if (authUser?.uid) {
        await deleteGarageVehicleCloud(authUser.uid, vehicleId);
      } else {
        setLocalGarageVehicles((prev) => prev.filter((v) => v.id !== vehicleId));
      }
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
    const existing = isVehicleAlreadyInGarage(activeGarageVehicles, vehiclePayload);
    if (existing) {
      showToast(
        `${vehiclePayload.year} ${vehiclePayload.make} ${vehiclePayload.model} is already in My Garage!`,
        'info'
      );
      return;
    }
    await handleSaveGarageVehicle(vehiclePayload);
  }, [bookingDraft, selectedPackage, activeGarageVehicles, handleSaveGarageVehicle, showToast]);

  const handleBookFromGarage = useCallback(
    (vehicle: GarageVehicle) => {
      const { draft, packageType } = buildBookingDraftFromGarageVehicle({
        vehicle,
        member: activeLoyaltyMember,
        fallbackContact: {
          customerName: bookingDraft.customerName || authUser?.displayName || '',
          phone: bookingDraft.phone,
          email: bookingDraft.email || authUser?.email || '',
          address: bookingDraft.address || mergedAppointments[0]?.address || '',
        },
      });
      setSelectedPackage(packageType);
      setBookingDraft(draft);
      setGaragePrefillVehicle(vehicle);
      setShowRewardsTutorial(false);
      setReturnToBookingAfterAuth(false);
      setActiveTab('book-now');
      showToast(
        `Autofilled ${vehicle.year} ${vehicle.make} ${vehicle.model} — just update your current mileage and submit!`
      );
    },
    [
      activeLoyaltyMember,
      authUser?.displayName,
      authUser?.email,
      bookingDraft.address,
      bookingDraft.customerName,
      bookingDraft.email,
      bookingDraft.phone,
      mergedAppointments,
      showToast,
    ]
  );

  // ==================== LOYALTY AUTH & REFERRAL HANDLERS ====================
  const handleLoyaltySignUp = useCallback(
    async (params: {
      firstName: string;
      lastName: string;
      email: string;
      password: string;
      phone: string;
    }) => {
      authSignUpInProgressRef.current = true;
      try {
        const { member } = await signUpLoyaltyWithEmailPasswordCloud(params);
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
          `Welcome, ${member.firstName}! Your referral code is ${member.referralCode}${savedVehicleLabel}.`
        );
      } catch (err) {
        const formatted = formatEmailAuthError(err);
        showToast(formatted.message, formatted.tone, formatted.durationMs);
        throw new Error(formatted.message);
      } finally {
        authSignUpInProgressRef.current = false;
      }
    },
    [bookingDraft, selectedPackage, showToast]
  );

  const handleCompleteLoyaltyProfile = useCallback(
    async (params: {
      firstName: string;
      lastName: string;
      email: string;
      phone: string;
    }) => {
      if (!authUser?.uid) {
        throw new Error('Please sign in first.');
      }
      authSignUpInProgressRef.current = true;
      try {
        const member = await createLoyaltyProfileCloud(authUser.uid, params);
        setCloudLoyaltyMember(member);
        allowGoogleSignupProfileRef.current = false;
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
          `Account activated! Your referral code is ${member.referralCode}${savedVehicleLabel}.`
        );
      } finally {
        authSignUpInProgressRef.current = false;
      }
    },
    [authUser, bookingDraft, selectedPackage, showToast]
  );

  const handleLoyaltySignIn = useCallback(
    async (email: string, password: string) => {
      try {
        await signInWithEmailPasswordCloud(email, password);
        setSignedInViaExistingAccount(true);
        if (returnToBookingAfterAuth || savedBookingDraftExists) {
          setAccountSubTab('rewards');
          setShowRewardsTutorial(true);
        } else {
          setAccountSubTab('appointments');
        }
        showToast('Signed in to My Account!');
      } catch (err) {
        const formatted = formatEmailAuthError(err);
        showToast(formatted.message, formatted.tone, formatted.durationMs);
        throw new Error(formatted.message);
      }
    },
    [returnToBookingAfterAuth, savedBookingDraftExists, showToast]
  );

  const handleLoyaltyForgotPassword = useCallback(
    async (email: string) => {
      try {
        await sendPasswordResetCloud(email);
        showToast(`Password reset email sent to ${email}.`, 'info');
      } catch (err) {
        const formatted = formatEmailAuthError(err);
        showToast(formatted.message, formatted.tone, formatted.durationMs);
        throw new Error(formatted.message);
      }
    },
    [showToast]
  );

  const handleBookWithLoyaltyReward = useCallback(() => {
    setPendingApplyReward(true);
    setShowRewardsTutorial(false);
    handleSwitchTab('book-now');
    showToast('$35 Driveway Rewards Labor Credit pre-applied to your booking!');
  }, [handleSwitchTab, showToast]);

  const handleOpenLoyaltyAuth = useCallback(
    (mode: 'signin' | 'signup') => {
      setReturnToBookingAfterAuth(true);
      setLoyaltyAuthModeIntent(mode);
      setAccountSubTab('rewards');
      handleSwitchTab('account');
    },
    [handleSwitchTab]
  );

  const handleReturnToBookingFromRewards = useCallback(() => {
    setShowRewardsTutorial(false);
    setReturnToBookingAfterAuth(false);
    setScrollToBookingReferral(true);
    setActiveTab('book-now');
  }, []);

  const handleLookupReferralCode = useCallback(
    async (rawCode: string): Promise<ReferralCodeLookupResult> => {
      const normalized = normalizeReferralCodeInput(rawCode);
      const eligibility = validateReferralUsageEligibility({
        currentUid: authUser?.uid ?? null,
        currentMemberCode: activeLoyaltyMember?.referralCode ?? null,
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
          currentMemberCode: activeLoyaltyMember?.referralCode ?? null,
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
    [activeLoyaltyMember, authUser]
  );

  // ==================== CUSTOMER ACTIONS ====================
  const handleCreateAppointment = useCallback(
    async (
      draft: Omit<Appointment, 'id'>,
      options?: { saveVehicleToGarage?: boolean }
    ): Promise<Appointment> => {
      if (authUser?.uid) {
        const created = await createCloudAppointment(authUser.uid, draft);

        // Save new vehicle to My Garage if requested, or refresh mileage on an existing garage vehicle
        try {
          const existingMatch = isVehicleAlreadyInGarage(activeGarageVehicles, {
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
            await saveGarageVehicleCloud(authUser.uid, vehiclePayload);
          } else if (existingMatch && draft.mileage > 0) {
            const refreshedPayload = sanitizeGarageVehicleInput({
              ...existingMatch,
              lastMileage: draft.mileage,
              savedAddress: existingMatch.savedAddress || draft.address,
            });
            await saveGarageVehicleCloud(authUser.uid, refreshedPayload, existingMatch.id);
          }
        } catch (garageErr) {
          console.warn('Non-fatal garage sync after booking:', garageErr);
        }

        setGaragePrefillVehicle(null);
        return created;
      }

      // Guests cannot attach referral codes (account required to prevent self-referrals)
      const sanitized = sanitizeAppointmentInput({
        ...draft,
        referralCodeUsed: '',
        referrerUid: '',
      });
      const localAppt: Appointment = {
        ...sanitized,
        id: `local-${Date.now()}`,
        source: 'local',
      };
      setLocalAppointments((prev) => [localAppt, ...prev]);
      return localAppt;
    },
    [authUser, activeGarageVehicles, bookingDraft]
  );

  const handleConfirmQuote = useCallback(
    async (appt: Appointment, adjustments?: CustomerQuoteRemovalResult) => {
      const booked = getBookedSlotsForDate(
        appt.date,
        mergedAppointments,
        combinedBookedSlots,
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

      if (appt.source === 'cloud') {
        await confirmCloudAppointment(appt, adjustments);
      } else {
        setLocalAppointments((prev) =>
          prev.map((a) => {
            if (a.id !== appt.id) return a;
            if (adjustments?.hasChanges) {
              return {
                ...a,
                status: 'Confirmed',
                addons: adjustments.addons,
                airFilterSupply: adjustments.airFilterSupply || undefined,
                wiperSupply: adjustments.wiperSupply || undefined,
                quoteLineItems: adjustments.quoteLineItems,
                partsQuote: adjustments.partsQuote,
                totalQuote: adjustments.totalQuote,
                updatedAt: Date.now(),
              };
            }
            return { ...a, status: 'Confirmed', updatedAt: Date.now() };
          })
        );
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
    [mergedAppointments, combinedBookedSlots, liveBanner, showToast]
  );

  const handleDeclineQuote = useCallback(
    async (appt: Appointment, reason: string) => {
      if (appt.source === 'cloud') {
        await declineCloudAppointment(appt.id, reason);
      } else {
        setLocalAppointments((prev) =>
          prev.map((a) =>
            a.id === appt.id
              ? {
                  ...a,
                  status: 'Quote Declined',
                  customerDeclineNote: reason.trim(),
                  updatedAt: Date.now(),
                }
              : a
          )
        );
      }
      if (liveBanner?.appointmentId === appt.id) {
        setLiveBanner(null);
      }
      showToast(
        'Quote declined. Send us a note via our Contact Form anytime if you need an adjusted quote.',
        'info'
      );
    },
    [liveBanner, showToast]
  );

  const handleReschedule = useCallback(
    async (appt: Appointment, newDate: string, newTimeFrame: string) => {
      if (appt.source === 'cloud') {
        await rescheduleCloudAppointment(appt, newDate, newTimeFrame);
      } else {
        setLocalAppointments((prev) =>
          prev.map((a) =>
            a.id === appt.id
              ? { ...a, date: newDate, timeFrame: newTimeFrame, updatedAt: Date.now() }
              : a
          )
        );
      }
      showToast(`Appointment rescheduled to ${newDate} at ${newTimeFrame}!`);
    },
    [showToast]
  );

  const handleCancel = useCallback(
    async (appt: Appointment) => {
      if (appt.source === 'cloud') {
        await cancelCloudAppointment(appt);
      } else {
        setLocalAppointments((prev) =>
          prev.map((a) =>
            a.id === appt.id ? { ...a, status: 'Cancelled', updatedAt: Date.now() } : a
          )
        );
      }
      showToast('Appointment cancelled.', 'info');
    },
    [showToast]
  );

  // ==================== OWNER DISPATCH ACTIONS ====================
  const handleOwnerCreateBooking = useCallback(
    async (draft: Omit<Appointment, 'id'>) => {
      if (isVerifiedOwner && authUser?.uid) {
        await ownerCreateCloudAppointment(authUser.uid, draft);
        showToast(`Booking ${draft.code} saved to live Firestore!`);
        return;
      }

      const sanitized = sanitizeAppointmentInput(draft);
      const localAppt: Appointment = {
        ...sanitized,
        id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        source: 'local',
      };
      setLocalAppointments((prev) => [localAppt, ...prev]);
      showToast(`Booking ${localAppt.code} added!`);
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
      const { appointment, laborPrice, partsQuote, totalQuote, quoteLineItems, mechanicNote } =
        params;
      const sanitizedItems = sanitizeQuoteLineItems(quoteLineItems);
      const fallbackTravel = resolveAppointmentTravelFields(appointment);
      const travelZoneId =
        params.travelZoneId !== undefined ? params.travelZoneId : fallbackTravel.zoneId;
      const isCustomQuote = params.isCustomQuote ?? fallbackTravel.isCustomQuote;
      const calculatedTravelFee =
        params.calculatedTravelFee ?? fallbackTravel.calculatedTravelFee;
      const finalTravelFee = params.finalTravelFee ?? fallbackTravel.finalTravelFee;
      const travelFeeWaived = params.travelFeeWaived ?? fallbackTravel.travelFeeWaived;
      const isOutsideStandardRadius =
        params.isOutsideStandardRadius ?? fallbackTravel.isOutsideStandardRadius;

      if (appointment.source === 'cloud') {
        if (!isVerifiedOwner) {
          const msg = `Connect Owner Google Sign-In (${OWNER_EMAIL}) at the top of the Owner Portal to finalize and send live cloud quotes.`;
          throw new Error(msg);
        }
        await ownerSendQuoteCloud({
          appointmentId: appointment.id,
          laborPrice,
          partsQuote,
          totalQuote,
          quoteLineItems: sanitizedItems,
          mechanicNote,
          address: appointment.address,
          calculatedTravelFee,
          finalTravelFee,
          travelFeeWaived,
          isOutsideStandardRadius,
        });
        showToast(`Quote ($${formatCurrency(totalQuote)}) sent live to ${appointment.customerName}!`);
        return;
      }

      const now = Date.now();
      setLocalAppointments((prev) =>
        prev.map((a) =>
          a.id === appointment.id
            ? {
                ...a,
                laborPrice,
                partsQuote,
                totalQuote,
                quoteLineItems: sanitizedItems,
                mechanicNote: mechanicNote.trim(),
                travelZoneId,
                distanceFromBaseMiles: null,
                distanceMiles: null,
                freeRadiusMiles: 0,
                travelRatePerMile: 0,
                billableTravelMiles: 0,
                calculatedTravelFee,
                finalTravelFee,
                travelFeeWaived,
                isOutsideStandardRadius,
                status: 'Quoted',
                quoteUpdatedAt: now,
                updatedAt: now,
              }
            : a
        )
      );

      // Push live customer notification banner immediately for same-browser local testing
      const vehicleTitle =
        `${appointment.year} ${appointment.make} ${appointment.model}`.trim() || 'Your Vehicle';
      const travelSummary = formatCustomerTravelLine({
        finalTravelFee,
        travelFeeWaived,
        zoneId: travelZoneId,
        isCustomQuote,
      });
      const notif: CustomerNotification = {
        id: `notif-${now}-${Math.random().toString(36).slice(2, 6)}`,
        appointmentId: appointment.id,
        code: appointment.code,
        title: `Quote Ready for ${vehicleTitle} ($${formatCurrency(totalQuote)})`,
        message: `${appointment.code}: ${travelSummary}. Review your itemized quote and Confirm or Decline your ${appointment.timeFrame} appointment.`,
        type: 'quote',
        timestamp: now,
        unread: true,
      };
      setNotifications((old) => [notif, ...old]);
      setLiveBanner({
        appointmentId: appointment.id,
        title: notif.title,
        sub: notif.message,
      });

      showToast(`Quote ($${formatCurrency(totalQuote)}) sent to ${appointment.customerName}!`);
    },
    [isVerifiedOwner, showToast]
  );

  const handleOwnerRedeemAppointmentReward = useCallback(
    async (appointment: Appointment, member: LoyaltyMember) => {
      if (appointment.loyaltyRewardRedeemed) return;
      if (isVerifiedOwner && appointment.source === 'cloud' && member.source === 'cloud') {
        const res = await ownerRedeemAppointmentRewardCloud(appointment, member);
        if (res.redeemed) {
          showToast(
            `Redeemed 1× $35 Loyalty Reward for ${member.name} (${res.nextMember.availableRewards} remaining).`
          );
        } else {
          showToast(`${member.name} has no available $35 rewards to redeem.`, 'error');
        }
        return;
      }

      const res = redeemLoyaltyReward(member, {
        note: `Redeemed $35 Labor Credit on ${appointment.code}`,
        appointmentCode: appointment.code,
      });
      if (!res.redeemed) {
        showToast(`${member.name} has no available $35 rewards to redeem.`, 'error');
        return;
      }
      setLocalLoyaltyMembers((prev) =>
        prev.map((m) => (m.uid === member.uid ? res.nextMember : m))
      );
      setLocalAppointments((prev) =>
        prev.map((a) =>
          a.id === appointment.id
            ? { ...a, loyaltyRewardRedeemed: true, updatedAt: Date.now() }
            : a
        )
      );
      showToast(
        `Redeemed 1× $35 Loyalty Reward for ${member.name} (${res.nextMember.availableRewards} remaining).`
      );
    },
    [isVerifiedOwner, showToast]
  );

  const handleOwnerAwardLoyaltyStamp = useCallback(
    async (appointment: Appointment, member: LoyaltyMember) => {
      if (appointment.loyaltyStampAwarded) return;
      if (isVerifiedOwner && appointment.source === 'cloud' && member.source === 'cloud') {
        const { nextMember, unlockedRewardsCount } = await ownerAwardLoyaltyStampCloud(
          appointment,
          member
        );
        showToast(
          unlockedRewardsCount > 0
            ? `+1 Stamp awarded to ${member.name}! 4 stamps reached — $35 Labor Credit unlocked!`
            : `+1 Stamp awarded to ${member.name} (${nextMember.stamps}/4 stamps).`
        );
        return;
      }

      const vehicleLabel =
        `${appointment.year} ${appointment.make} ${appointment.model}`.trim() || 'Oil Change';
      const { nextMember, unlockedRewardsCount } = applyStampDelta(member, 1, {
        note: `Completed oil change (${vehicleLabel})`,
        type: 'stamp',
        appointmentCode: appointment.code,
        incrementLifetimeServices: true,
      });
      setLocalLoyaltyMembers((prev) =>
        prev.map((m) => (m.uid === member.uid ? nextMember : m))
      );
      setLocalAppointments((prev) =>
        prev.map((a) =>
          a.id === appointment.id
            ? { ...a, loyaltyStampAwarded: true, updatedAt: Date.now() }
            : a
        )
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
      if (appointment.referrerStampAwarded) return;
      if (isVerifiedOwner && appointment.source === 'cloud' && referrer.source === 'cloud') {
        const { nextMember, unlockedRewardsCount } = await ownerAwardReferrerStampCloud(
          appointment,
          referrer
        );
        showToast(
          unlockedRewardsCount > 0
            ? `+1 Referral Bonus Stamp awarded to ${referrer.name} — $35 Labor Credit unlocked!`
            : `+1 Referral Bonus Stamp awarded to ${referrer.name} (${nextMember.stamps}/4 stamps).`
        );
        return;
      }

      const { nextMember, unlockedRewardsCount } = applyStampDelta(referrer, 1, {
        note: `Referral bonus: ${appointment.customerName} completed first service (${appointment.code})`,
        type: 'referral-bonus',
        appointmentCode: appointment.code,
        incrementLifetimeServices: false,
      });
      setLocalLoyaltyMembers((prev) =>
        prev.map((m) => (m.uid === referrer.uid ? nextMember : m))
      );
      setLocalAppointments((prev) =>
        prev.map((a) =>
          a.id === appointment.id
            ? { ...a, referrerStampAwarded: true, updatedAt: Date.now() }
            : a
        )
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
      const { nextMember, unlockedRewardsCount } = applyStampDelta(member, delta, {
        note: delta > 0 ? 'Owner manual +1 stamp adjustment' : 'Owner manual -1 stamp adjustment',
        type: 'manual-adjustment',
        incrementLifetimeServices: false,
      });
      if (isVerifiedOwner && member.source === 'cloud') {
        await ownerUpdateLoyaltyMemberCloud(nextMember);
      } else {
        setLocalLoyaltyMembers((prev) =>
          prev.map((m) => (m.uid === member.uid ? nextMember : m))
        );
      }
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
      const res = redeemLoyaltyReward(member, {
        note: 'Owner manual $35 Labor Credit redemption',
      });
      if (!res.redeemed) {
        showToast(`${member.name} has no available rewards to redeem.`, 'error');
        return;
      }
      if (isVerifiedOwner && member.source === 'cloud') {
        await ownerUpdateLoyaltyMemberCloud(res.nextMember);
      } else {
        setLocalLoyaltyMembers((prev) =>
          prev.map((m) => (m.uid === member.uid ? res.nextMember : m))
        );
      }
      showToast(
        `Redeemed 1× $35 reward for ${member.name} (${res.nextMember.availableRewards} remaining).`
      );
    },
    [isVerifiedOwner, showToast]
  );

  const handleOwnerEditLoyaltyMember = useCallback(
    async (updatedMember: LoyaltyMember) => {
      if (updatedMember.source === 'cloud') {
        if (!isVerifiedOwner) {
          const msg = `Connect Owner Google Sign-In (${OWNER_EMAIL}) above to save changes to live cloud loyalty accounts.`;
          showToast(msg, 'error', 6500);
          throw new Error(msg);
        }
        await ownerUpdateLoyaltyMemberCloud(updatedMember);
      } else {
        setLocalLoyaltyMembers((prev) =>
          prev.map((m) => (m.uid === updatedMember.uid ? updatedMember : m))
        );
      }
      showToast(`Saved changes for ${updatedMember.name}.`);
    },
    [isVerifiedOwner, showToast]
  );

  const handleOwnerDeleteLoyaltyMember = useCallback(
    async (member: LoyaltyMember) => {
      if (member.source === 'cloud') {
        if (!isVerifiedOwner) {
          const msg = `Connect Owner Google Sign-In (${OWNER_EMAIL}) above to permanently delete and deactivate cloud loyalty accounts.`;
          showToast(msg, 'error', 7000);
          throw new Error(msg);
        }
        await ownerDeleteLoyaltyMemberCloud(member);
      }
      setLocalLoyaltyMembers((prev) => prev.filter((m) => m.uid !== member.uid));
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
      if (newStatus === 'Confirmed') {
        const booked = getBookedSlotsForDate(
          appointment.date,
          ownerAppointments,
          combinedBookedSlots,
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

      if (appointment.source === 'cloud') {
        if (!isVerifiedOwner) {
          const msg = `Connect Owner Google Sign-In (${OWNER_EMAIL}) at the top of the Owner Portal to update live cloud bookings.`;
          throw new Error(msg);
        }
        await ownerUpdateStatusCloud(appointment, newStatus);
        showToast(`${appointment.code} marked as ${newStatus}.`);
      } else {
        setLocalAppointments((prev) =>
          prev.map((a) =>
            a.id === appointment.id ? { ...a, status: newStatus, updatedAt: Date.now() } : a
          )
        );
        showToast(`${appointment.code} marked as ${newStatus}.`);
      }

      // Immediately & automatically fulfill Driveway Rewards on Completed:
      // 1. Auto-redeem $35 reward if applied
      // 2. Auto-award customer +1 loyalty stamp on completed paid oil change
      // 3. Auto-award referrer +1 bonus stamp immediately when their referral completes
      if (newStatus === 'Completed') {
        const plan = planCompletionLoyaltyFulfillment(appointment, ownerLoyaltyMembers);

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
      ownerAppointments,
      combinedBookedSlots,
      ownerLoyaltyMembers,
      handleOwnerRedeemAppointmentReward,
      handleOwnerAwardLoyaltyStamp,
      handleOwnerAwardReferrerStamp,
      showToast,
    ]
  );

  const handleOwnerDeleteBooking = useCallback(
    async (appointment: Appointment) => {
      if (appointment.source === 'cloud') {
        if (!isVerifiedOwner) {
          const msg = `Connect Owner Google Sign-In (${OWNER_EMAIL}) above to permanently delete live cloud bookings.`;
          showToast(msg, 'error', 6500);
          throw new Error(msg);
        }
        await ownerDeleteCloudAppointment(appointment);
      } else {
        setLocalAppointments((prev) => prev.filter((a) => a.id !== appointment.id));
      }
      showToast(`Deleted booking ${appointment.code}.`, 'info');
    },
    [isVerifiedOwner, showToast]
  );

  const handleOwnerBlockSlot = useCallback(
    async (date: string, timeFrame: string) => {
      if (isVerifiedOwner) {
        await ownerBlockSlotCloud(date, timeFrame);
      } else {
        const id = buildSlotId(date, timeFrame);
        setLocalBlockedSlots((prev) => {
          if (prev.some((s) => s.id === id)) return prev;
          return [
            ...prev,
            {
              id,
              date,
              timeFrame,
              appointmentId: OWNER_BLOCK_APPOINTMENT_ID,
              status: 'Blocked',
              updatedAt: Date.now(),
            },
          ];
        });
      }
      showToast(`Blocked ${timeFrame} on ${date}.`, 'info');
    },
    [isVerifiedOwner, showToast]
  );

  const handleOwnerUnblockSlot = useCallback(
    async (date: string, timeFrame: string) => {
      const id = buildSlotId(date, timeFrame);
      if (isVerifiedOwner) {
        await ownerUnblockSlotCloud(date, timeFrame);
      }
      setLocalBlockedSlots((prev) => prev.filter((s) => s.id !== id));
      showToast(`Unblocked ${timeFrame} on ${date}.`);
    },
    [isVerifiedOwner, showToast]
  );

  const handleOwnerBulkBlockOpen = useCallback(
    async (date: string, timeFrames: string[]) => {
      if (isVerifiedOwner) {
        await Promise.all(timeFrames.map((tf) => ownerBlockSlotCloud(date, tf)));
      } else {
        setLocalBlockedSlots((prev) => {
          const existingIds = new Set(prev.map((s) => s.id));
          const additions: BookedSlot[] = [];
          for (const tf of timeFrames) {
            const id = buildSlotId(date, tf);
            if (!existingIds.has(id)) {
              additions.push({
                id,
                date,
                timeFrame: tf,
                appointmentId: OWNER_BLOCK_APPOINTMENT_ID,
                status: 'Blocked',
                updatedAt: Date.now(),
              });
            }
          }
          return [...prev, ...additions];
        });
      }
      showToast(`Blocked ${timeFrames.length} open hour(s) on ${date}.`, 'info');
    },
    [isVerifiedOwner, showToast]
  );

  const handleOwnerBulkUnblockManual = useCallback(
    async (date: string, timeFrames: string[]) => {
      const idsToRemove = new Set(timeFrames.map((tf) => buildSlotId(date, tf)));
      if (isVerifiedOwner) {
        await Promise.all(timeFrames.map((tf) => ownerUnblockSlotCloud(date, tf)));
      }
      setLocalBlockedSlots((prev) => prev.filter((s) => !idsToRemove.has(s.id)));
      showToast(`Unblocked ${timeFrames.length} manual block(s) on ${date}.`);
    },
    [isVerifiedOwner, showToast]
  );

  const handleOwnerPublishBranding = useCallback(
    async (branding: SiteBranding) => {
      const clean = sanitizeBrandingInput({ ...branding, updatedAt: Date.now() });
      setLocalBranding(clean);
      if (isVerifiedOwner) {
        await saveSiteBrandingCloud(clean);
        showToast('Site photos, branding & mechanic bio published live to Firestore!');
      } else {
        showToast('Site photos & mechanic bio updated live on the Customer Site!');
      }
    },
    [isVerifiedOwner, showToast]
  );

  const handleOwnerResetDatabase = useCallback(
    async (options?: { includeLoyalty?: boolean; includeReviews?: boolean }) => {
      if (isVerifiedOwner) {
        await ownerWipeDatabaseCloud(options);
      }
      setLocalAppointments([]);
      setLocalBlockedSlots([]);
      setNotifications([]);
      setLiveBanner(null);
      if (options?.includeLoyalty) {
        setLocalLoyaltyMembers([]);
        setLocalGarageVehicles([]);
      }
      if (options?.includeReviews) {
        setLocalWebsiteReviews([]);
      }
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

  const handleOwnerGoogleConnect = useCallback(async () => {
    if (authUser && !isVerifiedOwner) {
      try {
        await signOutUser();
      } catch {
        // Proceed to Google sign-in
      }
    }
    await handleSignInWithGoogle();
  }, [authUser, isVerifiedOwner, handleSignInWithGoogle]);

  if (viewMode === 'owner') {
    return (
      <OwnerPortal
        user={authUser}
        isVerifiedOwner={isVerifiedOwner}
        appointments={ownerAppointments}
        bookedSlots={combinedBookedSlots}
        loyaltyMembers={ownerLoyaltyMembers}
        siteBranding={effectiveSiteBranding}
        toasts={toasts}
        onSignInWithGoogle={() => void handleOwnerGoogleConnect()}
        onSignOut={() => void handleSignOut()}
        onBackToCustomer={handleBackToCustomer}
        onCreateOwnerBooking={handleOwnerCreateBooking}
        onSendQuote={handleOwnerSendQuote}
        onUpdateStatus={handleOwnerUpdateStatus}
        onAwardLoyaltyStamp={handleOwnerAwardLoyaltyStamp}
        onAwardReferrerStamp={handleOwnerAwardReferrerStamp}
        onRedeemAppointmentReward={handleOwnerRedeemAppointmentReward}
        onManualAdjustStamps={handleOwnerManualAdjustStamps}
        onManualRedeemReward={handleOwnerManualRedeemReward}
        onEditLoyaltyMember={handleOwnerEditLoyaltyMember}
        onDeleteLoyaltyMember={handleOwnerDeleteLoyaltyMember}
        onDeleteBooking={handleOwnerDeleteBooking}
        onBlockSlot={handleOwnerBlockSlot}
        onUnblockSlot={handleOwnerUnblockSlot}
        onBulkBlockOpen={handleOwnerBulkBlockOpen}
        onBulkUnblockManual={handleOwnerBulkUnblockManual}
        onPublishBranding={handleOwnerPublishBranding}
        onResetDatabase={handleOwnerResetDatabase}
        onShowToast={showToast}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-offwhite text-slate-800">
      <IntroVideoOverlay isOwnerRoute={false} />
      <Header
        activeTab={activeTab}
        siteBranding={effectiveSiteBranding}
        loyaltyMember={activeLoyaltyMember}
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
            reviews={mergedWebsiteReviews}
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
            member={activeLoyaltyMember}
            appointments={mergedAppointments}
            garageVehicles={activeGarageVehicles}
            defaultAddress={defaultGarageAddress}
            initialAuthMode={loyaltyAuthModeIntent}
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
            onSignUp={handleLoyaltySignUp}
            onCompleteProfile={handleCompleteLoyaltyProfile}
            onSignIn={handleLoyaltySignIn}
            onSignInWithGoogle={() => void handleSignInWithGoogle()}
            onForgotPassword={handleLoyaltyForgotPassword}
            onSignOut={handleSignOut}
            onBookWithReward={handleBookWithLoyaltyReward}
            onSaveGarageVehicle={handleSaveGarageVehicle}
            onDeleteGarageVehicle={handleDeleteGarageVehicle}
            onBookFromGarage={handleBookFromGarage}
            browserNotifPermission={browserNotifPermission}
            onRequestBrowserAlerts={() => void handleRequestBrowserAlerts()}
            onConfirmQuote={handleConfirmQuote}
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
            appointments={mergedAppointments}
            publicBookedSlots={combinedBookedSlots}
            isSignedIn={Boolean(authUser?.uid)}
            isReturning={returningCustomer}
            loyaltyMember={activeLoyaltyMember}
            garageVehicles={activeGarageVehicles}
            garagePrefillVehicle={garagePrefillVehicle}
            onClearGaragePrefill={() => setGaragePrefillVehicle(null)}
            onSelectGarageVehicle={handleBookFromGarage}
            pendingApplyReward={pendingApplyReward}
            onClearPendingReward={() => setPendingApplyReward(false)}
            onLookupReferralCode={handleLookupReferralCode}
            onOpenLoyaltyAuth={handleOpenLoyaltyAuth}
            onSignInWithGoogle={() => void handleSignInWithGoogle()}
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
                address: split.streetAddress || '',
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
            reviews={mergedWebsiteReviews}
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
        appointments={mergedAppointments}
        publicBookedSlots={combinedBookedSlots}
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
