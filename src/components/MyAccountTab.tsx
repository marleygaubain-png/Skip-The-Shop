import {
  ArrowRight,
  Award,
  CalendarCheck,
  Car,
  LogOut,
  Plus,
} from 'lucide-react';
import type {
  AccountSubTab,
  Appointment,
  GarageVehicle,
  LoyaltyMember,
  SitePaymentSettings,
  TabKey,
} from '../types/booking';
import {
  normalizeStatus,
  type CustomerQuoteRemovalResult,
  type RemovableQuoteServiceKey,
} from '../utils/bookingLogic';
import type { StripeCheckoutClientStatus } from '../utils/paymentClient';
import { AppointmentsTab } from './AppointmentsTab';
import { LoyaltyTab } from './LoyaltyTab';
import { MyGarageSection } from './MyGarageSection';

interface MyAccountTabProps {
  activeSubTab: AccountSubTab;
  onSelectSubTab: (subTab: AccountSubTab) => void;
  isSignedIn: boolean;
  authEmail: string | null;
  authDisplayName: string | null;
  member: LoyaltyMember | null;
  appointments: Appointment[];
  paymentSettings: SitePaymentSettings;
  stripeStatus: StripeCheckoutClientStatus;
  garageVehicles: GarageVehicle[];
  defaultAddress?: string;
  bookingDraftPrefill?: {
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
  };
  draftVehicleSummary: string | null;
  draftVehicleAlreadySaved: boolean;
  saveVehicleOnSignup: boolean;
  onToggleSaveVehicleOnSignup: (checked: boolean) => void;
  onAddDraftVehicleToGarage: () => Promise<void>;
  hasSavedBookingDraft: boolean;
  showTutorial: boolean;
  onDismissTutorial: () => void;
  onReturnToBooking: () => void;
  onCompleteProfile: (params: {
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
  }) => Promise<void>;
  onSignInWithGoogle: () => void;
  authPopupFallbackNeeded?: boolean;
  onSignOut: () => Promise<void>;
  onBookWithReward: () => void;
  onSaveGarageVehicle: (
    input: Omit<GarageVehicle, 'id' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => Promise<void>;
  onDeleteGarageVehicle: (vehicleId: string) => Promise<void>;
  onBookFromGarage: (vehicle: GarageVehicle) => void;
  browserNotifPermission: NotificationPermission | 'unsupported';
  onRequestBrowserAlerts: () => void;
  onConfirmQuote: (
    appt: Appointment,
    adjustments?: CustomerQuoteRemovalResult
  ) => Promise<void>;
  onPayStripeDeposit: (
    appt: Appointment,
    removedServices: RemovableQuoteServiceKey[]
  ) => Promise<void>;
  onSubmitP2pDeposit: (params: {
    appointment: Appointment;
    method: 'venmo' | 'zelle' | 'cashapp';
    reference: string;
    adjustments?: CustomerQuoteRemovalResult;
  }) => Promise<void>;
  onOpenDecline: (appt: Appointment) => void;
  onOpenReschedule: (appt: Appointment) => void;
  onOpenCancel: (appt: Appointment) => void;
  highlightAppointmentId: string | null;
  onRefreshAppointments?: () => Promise<void>;
  refreshingAppointments?: boolean;
  onSwitchTab: (tab: TabKey) => void;
  onShowToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export function MyAccountTab({
  activeSubTab,
  onSelectSubTab,
  isSignedIn,
  authEmail,
  authDisplayName,
  member,
  appointments,
  paymentSettings,
  stripeStatus,
  garageVehicles,
  defaultAddress = '',
  bookingDraftPrefill,
  draftVehicleSummary,
  draftVehicleAlreadySaved,
  saveVehicleOnSignup,
  onToggleSaveVehicleOnSignup,
  onAddDraftVehicleToGarage,
  hasSavedBookingDraft,
  showTutorial,
  onDismissTutorial,
  onReturnToBooking,
  onCompleteProfile,
  onSignInWithGoogle,
  authPopupFallbackNeeded = false,
  onSignOut,
  onBookWithReward,
  onSaveGarageVehicle,
  onDeleteGarageVehicle,
  onBookFromGarage,
  browserNotifPermission,
  onRequestBrowserAlerts,
  onConfirmQuote,
  onPayStripeDeposit,
  onSubmitP2pDeposit,
  onOpenDecline,
  onOpenReschedule,
  onOpenCancel,
  highlightAppointmentId,
  onRefreshAppointments,
  refreshingAppointments = false,
  onSwitchTab,
  onShowToast,
}: MyAccountTabProps) {
  const isSignedInWithoutProfile = Boolean(isSignedIn && !member);
  const pendingQuoteCount = appointments.filter(
    (a) => normalizeStatus(a.status) === 'Quoted'
  ).length;
  const hasUnlockedReward = Boolean(member && member.availableRewards > 0);

  // Signed out OR signed in via Google without profile yet: show unified Google auth / profile activation screen
  if (!isSignedIn || isSignedInWithoutProfile) {
    return (
      <div
        data-testid="my-account-signed-out"
        className="tab-panel-active max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-8"
      >
        <LoyaltyTab
          embedded
          member={null}
          authEmail={authEmail}
          authDisplayName={authDisplayName}
          isSignedInWithoutProfile={isSignedInWithoutProfile}
          bookingDraftPrefill={bookingDraftPrefill}
          hasSavedBookingDraft={hasSavedBookingDraft}
          showTutorial={false}
          onDismissTutorial={onDismissTutorial}
          onReturnToBooking={onReturnToBooking}
          onCompleteProfile={onCompleteProfile}
          onSignInWithGoogle={onSignInWithGoogle}
          authPopupFallbackNeeded={authPopupFallbackNeeded}
          onSignOut={onSignOut}
          onBookWithReward={onBookWithReward}
          onSwitchTab={onSwitchTab}
          onSelectSubTab={onSelectSubTab}
          onShowToast={onShowToast}
          draftVehicleSummary={draftVehicleSummary}
          saveVehicleOnSignup={saveVehicleOnSignup}
          onToggleSaveVehicleOnSignup={onToggleSaveVehicleOnSignup}
        />

        {isSignedIn && appointments.length > 0 && (
          <div className="pt-6 border-t border-slate-200 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-slab text-xl font-black text-navy">
                Your Active Appointments
              </h2>
              <span className="text-xs font-semibold text-slate-500">
                Complete your Driveway Rewards profile above to unlock stamps &amp; My Garage
              </span>
            </div>
            <AppointmentsTab
              embedded
              appointments={appointments}
              paymentSettings={paymentSettings}
              stripeStatus={stripeStatus}
              userEmail={authEmail}
              isSignedIn={isSignedIn}
              onSignInWithGoogle={onSignInWithGoogle}
              authPopupFallbackNeeded={authPopupFallbackNeeded}
              onSignOut={() => void onSignOut()}
              browserNotifPermission={browserNotifPermission}
              onRequestBrowserAlerts={onRequestBrowserAlerts}
              onConfirmQuote={onConfirmQuote}
              onPayStripeDeposit={onPayStripeDeposit}
              onSubmitP2pDeposit={onSubmitP2pDeposit}
              onOpenDecline={onOpenDecline}
              onOpenReschedule={onOpenReschedule}
              onOpenCancel={onOpenCancel}
              onSwitchTab={onSwitchTab}
              highlightAppointmentId={highlightAppointmentId}
              onRefreshAppointments={onRefreshAppointments}
              refreshingAppointments={refreshingAppointments}
            />
          </div>
        )}
      </div>
    );
  }

  // Signed-in Unified Account Hub: My Appointments | My Garage | Driveway Rewards
  return (
    <section
      aria-label="My Account Dashboard"
      data-testid="my-account-dashboard"
      className="tab-panel-active max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-6"
    >
      {/* Unified Member Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <p className="font-condensed text-xs sm:text-sm font-bold uppercase tracking-[0.18em] text-crimson">
            Skip The Shop · My Account
          </p>
          <h1 className="font-slab text-3xl sm:text-4xl font-black heading-embossed-navy mt-1">
            Welcome back, {member?.firstName || member?.name}
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            {member?.email} · {member?.phone} ·{' '}
            <span className="font-semibold text-navy tabular-nums">
              {member?.lifetimeServices ?? 0} lifetime oil change
              {member?.lifetimeServices === 1 ? '' : 's'}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
          {hasSavedBookingDraft && (
            <button
              type="button"
              data-testid="header-return-booking-btn"
              onClick={onReturnToBooking}
              className="btn-enamel-red inline-flex items-center gap-1.5 font-extrabold text-xs sm:text-sm px-4 py-2.5 rounded-xl"
            >
              <span>Back to Saved Booking</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={() => onSwitchTab('book-now')}
            className="btn-enamel-navy font-bold text-xs sm:text-sm px-4 py-2.5 rounded-xl"
          >
            Book Oil Change
          </button>
          <button
            type="button"
            onClick={() => void onSignOut()}
            className="btn-chrome-outline inline-flex items-center gap-1.5 font-bold text-xs sm:text-sm px-3.5 py-2.5 rounded-xl"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {/* Optional 1-click Save Draft Vehicle Banner if signed in with an unsaved booking vehicle */}
      {hasSavedBookingDraft && draftVehicleSummary && !draftVehicleAlreadySaved && (
        <div
          data-testid="account-add-draft-vehicle-banner"
          className="rounded-2xl bg-emerald-50 border border-emerald-300 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start sm:items-center gap-2.5 text-xs sm:text-sm text-emerald-950">
            <Car className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5 sm:mt-0" aria-hidden="true" />
            <p className="font-semibold">
              Want to add your <strong>{draftVehicleSummary}</strong> to <strong>My Garage</strong>{' '}
              for 1-tap future bookings?
            </p>
          </div>
          <button
            type="button"
            onClick={() => void onAddDraftVehicleToGarage()}
            className="inline-flex items-center justify-center gap-1.5 bg-emerald-700 hover:bg-emerald-800 text-white font-extrabold text-xs px-3.5 py-2 rounded-xl transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Add to My Garage</span>
          </button>
        </div>
      )}

      {/* 3-Section Account Sub-Tab Navigation */}
      <div
        role="tablist"
        aria-label="My Account Sections"
        className="grid grid-cols-3 gap-2 card-chrome-enamel p-1.5 rounded-2xl"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeSubTab === 'appointments'}
          data-testid="account-subtab-appointments"
          onClick={() => onSelectSubTab('appointments')}
          className={`flex items-center justify-center gap-1.5 sm:gap-2 px-3 py-3 rounded-xl text-xs sm:text-sm font-extrabold transition-colors ${
            activeSubTab === 'appointments'
              ? 'bg-navy text-white shadow'
              : 'text-slate-600 hover:text-navy hover:bg-offwhite'
          }`}
        >
          <CalendarCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span className="truncate">My Appointments</span>
          {pendingQuoteCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-crimson text-white text-[10px] font-black leading-none tabular-nums">
              {pendingQuoteCount}
            </span>
          )}
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeSubTab === 'garage'}
          data-testid="account-subtab-garage"
          onClick={() => onSelectSubTab('garage')}
          className={`flex items-center justify-center gap-1.5 sm:gap-2 px-3 py-3 rounded-xl text-xs sm:text-sm font-extrabold transition-colors ${
            activeSubTab === 'garage'
              ? 'bg-navy text-white shadow'
              : 'text-slate-600 hover:text-navy hover:bg-offwhite'
          }`}
        >
          <Car className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span className="truncate">My Garage</span>
          <span
            className={`px-1.5 py-0.5 rounded-full text-[10px] font-black leading-none tabular-nums ${
              activeSubTab === 'garage'
                ? 'bg-white/20 text-white'
                : 'bg-slate-200 text-navy'
            }`}
          >
            {garageVehicles.length}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeSubTab === 'rewards'}
          data-testid="account-subtab-rewards"
          onClick={() => onSelectSubTab('rewards')}
          className={`flex items-center justify-center gap-1.5 sm:gap-2 px-3 py-3 rounded-xl text-xs sm:text-sm font-extrabold transition-colors ${
            activeSubTab === 'rewards'
              ? 'bg-navy text-white shadow'
              : 'text-slate-600 hover:text-navy hover:bg-offwhite'
          }`}
        >
          <Award
            className={`w-4 h-4 shrink-0 ${
              activeSubTab === 'rewards' ? 'text-amber-300' : 'text-amber-600'
            }`}
            aria-hidden="true"
          />
          <span className="truncate">Driveway Rewards</span>
          {hasUnlockedReward && (
            <span className="px-1.5 py-0.5 rounded bg-emerald-500 text-white text-[10px] font-black leading-none">
              $35
            </span>
          )}
        </button>
      </div>

      {/* Active Sub-Tab Panel */}
      {activeSubTab === 'appointments' && (
        <AppointmentsTab
          embedded
          appointments={appointments}
          paymentSettings={paymentSettings}
          stripeStatus={stripeStatus}
          userEmail={authEmail}
          isSignedIn={isSignedIn}
          onSignInWithGoogle={onSignInWithGoogle}
          authPopupFallbackNeeded={authPopupFallbackNeeded}
          onSignOut={() => void onSignOut()}
          browserNotifPermission={browserNotifPermission}
          onRequestBrowserAlerts={onRequestBrowserAlerts}
          onConfirmQuote={onConfirmQuote}
          onPayStripeDeposit={onPayStripeDeposit}
          onSubmitP2pDeposit={onSubmitP2pDeposit}
          onOpenDecline={onOpenDecline}
          onOpenReschedule={onOpenReschedule}
          onOpenCancel={onOpenCancel}
          onSwitchTab={onSwitchTab}
          highlightAppointmentId={highlightAppointmentId}
          onRefreshAppointments={onRefreshAppointments}
          refreshingAppointments={refreshingAppointments}
        />
      )}

      {activeSubTab === 'garage' && (
        <MyGarageSection
          vehicles={garageVehicles}
          defaultAddress={defaultAddress}
          onSaveVehicle={onSaveGarageVehicle}
          onDeleteVehicle={onDeleteGarageVehicle}
          onBookVehicle={onBookFromGarage}
          onShowToast={onShowToast}
        />
      )}

      {activeSubTab === 'rewards' && (
        <LoyaltyTab
          embedded
          member={member}
          authEmail={authEmail}
          authDisplayName={authDisplayName}
          isSignedInWithoutProfile={false}
          bookingDraftPrefill={bookingDraftPrefill}
          hasSavedBookingDraft={hasSavedBookingDraft}
          showTutorial={showTutorial}
          onDismissTutorial={onDismissTutorial}
          onReturnToBooking={onReturnToBooking}
          onCompleteProfile={onCompleteProfile}
          onSignInWithGoogle={onSignInWithGoogle}
          authPopupFallbackNeeded={authPopupFallbackNeeded}
          onSignOut={onSignOut}
          onBookWithReward={onBookWithReward}
          onSwitchTab={onSwitchTab}
          onSelectSubTab={onSelectSubTab}
          onShowToast={onShowToast}
        />
      )}
    </section>
  );
}
