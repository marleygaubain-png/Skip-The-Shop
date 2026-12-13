import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  cancelCloudAppointment,
  confirmCloudAppointment,
  createCloudAppointment,
  declineCloudAppointment,
  ownerBlockSlotCloud,
  ownerCreateCloudAppointment,
  ownerDeleteCloudAppointment,
  ownerSendQuoteCloud,
  ownerUnblockSlotCloud,
  ownerUpdateStatusCloud,
  ownerWipeDatabaseCloud,
  rescheduleCloudAppointment,
  saveSiteBrandingCloud,
  signInWithGoogle,
  signOutUser,
  subscribeCustomerAppointments,
  subscribeOwnerAppointments,
  subscribePublicBookedSlots,
  subscribeSiteBranding,
  subscribeToAuth,
} from './firebase';
import type {
  Appointment,
  AppointmentStatus,
  BookedSlot,
  CustomerNotification,
  PackageName,
  ServiceRadiusResult,
  SiteBranding,
  TabKey,
  ToastMessage,
} from './types/booking';
import {
  buildSlotId,
  formatCurrency,
  getBookedSlotsForDate,
  normalizeStatus,
  sanitizeAppointmentInput,
} from './utils/bookingLogic';
import { OWNER_BLOCK_APPOINTMENT_ID, OWNER_EMAIL } from './utils/constants';
import { sanitizeBrandingInput } from './utils/ownerLogic';
import { Header } from './components/Header';
import { Footer } from './components/Footer';
import { HowItWorksTab } from './components/HowItWorksTab';
import { BookNowTab } from './components/BookNowTab';
import { PackagesTab } from './components/PackagesTab';
import { ServiceAreaTab } from './components/ServiceAreaTab';
import { AppointmentsTab } from './components/AppointmentsTab';
import { FaqTab } from './components/FaqTab';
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

