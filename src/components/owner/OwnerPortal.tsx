import { useCallback, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Award,
  CalendarClock,
  ClipboardList,
  ExternalLink,
  Image as ImageIcon,
  Lock,
  LogIn,
  LogOut,
  Plus,
  Receipt,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import type {
  Appointment,
  AppointmentStatus,
  BookedSlot,
  LoyaltyMember,
  OwnerTabKey,
  QuoteLineItems,
  SiteBranding,
  ToastMessage,
} from '../../types/booking';
import { OWNER_EMAIL } from '../../utils/constants';
import { computeOwnerKpis } from '../../utils/ownerLogic';
import { BrandLogo } from '../BrandLogo';
import { OwnerDispatchTab } from './OwnerDispatchTab';
import { OwnerScheduleTab } from './OwnerScheduleTab';
import { OwnerAccountingTab } from './OwnerAccountingTab';
import { OwnerLoyaltyTab } from './OwnerLoyaltyTab';
import { OwnerBrandingTab } from './OwnerBrandingTab';
import { OwnerLoginGate, type OwnerAuthSession } from './OwnerLoginGate';
import {
  DeleteBookingModal,
  DeleteLoyaltyMemberModal,
  EditLoyaltyMemberModal,
  NewBookingModal,
  ResetDbModal,
} from './OwnerModals';

interface OwnerPortalProps {
  user: User | null;
  isVerifiedOwner: boolean;
  appointments: Appointment[];
  bookedSlots: BookedSlot[];
  loyaltyMembers: LoyaltyMember[];
  siteBranding: SiteBranding;
  toasts: ToastMessage[];
  onSignInWithGoogle: () => void;
  onSignOut: () => void;
  onBackToCustomer: () => void;
  onCreateOwnerBooking: (draft: Omit<Appointment, 'id'>) => Promise<void>;
  onSendQuote: (params: {
    appointment: Appointment;
    laborPrice: number;
    partsQuote: number;
    totalQuote: number;
    quoteLineItems: QuoteLineItems | null;
    mechanicNote: string;
    distanceMiles?: number | null;
    freeRadiusMiles?: number;
    travelRatePerMile?: number;
    billableTravelMiles?: number;
    calculatedTravelFee?: number;
    finalTravelFee?: number;
    travelFeeWaived?: boolean;
    isOutsideStandardRadius?: boolean;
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
  onBlockSlot: (date: string, timeFrame: string) => Promise<void>;
  onUnblockSlot: (date: string, timeFrame: string) => Promise<void>;
  onBulkBlockOpen: (date: string, timeFrames: string[]) => Promise<void>;
  onBulkUnblockManual: (date: string, timeFrames: string[]) => Promise<void>;
  onPublishBranding: (branding: SiteBranding) => Promise<void>;
  onResetDatabase: (options?: {
    includeLoyalty?: boolean;
    includeReviews?: boolean;
  }) => Promise<void>;
  onShowToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export function OwnerPortal({
  user,
  isVerifiedOwner,
  appointments,
  bookedSlots,
  loyaltyMembers,
  siteBranding,
  toasts,
  onSignInWithGoogle,
  onSignOut,
  onBackToCustomer,
  onCreateOwnerBooking,
  onSendQuote,
  onUpdateStatus,
  onAwardLoyaltyStamp,
  onAwardReferrerStamp,
  onRedeemAppointmentReward,
  onManualAdjustStamps,
  onManualRedeemReward,
  onEditLoyaltyMember,
  onDeleteLoyaltyMember,
  onDeleteBooking,
  onBlockSlot,
  onUnblockSlot,
  onBulkBlockOpen,
  onBulkUnblockManual,
  onPublishBranding,
  onResetDatabase,
  onShowToast,
}: OwnerPortalProps) {
  // Server-verified Owner Portal session held strictly in memory (never localStorage/sessionStorage)
  const [ownerSession, setOwnerSession] = useState<OwnerAuthSession | null>(null);
  const [activeTab, setActiveTab] = useState<OwnerTabKey>('dispatch');
  const [highlightAppointmentId, setHighlightAppointmentId] = useState<string | null>(null);
  const [newBookingOpen, setNewBookingOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Appointment | null>(null);
  const [editMemberTarget, setEditMemberTarget] = useState<LoyaltyMember | null>(null);
  const [deleteMemberTarget, setDeleteMemberTarget] = useState<LoyaltyMember | null>(null);
  const [resetDbOpen, setResetDbOpen] = useState(false);

  const kpis = useMemo(() => computeOwnerKpis(appointments), [appointments]);

  const handleSelectOwnerTab = useCallback((tab: OwnerTabKey) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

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

  const handleLockOwnerPortal = useCallback(async () => {
    const token = ownerSession?.token;
    setOwnerSession(null);
    setNewBookingOpen(false);
    setDeleteTarget(null);
    setEditMemberTarget(null);
    setDeleteMemberTarget(null);
    setResetDbOpen(false);
    if (token) {
      try {
        await fetch('/api/owner-auth', {
          method: 'POST',
          cache: 'no-store',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ action: 'logout' }),
        });
      } catch {
        // Local memory token is already cleared
      }
    }
  }, [ownerSession]);

  // Mandatory login gate: block all Owner Portal UI & data until server-verified sign-in completes
  if (!ownerSession) {
    return (
      <OwnerLoginGate
        siteBranding={siteBranding}
        onAuthenticated={setOwnerSession}
        onBackToCustomer={onBackToCustomer}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-offwhite text-slate-900">
      {/* Sticky Dark Charcoal & Crimson Owner Header matching Customer Site */}
      <header className="sticky top-0 z-40 bg-charcoal text-white border-b border-charcoal-border shadow-xl">
        {/* Signature crimson racing-stripe top accent */}
        <div className="h-1 bg-gradient-to-r from-crimson via-crimson-light to-crimson" />

        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
          {/* Top Command Row */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 py-3">
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <BrandLogo
                variant="dark-surface"
                customLogoUrl={siteBranding.logoDataUrl}
                className="h-9 w-9 sm:h-10 sm:w-10 shrink-0"
              />
              <div className="min-w-0">
                <h1 className="font-slab font-extrabold text-xs sm:text-base tracking-wide text-white truncate">
                  SKIP THE SHOP <span className="text-crimson-light">L.L.C.</span>{' '}
                  <span className="hidden sm:inline text-slate-300 font-bold">
                    — OWNER &amp; DISPATCH
                  </span>
                </h1>
                <div className="flex items-center gap-2 text-[11px] text-slate-400">
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      isVerifiedOwner ? 'bg-emerald-400' : 'bg-crimson-light'
                    }`}
                  />
                  <span className="truncate">
                    Signed in as <strong className="text-white">{ownerSession.username}</strong>
                    {isVerifiedOwner ? ` · Cloud Sync (${user?.email})` : ' · Local Dispatch Sync'}
                  </span>
                </div>
              </div>
            </div>

            {/* Live Counters & Actions */}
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
                className="inline-flex items-center gap-1.5 bg-charcoal-surface hover:bg-slate-800 border border-charcoal-border text-slate-200 hover:text-white font-bold text-xs px-2.5 sm:px-3 py-2 rounded-lg transition-colors whitespace-nowrap"
              >
                <ExternalLink className="w-3.5 h-3.5 text-crimson-light" aria-hidden="true" />
                <span>Customer Site</span>
              </button>

              <button
                type="button"
                onClick={() => setResetDbOpen(true)}
                className="inline-flex items-center gap-1 bg-charcoal-surface hover:bg-red-950/80 border border-charcoal-border text-slate-300 hover:text-white font-bold text-xs px-2.5 py-2 rounded-lg transition-colors whitespace-nowrap"
                title="Reset all appointments and manual blocks"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Reset DB</span>
              </button>

              <button
                type="button"
                onClick={() => void handleLockOwnerPortal()}
                className="inline-flex items-center gap-1.5 bg-charcoal-surface hover:bg-slate-800 border border-charcoal-border text-slate-200 hover:text-white font-bold text-xs px-2.5 sm:px-3 py-2 rounded-lg transition-colors whitespace-nowrap"
                title="Sign out and lock the Owner Portal"
              >
                <Lock className="w-3.5 h-3.5 text-crimson-light" aria-hidden="true" />
                <span>Lock Portal</span>
              </button>

              <button
                type="button"
                onClick={() => setNewBookingOpen(true)}
                className="inline-flex items-center gap-1.5 bg-crimson hover:bg-crimson-dark text-white font-extrabold text-xs px-3 sm:px-4 py-2 rounded-lg shadow-sm transition-colors whitespace-nowrap"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>New Booking</span>
              </button>
            </div>
          </div>

          {/* 4-Tab Charcoal Command Bar */}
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
              {kpis.needsQuoteCount > 0 && (
                <span className="min-w-[18px] h-4.5 px-1.5 rounded-full bg-crimson text-white text-[10px] font-black inline-flex items-center justify-center tabular-nums">
                  {kpis.needsQuoteCount}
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
              <span className="sm:hidden">Schedule</span>
              <span className="hidden sm:inline">Hourly Schedule (8AM–5PM)</span>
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
              onClick={() => handleSelectOwnerTab('loyalty')}
              aria-current={activeTab === 'loyalty' ? 'page' : undefined}
              className={`whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold transition-colors ${
                activeTab === 'loyalty'
                  ? 'bg-white text-charcoal shadow-sm'
                  : 'text-slate-300 hover:text-white hover:bg-charcoal-surface'
              }`}
            >
              <Award className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
              <span>Loyalty Members</span>
              {loyaltyMembers.length > 0 && (
                <span className="min-w-[18px] h-4.5 px-1.5 rounded-full bg-amber-400 text-charcoal text-[10px] font-black inline-flex items-center justify-center tabular-nums">
                  {loyaltyMembers.length}
                </span>
              )}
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
              <span className="sm:hidden">Photos &amp; Bio</span>
              <span className="hidden sm:inline">Site Photos &amp; Bio Sync</span>
            </button>
          </nav>
        </div>
      </header>

      {/* Cloud Auth Connection Strip */}
      <div
        className={`border-b ${
          isVerifiedOwner
            ? 'bg-white border-slate-200'
            : 'bg-amber-50 border-amber-300'
        }`}
      >
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          {isVerifiedOwner ? (
            <>
              <div className="flex items-center gap-2 text-emerald-800 font-semibold">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                <span>
                  Live Cloud Firestore Connected ({user?.email}) — all quotes, status updates,
                  blocks &amp; branding sync live across devices.
                </span>
              </div>
              <button
                type="button"
                onClick={onSignOut}
                className="self-start sm:self-auto inline-flex items-center gap-1.5 text-slate-600 hover:text-crimson font-bold"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Disconnect Google Sync</span>
              </button>
            </>
          ) : user ? (
            <>
              <p className="text-amber-950 font-semibold">
                <strong>Cloud Sync Paused:</strong> Signed in as <strong>{user.email}</strong>{' '}
                (customer account). To send live quotes and update customer bookings in Firestore,
                sign out and connect the owner Google account (<strong>{OWNER_EMAIL}</strong>).
              </p>
              <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
                <button
                  type="button"
                  onClick={onSignOut}
                  className="inline-flex items-center gap-1.5 bg-white hover:bg-amber-100 border border-amber-300 text-charcoal font-bold px-3 py-1.5 rounded-lg"
                >
                  <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Sign Out Customer</span>
                </button>
                <button
                  type="button"
                  onClick={onSignInWithGoogle}
                  className="inline-flex items-center gap-1.5 bg-crimson hover:bg-crimson-dark text-white font-bold px-3.5 py-1.5 rounded-lg transition-colors whitespace-nowrap"
                >
                  <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Connect Owner Google</span>
                </button>
              </div>
            </>
          ) : (
            <>
              <p className="text-amber-950 font-semibold">
                <strong>Cloud Sync Required for Live Customer Quotes:</strong> Connect your owner
                Google account (<strong>{OWNER_EMAIL}</strong>) so finalized quotes push live to
                customers across devices.
              </p>
              <button
                type="button"
                onClick={onSignInWithGoogle}
                className="self-start sm:self-auto inline-flex items-center gap-1.5 bg-crimson hover:bg-crimson-dark text-white font-bold px-3.5 py-1.5 rounded-lg transition-colors whitespace-nowrap"
              >
                <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Owner Google Sign-In</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Main Workspace */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-6">
        {activeTab === 'dispatch' && (
          <OwnerDispatchTab
            appointments={appointments}
            loyaltyMembers={loyaltyMembers}
            siteBranding={siteBranding}
            highlightAppointmentId={highlightAppointmentId}
            onSendQuote={onSendQuote}
            onUpdateStatus={onUpdateStatus}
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

        {activeTab === 'loyalty' && (
          <OwnerLoyaltyTab
            members={loyaltyMembers}
            onManualAdjustStamps={onManualAdjustStamps}
            onManualRedeemReward={onManualRedeemReward}
            onRequestEditMember={(member) => setEditMemberTarget(member)}
            onRequestDeleteMember={(member) => setDeleteMemberTarget(member)}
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