const EMPTY_BRANDING: SiteBranding = {
  logoDataUrl: '',
  bannerDataUrl: '',
  heroHeadline: '',
  heroSubheadline: '',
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

export default function App() {
  const [viewMode, setViewMode] = useState<'customer' | 'owner'>(() =>
    window.location.pathname.startsWith('/owner') || window.location.hash === '#owner'
      ? 'owner'
      : 'customer'
  );

  const [activeTab, setActiveTab] = useState<TabKey>('how-it-works');
  const [selectedPackage, setSelectedPackage] = useState<PackageName>('Full Service Package');
  const [prefillAddress, setPrefillAddress] = useState('');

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

  // Notifications & Alerts
  const [notifications, setNotifications] = useState<CustomerNotification[]>([]);
  const [liveBanner, setLiveBanner] = useState<{
    appointmentId: string;
    title: string;
    sub: string;
  } | null>(null);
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

  const isVerifiedOwner = Boolean(
    authUser?.emailVerified &&
      authUser.email?.toLowerCase() === OWNER_EMAIL.toLowerCase()
  );

  const showToast = useCallback(
    (message: string, tone: 'success' | 'error' | 'info' = 'success') => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev, { id, message, tone }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
    },
    []
  );

  // Persist local session state
  useEffect(() => {
    saveLocalAppointments(localAppointments);
  }, [localAppointments]);

  useEffect(() => {
    saveLocalBlocks(localBlockedSlots);
  }, [localBlockedSlots]);

  useEffect(() => {
    saveLocalBranding(localBranding);
  }, [localBranding]);

  // Sync browser back/forward navigation between / and /owner
  useEffect(() => {
    const onPopState = () => {
      setViewMode(
        window.location.pathname.startsWith('/owner') || window.location.hash === '#owner'
          ? 'owner'
          : 'customer'
      );
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Firebase Auth listener
  useEffect(() => {
    const unsub = subscribeToAuth((user) => {
      setAuthUser(user);
      setAuthReady(true);
    });
    return unsub;
  }, []);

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

  // Owner cloud appointments live listener (only when verified owner)
  useEffect(() => {
    if (!authReady || !isVerifiedOwner) {
      setOwnerCloudAppointments([]);
      return;
    }
    const unsub = subscribeOwnerAppointments(
      (items) => {
        setOwnerCloudAppointments(items);
      },
      (err) => {
        console.warn('Owner appointments listener warning:', err.message);
      }
    );
    return unsub;
  }, [authReady, isVerifiedOwner]);

  // Push local guest bookings up to Firestore automatically once customer signs in with Google
  useEffect(() => {
    if (!authReady || !authUser?.uid || !authUser.emailVerified || isVerifiedOwner) return;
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

  // Customer cloud appointments live listener + quote change notifications
  useEffect(() => {
    if (!authReady || !authUser?.uid || !authUser.emailVerified) {
      setCloudAppointments([]);
      initialCloudLoadRef.current = false;
      return;
    }

    const unsub = subscribeCustomerAppointments(authUser.uid, (incoming) => {
      incoming.forEach((a) => {
        const normStatus = normalizeStatus(a.status);
        const quoteStamp = Number(a.quoteUpdatedAt || 0);
        const totalStr =
          a.totalQuote !== null && a.totalQuote !== undefined ? String(a.totalQuote) : '';
        const prev = snapshotTrackerRef.current.get(a.id);
        const vehicleTitle = `${a.year} ${a.make} ${a.model}`.trim() || 'Your Vehicle';

        if (initialCloudLoadRef.current && prev) {
          const quoteNewlyReady =
            (normStatus === 'Quoted' && prev.status !== 'Quoted') ||
            (normStatus === 'Quoted' &&
              (quoteStamp > prev.quoteUpdatedAt ||
                (totalStr !== '' && totalStr !== prev.totalQuote)));

          if (quoteNewlyReady) {
            const formattedTotal =
              a.totalQuote !== null && a.totalQuote !== undefined
                ? `$${formatCurrency(a.totalQuote)}`
                : 'Ready';
            const notif: CustomerNotification = {
              id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              appointmentId: a.id,
              code: a.code,
              title: `Quote Ready for ${vehicleTitle} (${formattedTotal})`,
              message: `${a.code}: Review your itemized Labor + Oil/Parts quote and Confirm or Decline your ${a.timeFrame} appointment.`,
              type: 'quote',
              timestamp: Date.now(),
              unread: true,
            };
            setNotifications((old) => [notif, ...old]);
            setLiveBanner({
              appointmentId: a.id,
              title: notif.title,
              sub: notif.message,
            });
            if ('Notification' in window && Notification.permission === 'granted') {
              try {
                new Notification(notif.title, { body: notif.message });
              } catch {
                // Ignore sandboxed notification limits
              }
            }
          } else if (normStatus !== prev.status) {
            if (normStatus === 'En Route' || normStatus === 'Completed') {
              const title =
                normStatus === 'En Route'
                  ? `Mechanic En Route (${a.code})`
                  : `Service Completed (${a.code})`;
              const message =
                normStatus === 'En Route'
                  ? `Skip The Shop L.L.C. is on the way to ${a.address} for your ${vehicleTitle}!`
                  : `Your mobile oil change for ${vehicleTitle} is complete. Thank you!`;
              setNotifications((old) => [
                {
                  id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                  appointmentId: a.id,
                  code: a.code,
                  title,
                  message,
                  type: 'status',
                  timestamp: Date.now(),
                  unread: true,
                },
                ...old,
              ]);
              showToast(`${title}: ${message}`, 'info');
            }
          }
        }

        snapshotTrackerRef.current.set(a.id, {
          status: normStatus,
          quoteUpdatedAt: quoteStamp,
          totalQuote: totalStr,
        });
      });

      initialCloudLoadRef.current = true;
      setCloudAppointments(incoming);
    });

    return unsub;
  }, [authReady, authUser, showToast]);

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
    const cloudSource = isVerifiedOwner ? ownerCloudAppointments : cloudAppointments;
    const cloudCodes = new Set(cloudSource.map((a) => a.code));
    const localOnly = localAppointments.filter((a) => !cloudCodes.has(a.code));
    return [...cloudSource, ...localOnly].sort((a, b) => b.createdAt - a.createdAt);
  }, [isVerifiedOwner, ownerCloudAppointments, cloudAppointments, localAppointments]);

  const hasPendingQuote = useMemo(
    () => mergedAppointments.some((a) => normalizeStatus(a.status) === 'Quoted'),
    [mergedAppointments]
  );

  const handleSwitchTab = useCallback((tab: TabKey) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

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
      await signInWithGoogle();
      showToast('Signed in with Google! Live cloud sync is now active.');
    } catch {
      showToast('Sign-in was cancelled or blocked by your browser.', 'info');
    }
  }, [showToast]);

  const handleSignOut = useCallback(async () => {
    await signOutUser();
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

  // ==================== CUSTOMER ACTIONS ====================
  const handleCreateAppointment = useCallback(
    async (draft: Omit<Appointment, 'id'>): Promise<Appointment> => {
      if (authUser?.uid && authUser.emailVerified) {
        const created = await createCloudAppointment(authUser.uid, draft);
        return created;
      }

      const sanitized = sanitizeAppointmentInput(draft);
      const localAppt: Appointment = {
        ...sanitized,
        id: `local-${Date.now()}`,
        source: 'local',
      };
      setLocalAppointments((prev) => [localAppt, ...prev]);
      return localAppt;
    },
    [authUser]
  );

  const handleConfirmQuote = useCallback(
    async (appt: Appointment) => {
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
        await confirmCloudAppointment(appt);
      } else {
        setLocalAppointments((prev) =>
          prev.map((a) =>
            a.id === appt.id ? { ...a, status: 'Confirmed', updatedAt: Date.now() } : a
          )
        );
      }
      if (liveBanner?.appointmentId === appt.id) {
        setLiveBanner(null);
      }
      showToast('Appointment Confirmed! Skip The Shop L.L.C. has been notified.');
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
        'Quote declined. Call or text (385) 333-8263 anytime if you need an adjusted quote.',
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
      mechanicNote: string;
    }) => {
      const { appointment, laborPrice, partsQuote, totalQuote, mechanicNote } = params;
      if (isVerifiedOwner && appointment.source === 'cloud') {
        await ownerSendQuoteCloud({
          appointmentId: appointment.id,
          laborPrice,
          partsQuote,
          totalQuote,
          mechanicNote,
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
                mechanicNote: mechanicNote.trim(),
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
      const notif: CustomerNotification = {
        id: `notif-${now}-${Math.random().toString(36).slice(2, 6)}`,
        appointmentId: appointment.id,
        code: appointment.code,
        title: `Quote Ready for ${vehicleTitle} ($${formatCurrency(totalQuote)})`,
        message: `${appointment.code}: Review your itemized Labor + Oil/Parts quote and Confirm or Decline your ${appointment.timeFrame} appointment.`,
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

      if (isVerifiedOwner && appointment.source === 'cloud') {
        await ownerUpdateStatusCloud(appointment, newStatus);
        showToast(`${appointment.code} marked as ${newStatus}.`);
        return;
      }

      setLocalAppointments((prev) =>
        prev.map((a) =>
          a.id === appointment.id ? { ...a, status: newStatus, updatedAt: Date.now() } : a
        )
      );
      showToast(`${appointment.code} marked as ${newStatus}.`);
    },
    [isVerifiedOwner, ownerAppointments, combinedBookedSlots, showToast]
  );

  const handleOwnerDeleteBooking = useCallback(
    async (appointment: Appointment) => {
      if (isVerifiedOwner && appointment.source === 'cloud') {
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
        showToast('Site banner, logo & hero copy published live to Firestore!');
      } else {
        showToast('Branding updated live on the Customer Site!');
      }
    },
    [isVerifiedOwner, showToast]
  );

  const handleOwnerResetDatabase = useCallback(async () => {
    if (isVerifiedOwner) {
      await ownerWipeDatabaseCloud();
    }
    setLocalAppointments([]);
    setLocalBlockedSlots([]);
    setNotifications([]);
    setLiveBanner(null);
    showToast('All bookings and manual hourly blocks have been cleared.', 'info');
  }, [isVerifiedOwner, showToast]);

  const jumpToAppointment = useCallback((appointmentId: string) => {
    setHighlightAppointmentId(appointmentId);
    setLiveBanner(null);
    setActiveTab('appointments');
    setTimeout(() => {
      const el = document.getElementById(`appt-card-${appointmentId}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 80);
  }, []);

  if (viewMode === 'owner') {
    return (
      <OwnerPortal
        user={authUser}
        isVerifiedOwner={isVerifiedOwner}
        appointments={ownerAppointments}
        bookedSlots={combinedBookedSlots}
        siteBranding={effectiveSiteBranding}
        toasts={toasts}
        onSignInWithGoogle={() => void handleSignInWithGoogle()}
        onSignOut={() => void handleSignOut()}
        onBackToCustomer={handleBackToCustomer}
        onCreateOwnerBooking={handleOwnerCreateBooking}
        onSendQuote={handleOwnerSendQuote}
        onUpdateStatus={handleOwnerUpdateStatus}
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
      <Header
        activeTab={activeTab}
        siteBranding={effectiveSiteBranding}
        onSwitchTab={handleSwitchTab}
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
        onDismissBanner={() => setLiveBanner(null)}
      />

      <main className="flex-1">
        {activeTab === 'how-it-works' && (
          <HowItWorksTab
            siteBranding={effectiveSiteBranding}
            onSwitchTab={handleSwitchTab}
          />
        )}

        {activeTab === 'book-now' && (
          <BookNowTab
            selectedPackage={selectedPackage}
            onChangePackage={setSelectedPackage}
            prefillAddress={prefillAddress}
            appointments={mergedAppointments}
            publicBookedSlots={combinedBookedSlots}
            isSignedIn={Boolean(authUser?.emailVerified)}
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
              setPrefillAddress(addr);
              handleSwitchTab('book-now');
            }}
          />
        )}

        {activeTab === 'appointments' && (
          <AppointmentsTab
            appointments={mergedAppointments}
            userEmail={authUser?.email ?? null}
            isSignedIn={Boolean(authUser?.emailVerified)}
            onSignInWithGoogle={() => void handleSignInWithGoogle()}
            onSignOut={() => void handleSignOut()}
            browserNotifPermission={browserNotifPermission}
            onRequestBrowserAlerts={() => void handleRequestBrowserAlerts()}
            onConfirmQuote={handleConfirmQuote}
            onOpenDecline={(appt) => setDeclineModalAppt(appt)}
            onOpenReschedule={(appt) => setRescheduleModalAppt(appt)}
            onOpenCancel={(appt) => setCancelModalAppt(appt)}
            onSwitchTab={handleSwitchTab}
            highlightAppointmentId={highlightAppointmentId}
          />
        )}

        {activeTab === 'faq' && <FaqTab onSwitchTab={handleSwitchTab} />}
      </main>

      <Footer
        siteBranding={effectiveSiteBranding}
        onSwitchTab={handleSwitchTab}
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
