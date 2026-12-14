import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  CalendarCheck,
  Car,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Gift,
  History,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  MessageSquare,
  ShieldCheck,
  Sparkles,
  UserPlus,
  Wrench,
} from 'lucide-react';
import type { AccountSubTab, LoyaltyMember, TabKey } from '../types/booking';
import {
  buildReferralEmailCopy,
  buildReferralSmsCopy,
  generateBaseReferralCode,
  LOYALTY_REWARD_CREDIT_DOLLARS,
  LOYALTY_STAMPS_PER_REWARD,
} from '../utils/loyaltyLogic';
import { PRIVACY_ACCOUNT_NOTICE } from '../utils/garageLogic';

interface LoyaltyTabProps {
  member: LoyaltyMember | null;
  authEmail: string | null;
  authDisplayName: string | null;
  isSignedInWithoutProfile: boolean;
  initialAuthMode?: 'signin' | 'signup';
  bookingDraftPrefill?: {
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
  };
  hasSavedBookingDraft: boolean;
  showTutorial: boolean;
  onDismissTutorial: () => void;
  onReturnToBooking: () => void;
  onSignUp: (params: {
    firstName: string;
    lastName: string;
    email: string;
    password: string;
    phone: string;
  }) => Promise<void>;
  onCompleteProfile: (params: {
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
  }) => Promise<void>;
  onSignIn: (email: string, password: string) => Promise<void>;
  onForgotPassword: (email: string) => Promise<void>;
  onSignOut: () => Promise<void>;
  onSignInWithGoogle?: () => void;
  onBookWithReward: () => void;
  onSwitchTab: (tab: TabKey) => void;
  onSelectSubTab?: (subTab: AccountSubTab) => void;
  onShowToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
  embedded?: boolean;
  draftVehicleSummary?: string | null;
  saveVehicleOnSignup?: boolean;
  onToggleSaveVehicleOnSignup?: (checked: boolean) => void;
}

type AuthMode = 'signin' | 'signup' | 'forgot';

export function LoyaltyTab({
  member,
  authEmail,
  authDisplayName,
  isSignedInWithoutProfile,
  initialAuthMode = 'signin',
  bookingDraftPrefill,
  hasSavedBookingDraft,
  showTutorial,
  onDismissTutorial,
  onReturnToBooking,
  onSignUp,
  onCompleteProfile,
  onSignIn,
  onForgotPassword,
  onSignOut,
  onSignInWithGoogle,
  onBookWithReward,
  onSwitchTab,
  onSelectSubTab,
  onShowToast,
  embedded = false,
  draftVehicleSummary = null,
  saveVehicleOnSignup = true,
  onToggleSaveVehicleOnSignup,
}: LoyaltyTabProps) {
  const [authMode, setAuthMode] = useState<AuthMode>(initialAuthMode);
  const [firstName, setFirstName] = useState(() => bookingDraftPrefill?.firstName || '');
  const [lastName, setLastName] = useState(() => bookingDraftPrefill?.lastName || '');
  const [email, setEmail] = useState(() => bookingDraftPrefill?.email || '');
  const [phone, setPhone] = useState(() => bookingDraftPrefill?.phone || '');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [inlineError, setInlineError] = useState('');
  const [resetSentMessage, setResetSentMessage] = useState('');

  useEffect(() => {
    setAuthMode(initialAuthMode);
    setInlineError('');
    setResetSentMessage('');
  }, [initialAuthMode]);

  const [copiedState, setCopiedState] = useState<'none' | 'code' | 'sms' | 'email'>('none');

  // Pre-fill profile completion if user is already signed in via Google without a loyalty profile
  useEffect(() => {
    if (!isSignedInWithoutProfile) return;
    if (authEmail) setEmail((prev) => prev || authEmail);
    if (authDisplayName) {
      const parts = authDisplayName.trim().split(/\s+/);
      setFirstName((prev) => prev || parts[0] || '');
      setLastName((prev) => prev || parts.slice(1).join(' ') || '');
    }
  }, [isSignedInWithoutProfile, authEmail, authDisplayName]);

  const previewReferralCode = useMemo(() => {
    if (!firstName.trim() || !lastName.trim() || phone.replace(/\D/g, '').length < 4) {
      return '';
    }
    return generateBaseReferralCode(firstName, lastName, phone);
  }, [firstName, lastName, phone]);

  const siteUrl =
    typeof window !== 'undefined' && !/localhost|127\.0\.0\.1/i.test(window.location.origin)
      ? window.location.origin
      : 'https://www.skiptheshop.site';

  const handleCopyText = async (
    text: string,
    kind: 'code' | 'sms' | 'email',
    toastMsg: string
  ) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedState(kind);
      onShowToast(toastMsg, 'success');
      setTimeout(() => setCopiedState('none'), 2200);
    } catch {
      onShowToast(toastMsg, 'info');
    }
  };

  const handleAuthSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setInlineError('');
    setResetSentMessage('');

    if (isSignedInWithoutProfile) {
      const phoneDigits = phone.replace(/\D/g, '');
      if (!firstName.trim() || !lastName.trim()) {
        setInlineError('Please enter both your first and last name.');
        return;
      }
      if (phoneDigits.length < 7) {
        setInlineError('Please enter a valid phone number so we can generate your referral code.');
        return;
      }
      setSubmitting(true);
      try {
        await onCompleteProfile({
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          email: (email || authEmail || '').trim(),
          phone: phone.trim(),
        });
      } catch (err) {
        setInlineError(err instanceof Error ? err.message : 'Could not activate loyalty card.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (authMode === 'forgot') {
      if (!email.trim() || !email.includes('@')) {
        setInlineError('Please enter the email address associated with your account.');
        return;
      }
      setSubmitting(true);
      try {
        await onForgotPassword(email.trim());
        setResetSentMessage(
          `Password reset email sent to ${email.trim()}. Check your inbox (and spam folder).`
        );
      } catch (err) {
        setInlineError(err instanceof Error ? err.message : 'Could not send reset email.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (authMode === 'signup') {
      const phoneDigits = phone.replace(/\D/g, '');
      if (!firstName.trim() || !lastName.trim()) {
        setInlineError('First name and last name are required.');
        return;
      }
      if (!email.trim() || !email.includes('@')) {
        setInlineError('Please enter a valid email address.');
        return;
      }
      if (phoneDigits.length < 7) {
        setInlineError('Please enter a valid 10-digit mobile phone number.');
        return;
      }
      if (password.length < 6) {
        setInlineError('Password must be at least 6 characters.');
        return;
      }
      setSubmitting(true);
      try {
        await onSignUp({
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          email: email.trim(),
          password,
          phone: phone.trim(),
        });
      } catch (err) {
        setInlineError(err instanceof Error ? err.message : 'Sign-up failed.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // Sign In
    if (!email.trim() || !password) {
      setInlineError('Please enter both your email address and password.');
      return;
    }
    setSubmitting(true);
    try {
      await onSignIn(email.trim(), password);
    } catch (err) {
      setInlineError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  // ==================== SIGNED-IN MEMBER DASHBOARD ("MY REWARDS") ====================
  if (member) {
    const filledStamps = Math.max(0, Math.min(LOYALTY_STAMPS_PER_REWARD, member.stamps));
    const stampsRemaining = Math.max(0, LOYALTY_STAMPS_PER_REWARD - filledStamps);
    const hasRewardUnlocked = member.availableRewards > 0;

    return (
      <section
        aria-label="My Driveway Rewards Dashboard"
        className={
          embedded
            ? 'space-y-6'
            : 'tab-panel-active max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-8'
        }
      >
        {/* Member Header Bar (standalone mode only) */}
        {!embedded && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-6">
            <div>
              <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-crimson">
                Driveway Rewards Member
              </p>
              <h1 className="font-slab text-3xl sm:text-4xl font-black text-navy mt-1">
                Welcome back, {member.firstName || member.name}
              </h1>
              <p className="text-sm text-slate-600 mt-1">
                {member.email} · {member.phone} ·{' '}
                <span className="font-semibold text-navy tabular-nums">
                  {member.lifetimeServices} lifetime oil change
                  {member.lifetimeServices === 1 ? '' : 's'}
                </span>
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
              {hasSavedBookingDraft && (
                <button
                  type="button"
                  data-testid="header-return-booking-btn"
                  onClick={onReturnToBooking}
                  className="inline-flex items-center gap-1.5 bg-crimson hover:bg-crimson-dark text-white font-extrabold text-xs sm:text-sm px-4 py-2.5 rounded-xl shadow transition-colors"
                >
                  <span>Back to Saved Booking</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                onClick={() => (onSelectSubTab ? onSelectSubTab('appointments') : onSwitchTab('account'))}
                className="bg-white hover:bg-slate-50 border border-slate-300 text-navy font-bold text-xs sm:text-sm px-4 py-2.5 rounded-xl transition-colors"
              >
                My Appointments
              </button>
              <button
                type="button"
                onClick={() => void onSignOut()}
                className="inline-flex items-center gap-1.5 bg-slate-100 hover:bg-red-50 hover:text-crimson text-slate-700 font-bold text-xs sm:text-sm px-3.5 py-2.5 rounded-xl transition-colors"
              >
                <LogOut className="w-4 h-4" aria-hidden="true" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        )}

        {/* Quick Rewards Tutorial Card (shown right after signup/sign-in) */}
        {showTutorial && (
          <div
            data-testid="rewards-tutorial-card"
            className="bg-white rounded-3xl p-6 sm:p-7 border-2 border-emerald-500 shadow-xl space-y-5"
          >
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-slate-200 pb-4">
              <div>
                <p className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-emerald-700">
                  <BookOpen className="w-4 h-4" aria-hidden="true" />
                  <span>Quick Tour · How Your Rewards Dashboard Works</span>
                </p>
                <h2 className="font-slab text-xl sm:text-2xl font-black text-navy mt-1">
                  You&apos;re All Set, {member.firstName || member.name}!
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                  {hasSavedBookingDraft
                    ? 'Here is a quick 15-second look at your rewards screen — your filled-out appointment form is waiting whenever you are ready to hit Submit.'
                    : 'Here is a quick 15-second look at how Driveway Rewards saves you money on every oil change.'}
                </p>
              </div>
              <button
                type="button"
                onClick={onDismissTutorial}
                className="self-start text-xs font-bold text-slate-500 hover:text-navy shrink-0"
              >
                Skip Tour
              </button>
            </div>

            <div className="grid md:grid-cols-3 gap-3.5">
              <div className="rounded-2xl bg-offwhite border border-slate-200 p-4">
                <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-navy text-white text-xs font-black mb-2">
                  1
                </span>
                <h3 className="font-slab font-extrabold text-sm text-navy">
                  Your 5-Slot Stamp Card
                </h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Earn <strong>1 stamp per vehicle serviced</strong>. After 4 stamps, slot #5
                  unlocks a <strong>$35 Labor Credit</strong> (Free Basic Labor or $35 off Full
                  Service). Stamps never expire.
                </p>
              </div>

              <div className="rounded-2xl bg-offwhite border border-slate-200 p-4">
                <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-crimson text-white text-xs font-black mb-2">
                  2
                </span>
                <h3 className="font-slab font-extrabold text-sm text-navy">
                  Automatic Stamps on Completion
                </h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  No punch cards to remember—stamps are added right here automatically as soon as
                  Ryan completes your oil change or a friend&apos;s referred visit.
                </p>
              </div>

              <div className="rounded-2xl bg-offwhite border border-slate-200 p-4">
                <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-emerald-600 text-white text-xs font-black mb-2">
                  3
                </span>
                <h3 className="font-slab font-extrabold text-sm text-navy">
                  Share Code <span className="font-mono text-crimson">{member.referralCode}</span>
                </h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Friends get <strong>$5 off</strong> their first oil change when they apply your
                  code, and you immediately earn <strong>+1 bonus stamp</strong> when they finish.
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-200">
              {hasSavedBookingDraft ? (
                <>
                  <p className="text-xs font-semibold text-emerald-800 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                    <span>
                      Your vehicle, date, slot &amp; address are still filled in and ready to submit.
                    </span>
                  </p>
                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <button
                      type="button"
                      onClick={onDismissTutorial}
                      className="bg-slate-100 hover:bg-slate-200 text-navy font-bold text-xs sm:text-sm px-4 py-2.5 rounded-xl transition-colors"
                    >
                      Stay on My Rewards
                    </button>
                    <button
                      type="button"
                      data-testid="tutorial-return-booking-btn"
                      onClick={onReturnToBooking}
                      className="inline-flex items-center justify-center gap-2 bg-crimson hover:bg-crimson-dark text-white font-extrabold text-xs sm:text-sm px-5 py-3 rounded-xl shadow-md transition-colors"
                    >
                      <span>Continue to My Saved Booking</span>
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <p className="text-xs text-slate-600">
                    Ready to earn your first stamp or share your code?
                  </p>
                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <button
                      type="button"
                      onClick={onDismissTutorial}
                      className="bg-slate-100 hover:bg-slate-200 text-navy font-bold text-xs sm:text-sm px-4 py-2.5 rounded-xl transition-colors"
                    >
                      Got It
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onDismissTutorial();
                        onSwitchTab('book-now');
                      }}
                      className="inline-flex items-center justify-center gap-2 bg-crimson hover:bg-crimson-dark text-white font-extrabold text-xs sm:text-sm px-5 py-3 rounded-xl shadow-md transition-colors"
                    >
                      <span>Book an Oil Change</span>
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {/* Visual 5-Slot Digital Stamp Card */}
        <div
          data-testid="loyalty-stamp-card"
          className="bg-navy text-white rounded-3xl p-6 sm:p-8 shadow-2xl border border-slate-700 relative overflow-hidden"
        >
          <div className="absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-crimson via-amber-400 to-crimson" />

          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
            <div>
              <div className="inline-flex items-center gap-2 text-amber-300 text-xs font-extrabold uppercase tracking-wider">
                <Award className="w-4 h-4" aria-hidden="true" />
                <span>Driveway Rewards Digital Stamp Card</span>
              </div>
              <h2 className="font-slab text-2xl sm:text-3xl font-black text-white mt-1">
                {hasRewardUnlocked
                  ? `$${LOYALTY_REWARD_CREDIT_DOLLARS} Labor Credit Unlocked!`
                  : `${filledStamps} of ${LOYALTY_STAMPS_PER_REWARD} Stamps Earned`}
              </h2>
              <p className="text-xs sm:text-sm text-chrome-light mt-1">
                {hasRewardUnlocked
                  ? `You have ${member.availableRewards} available $${LOYALTY_REWARD_CREDIT_DOLLARS} reward${member.availableRewards === 1 ? '' : 's'} — Free Basic Service Labor (pay only for oil/filter) or $${LOYALTY_REWARD_CREDIT_DOLLARS} off Full Service.`
                  : `Earn ${stampsRemaining} more stamp${stampsRemaining === 1 ? '' : 's'} to unlock a $${LOYALTY_REWARD_CREDIT_DOLLARS} Labor Credit on your 5th oil change. Stamps never expire.`}
              </p>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <div className="bg-white/10 border border-white/15 rounded-2xl px-4 py-2.5 text-center">
                <span className="block text-[10px] font-bold uppercase tracking-wider text-chrome">
                  Active Stamps
                </span>
                <span className="font-slab text-2xl font-black text-white tabular-nums">
                  {filledStamps} / {LOYALTY_STAMPS_PER_REWARD}
                </span>
              </div>
              <div
                className={`rounded-2xl px-4 py-2.5 text-center border ${
                  hasRewardUnlocked
                    ? 'bg-emerald-500/20 border-emerald-400/60'
                    : 'bg-white/10 border-white/15'
                }`}
              >
                <span className="block text-[10px] font-bold uppercase tracking-wider text-chrome">
                  $35 Rewards
                </span>
                <span
                  className={`font-slab text-2xl font-black tabular-nums ${
                    hasRewardUnlocked ? 'text-emerald-300' : 'text-white'
                  }`}
                >
                  {member.availableRewards}
                </span>
              </div>
            </div>
          </div>

          {/* 5-Slot Stamp Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 sm:gap-4">
            {[1, 2, 3, 4].map((slotNum) => {
              const isStamped = filledStamps >= slotNum;
              return (
                <div
                  key={slotNum}
                  data-testid={`stamp-slot-${slotNum}`}
                  data-stamped={isStamped ? 'true' : 'false'}
                  className={`rounded-2xl p-4 flex flex-col items-center justify-center text-center min-h-[124px] transition-all border-2 ${
                    isStamped
                      ? 'bg-crimson/20 border-crimson-light shadow-lg shadow-crimson/20'
                      : 'bg-navy-light/50 border-dashed border-slate-600'
                  }`}
                >
                  <div
                    className={`w-12 h-12 rounded-full flex items-center justify-center mb-2.5 ${
                      isStamped
                        ? 'bg-crimson text-white shadow-md ring-4 ring-crimson/30'
                        : 'bg-slate-800 text-slate-500 border border-slate-700'
                    }`}
                  >
                    {isStamped ? (
                      <Wrench className="w-6 h-6" aria-hidden="true" />
                    ) : (
                      <span className="font-slab font-black text-base tabular-nums">
                        {slotNum}
                      </span>
                    )}
                  </div>
                  <span
                    className={`text-xs font-extrabold uppercase tracking-wider ${
                      isStamped ? 'text-white' : 'text-slate-400'
                    }`}
                  >
                    {isStamped ? 'Stamped' : `Visit #${slotNum}`}
                  </span>
                  <span className="text-[11px] text-chrome mt-0.5">
                    {isStamped ? 'Verified' : 'Oil Change'}
                  </span>
                </div>
              );
            })}

            {/* Slot #5: $35 Reward Slot */}
            <div
              data-testid="stamp-slot-5"
              data-unlocked={hasRewardUnlocked ? 'true' : 'false'}
              className={`col-span-2 sm:col-span-1 rounded-2xl p-4 flex flex-col items-center justify-center text-center min-h-[124px] border-2 transition-all ${
                hasRewardUnlocked
                  ? 'bg-gradient-to-b from-amber-400/25 to-emerald-500/25 border-amber-300 shadow-xl shadow-amber-400/20'
                  : 'bg-slate-900/60 border-dashed border-amber-400/40'
              }`}
            >
              <div
                className={`w-12 h-12 rounded-full flex items-center justify-center mb-2 ${
                  hasRewardUnlocked
                    ? 'bg-amber-400 text-navy shadow-lg ring-4 ring-amber-300/40'
                    : 'bg-slate-800 text-amber-300/70 border border-amber-400/30'
                }`}
              >
                <Gift className="w-6 h-6" aria-hidden="true" />
              </div>
              <span
                className={`text-[11px] font-black uppercase tracking-wider leading-tight ${
                  hasRewardUnlocked ? 'text-amber-300' : 'text-amber-200/80'
                }`}
              >
                {hasRewardUnlocked
                  ? 'REWARD UNLOCKED: $35 OFF LABOR'
                  : '5th Visit: $35 Off Labor'}
              </span>
              {hasRewardUnlocked && member.availableRewards > 1 && (
                <span className="text-[10px] font-extrabold text-emerald-300 mt-1">
                  {member.availableRewards} Rewards Banked
                </span>
              )}
            </div>
          </div>

          {/* Action CTA Row */}
          <div className="mt-6 pt-5 border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <p className="text-xs text-chrome flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
              <span>
                Multi-car households earn 1 stamp per vehicle serviced. Stamps are verified &amp;
                awarded by Ryan after each completed visit.
              </span>
            </p>

            {hasRewardUnlocked ? (
              <button
                type="button"
                onClick={onBookWithReward}
                className="inline-flex items-center justify-center gap-2 bg-amber-400 hover:bg-amber-300 text-navy font-black text-sm px-6 py-3.5 rounded-xl shadow-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Sparkles className="w-4 h-4" aria-hidden="true" />
                <span>Book Now &amp; Apply $35 Reward</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onSwitchTab('book-now')}
                className="inline-flex items-center justify-center gap-2 bg-crimson hover:bg-crimson-dark text-white font-extrabold text-sm px-5 py-3 rounded-xl shadow transition-colors whitespace-nowrap shrink-0"
              >
                <span>Book Next Oil Change</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {/* Referral Share Box + Recent Activity Grid */}
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          {/* Referral Share Box */}
          <div className="lg:col-span-7 bg-white rounded-3xl p-6 sm:p-7 chrome-border space-y-5">
            <div>
              <p className="text-xs font-extrabold uppercase tracking-wider text-crimson">
                Refer Friends &amp; Family
              </p>
              <h3 className="font-slab text-2xl font-black text-navy mt-0.5">
                Share Your Referral Code
              </h3>
              <p className="text-sm text-slate-600 mt-1.5">
                Give friends &amp; family <strong>$5 off</strong> their first oil change, and earn{' '}
                <strong>+1 bonus stamp</strong> when they complete it.
              </p>
            </div>

            {/* Code Display + Copy Code */}
            <div className="bg-offwhite border-2 border-navy/15 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Your Unique Referral Code
                </span>
                <span
                  data-testid="member-referral-code"
                  className="font-mono text-3xl font-black text-navy tracking-widest block mt-0.5"
                >
                  {member.referralCode}
                </span>
              </div>

              <button
                type="button"
                onClick={() =>
                  void handleCopyText(
                    member.referralCode,
                    'code',
                    `Copied referral code ${member.referralCode}!`
                  )
                }
                className="inline-flex items-center justify-center gap-2 bg-navy hover:bg-navy-light text-white font-bold text-sm px-5 py-3 rounded-xl transition-colors whitespace-nowrap"
              >
                {copiedState === 'code' ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-400" aria-hidden="true" />
                    <span>Copied!</span>
                  </>
                ) : (
                  <>
                    <ClipboardCopy className="w-4 h-4" aria-hidden="true" />
                    <span>Copy Code</span>
                  </>
                )}
              </button>
            </div>

            {/* 1-Click Share Message Copy Buttons */}
            <div className="grid sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() =>
                  void handleCopyText(
                    buildReferralSmsCopy(member.referralCode, siteUrl),
                    'sms',
                    'Copied referral text message! Paste it into any SMS or group chat.'
                  )
                }
                className="inline-flex items-center justify-center gap-2 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 text-emerald-950 font-bold text-xs sm:text-sm px-4 py-3.5 rounded-xl transition-colors"
              >
                {copiedState === 'sms' ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-700" aria-hidden="true" />
                    <span>Copied Text Message!</span>
                  </>
                ) : (
                  <>
                    <MessageSquare className="w-4 h-4 text-emerald-700" aria-hidden="true" />
                    <span>Copy Referral Text Message</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() =>
                  void handleCopyText(
                    buildReferralEmailCopy(member.referralCode, siteUrl),
                    'email',
                    'Copied referral email (subject + body)!'
                  )
                }
                className="inline-flex items-center justify-center gap-2 bg-blue-50 hover:bg-blue-100 border border-blue-300 text-navy font-bold text-xs sm:text-sm px-4 py-3.5 rounded-xl transition-colors"
              >
                {copiedState === 'email' ? (
                  <>
                    <Check className="w-4 h-4 text-blue-700" aria-hidden="true" />
                    <span>Copied Email!</span>
                  </>
                ) : (
                  <>
                    <Mail className="w-4 h-4 text-blue-700" aria-hidden="true" />
                    <span>Copy Referral Email</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Recent Activity History */}
          <div className="lg:col-span-5 bg-white rounded-3xl p-6 chrome-border space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <History className="w-5 h-5 text-crimson" aria-hidden="true" />
                <h3 className="font-slab text-xl font-black text-navy">Recent Activity</h3>
              </div>
              <span className="text-xs font-semibold text-slate-500 tabular-nums">
                {member.history.length} event{member.history.length === 1 ? '' : 's'}
              </span>
            </div>

            {member.history.length === 0 ? (
              <div className="bg-offwhite rounded-2xl p-6 text-center border border-slate-200">
                <p className="text-sm font-bold text-navy">No stamps recorded yet</p>
                <p className="text-xs text-slate-600 mt-1">
                  Once Ryan completes your oil change or a referred friend completes their first
                  service, your stamps and rewards will appear right here.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-slate-100 max-h-[340px] overflow-y-auto pr-1">
                {member.history.map((item) => {
                  const isRedeem = item.type === 'reward-redeemed';
                  const isUnlock = item.type === 'reward-unlocked';
                  const isBonus = item.type === 'referral-bonus';
                  return (
                    <li key={item.id} className="py-3 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-bold text-navy leading-snug">
                          {item.note}
                        </p>
                        <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                          {item.date}
                          {item.appointmentCode ? ` · ${item.appointmentCode}` : ''}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 text-[11px] font-extrabold px-2 py-1 rounded-md tabular-nums ${
                          isUnlock
                            ? 'bg-amber-100 text-amber-900'
                            : isRedeem
                              ? 'bg-emerald-100 text-emerald-900'
                              : isBonus
                                ? 'bg-blue-100 text-blue-900'
                                : item.deltaStamps >= 0
                                  ? 'bg-crimson/10 text-crimson'
                                  : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        {isUnlock
                          ? '+1 $35 Reward'
                          : isRedeem
                            ? '-1 Reward'
                            : item.deltaStamps >= 0
                              ? `+${item.deltaStamps} Stamp`
                              : `${item.deltaStamps} Stamp`}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </section>
    );
  }

  // ==================== SIGNED-OUT / PROFILE ACTIVATION VIEW ====================
  return (
    <section
      aria-label="My Account Sign In and Registration"
      className={
        embedded
          ? ''
          : 'tab-panel-active max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12'
      }
    >
      <div className="grid lg:grid-cols-12 gap-8 items-start">
        {/* Left Column: Unified Account Benefits */}
        <div className="lg:col-span-6 space-y-5">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-[0.18em] text-crimson">
              Skip The Shop L.L.C. · Customer Portal
            </p>
            <h1 className="font-slab text-3xl sm:text-4xl font-black text-navy mt-1.5 leading-tight">
              Your Appointments, Garage &amp; Rewards in One Place
            </h1>
            <p className="text-sm sm:text-base text-slate-600 mt-3 leading-relaxed">
              Create your free account once to book appointments, track itemized quotes in real
              time, save household vehicles in <strong>My Garage</strong>, and earn{' '}
              <strong>Driveway Rewards</strong> stamps automatically.
            </p>
          </div>

          <div className="space-y-3.5">
            <div className="bg-white rounded-2xl p-4 sm:p-5 chrome-border flex items-start gap-4">
              <div className="w-10 h-10 rounded-xl bg-navy/10 text-navy flex items-center justify-center shrink-0">
                <CalendarCheck className="w-5 h-5 text-crimson" aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-slab font-extrabold text-base text-navy">
                  My Appointments &amp; Live Quotes
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                  Review itemized oil &amp; parts quotes, confirm or decline in one tap, reschedule
                  hourly slots, and track service status updates.
                </p>
              </div>
            </div>

            <div className="bg-white rounded-2xl p-4 sm:p-5 chrome-border flex items-start gap-4">
              <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
                <Car className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-slab font-extrabold text-base text-navy">
                  My Garage — 1-Tap Future Bookings
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                  Save all your household vehicles with their VIN, oil preference, and address—just
                  hit <strong>Book Now</strong>, update your mileage, and submit.
                </p>
              </div>
            </div>

            <div className="bg-white rounded-2xl p-4 sm:p-5 chrome-border flex items-start gap-4">
              <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
                <Gift className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-slab font-extrabold text-base text-navy">
                  Driveway Rewards: 4 Stamps = $35 Labor Credit
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                  Earn 1 stamp per completed oil change (stamps never expire) and share your
                  personal code (<span className="font-mono font-bold text-navy">JD4829</span>) to
                  give new customers $5 off and earn +1 bonus stamp.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Sign In / Create Account / Forgot Password Card */}
        <div className="lg:col-span-6 bg-white rounded-3xl p-6 sm:p-8 chrome-border shadow-xl">
          {hasSavedBookingDraft && (
            <div
              data-testid="saved-booking-reassurance-banner"
              className="mb-5 rounded-2xl bg-emerald-50 border border-emerald-300 p-4 space-y-2"
            >
              <div className="flex items-start gap-2.5">
                <CheckCircle2
                  className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div className="text-xs text-emerald-950 leading-relaxed">
                  <p className="font-extrabold text-emerald-900">
                    Your appointment details are saved!
                  </p>
                  <p className="mt-0.5">
                    Create your free account or sign in below. We&apos;ll show you a quick rewards
                    guide and take you right back to your filled-out form to submit.
                  </p>
                </div>
              </div>
              <button
                type="button"
                data-testid="back-to-booking-draft-link"
                onClick={onReturnToBooking}
                className="inline-flex items-center gap-1 text-xs font-bold text-navy hover:text-crimson"
              >
                <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Back to my saved booking form</span>
              </button>
            </div>
          )}

          {isSignedInWithoutProfile ? (
            <div className="mb-6">
              <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-emerald-700 uppercase tracking-wider">
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                <span>Signed in as {authEmail}</span>
              </div>
              <h2 className="font-slab text-2xl font-black text-navy mt-1">
                Activate Your Driveway Rewards Card
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 mt-1">
                Confirm your name and phone number below to generate your unique referral code and
                start earning stamps.
              </p>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 bg-offwhite p-1.5 rounded-xl border border-slate-200 mb-6">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('signin');
                  setInlineError('');
                  setResetSentMessage('');
                }}
                className={`flex-1 py-2.5 px-3 rounded-lg text-xs sm:text-sm font-extrabold transition-colors ${
                  authMode === 'signin'
                    ? 'bg-navy text-white shadow-sm'
                    : 'text-slate-600 hover:text-navy'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('signup');
                  setInlineError('');
                  setResetSentMessage('');
                }}
                className={`flex-1 py-2.5 px-3 rounded-lg text-xs sm:text-sm font-extrabold transition-colors ${
                  authMode === 'signup'
                    ? 'bg-crimson text-white shadow-sm'
                    : 'text-slate-600 hover:text-navy'
                }`}
              >
                Create Free Account
              </button>
            </div>
          )}

          <form onSubmit={(e) => void handleAuthSubmit(e)} className="space-y-4">
            {(isSignedInWithoutProfile || authMode === 'signup') && (
              <>
                <div className="grid sm:grid-cols-2 gap-3.5">
                  <div>
                    <label
                      htmlFor="loyaltyFirstName"
                      className="block text-xs font-bold text-navy mb-1"
                    >
                      First Name *
                    </label>
                    <input
                      id="loyaltyFirstName"
                      type="text"
                      required
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      placeholder="John"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-navy focus:ring-2 focus:ring-navy/20 outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="loyaltyLastName"
                      className="block text-xs font-bold text-navy mb-1"
                    >
                      Last Name *
                    </label>
                    <input
                      id="loyaltyLastName"
                      type="text"
                      required
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      placeholder="Doe"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-navy focus:ring-2 focus:ring-navy/20 outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="loyaltyPhone"
                    className="block text-xs font-bold text-navy mb-1"
                  >
                    Mobile Phone Number *
                  </label>
                  <input
                    id="loyaltyPhone"
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="(385) 555-4829"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-navy focus:ring-2 focus:ring-navy/20 outline-none tabular-nums"
                  />
                  {previewReferralCode && (
                    <p className="text-[11px] text-emerald-800 font-semibold mt-1">
                      Your personal referral code will be:{' '}
                      <span className="font-mono font-black tracking-wider">
                        {previewReferralCode}
                      </span>
                    </p>
                  )}
                </div>
              </>
            )}

            {!isSignedInWithoutProfile && (
              <div>
                <label htmlFor="loyaltyEmail" className="block text-xs font-bold text-navy mb-1">
                  Email Address *
                </label>
                <input
                  id="loyaltyEmail"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-navy focus:ring-2 focus:ring-navy/20 outline-none"
                />
                {authMode === 'signup' && (
                  <p className="text-[11px] text-slate-500 mt-1">
                    Booking quotes and status updates are sent here automatically by email.
                  </p>
                )}
              </div>
            )}

            {!isSignedInWithoutProfile && authMode !== 'forgot' && (
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label
                    htmlFor="loyaltyPassword"
                    className="block text-xs font-bold text-navy"
                  >
                    Password *
                  </label>
                  {authMode === 'signin' && (
                    <button
                      type="button"
                      onClick={() => {
                        setAuthMode('forgot');
                        setInlineError('');
                        setResetSentMessage('');
                      }}
                      className="text-xs font-bold text-crimson hover:underline"
                    >
                      Forgot Password?
                    </button>
                  )}
                </div>
                <input
                  id="loyaltyPassword"
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={authMode === 'signup' ? 'At least 6 characters' : 'Enter password'}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-navy focus:ring-2 focus:ring-navy/20 outline-none"
                />
              </div>
            )}

            {(isSignedInWithoutProfile || authMode === 'signup') &&
              draftVehicleSummary &&
              onToggleSaveVehicleOnSignup && (
                <label
                  data-testid="signup-save-garage-checkbox"
                  className="flex items-start gap-3 p-3.5 rounded-xl bg-emerald-50 border border-emerald-300 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={saveVehicleOnSignup}
                    onChange={(e) => onToggleSaveVehicleOnSignup(e.target.checked)}
                    className="mt-0.5 w-4 h-4 accent-emerald-700 rounded"
                  />
                  <div className="text-xs leading-relaxed">
                    <span className="font-extrabold text-navy block">
                      Add my {draftVehicleSummary} to My Garage
                    </span>
                    <span className="text-slate-600">
                      Save your vehicle specs &amp; preferences so future oil changes autofill in
                      one tap.
                    </span>
                  </div>
                </label>
              )}

            {inlineError && (
              <div
                role="alert"
                className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-semibold text-crimson"
              >
                {inlineError}
              </div>
            )}

            {resetSentMessage && (
              <div
                role="status"
                className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs font-semibold text-emerald-900"
              >
                {resetSentMessage}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              data-testid="account-auth-submit-btn"
              className="w-full bg-crimson hover:bg-crimson-dark disabled:opacity-60 text-white font-extrabold text-sm py-3.5 rounded-xl shadow-md transition-colors flex items-center justify-center gap-2"
            >
              {isSignedInWithoutProfile ? (
                <>
                  <Award className="w-4 h-4" aria-hidden="true" />
                  <span>{submitting ? 'Activating Account...' : 'Activate My Account'}</span>
                </>
              ) : authMode === 'signup' ? (
                <>
                  <UserPlus className="w-4 h-4" aria-hidden="true" />
                  <span>{submitting ? 'Creating Account...' : 'Create Free Account'}</span>
                </>
              ) : authMode === 'forgot' ? (
                <>
                  <KeyRound className="w-4 h-4" aria-hidden="true" />
                  <span>{submitting ? 'Sending Reset Link...' : 'Send Password Reset Email'}</span>
                </>
              ) : (
                <>
                  <Award className="w-4 h-4" aria-hidden="true" />
                  <span>{submitting ? 'Signing In...' : 'Sign In to My Account'}</span>
                </>
              )}
            </button>

            {!isSignedInWithoutProfile && authMode !== 'forgot' && onSignInWithGoogle && (
              <button
                type="button"
                onClick={onSignInWithGoogle}
                className="w-full bg-white hover:bg-slate-50 border border-slate-300 text-navy font-bold text-xs sm:text-sm py-3 rounded-xl transition-colors"
              >
                Continue with Google
              </button>
            )}

            {authMode === 'forgot' && (
              <button
                type="button"
                onClick={() => {
                  setAuthMode('signin');
                  setInlineError('');
                }}
                className="w-full text-center text-xs font-bold text-navy hover:text-crimson pt-1"
              >
                ← Back to Sign In
              </button>
            )}

            {/* Legal Privacy & Data Notice Fine Print */}
            <div
              data-testid="privacy-account-notice"
              className="pt-3 border-t border-slate-200 flex items-start gap-2 text-[11px] text-slate-500 leading-relaxed"
            >
              <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" aria-hidden="true" />
              <p>{PRIVACY_ACCOUNT_NOTICE}</p>
            </div>
          </form>
        </div>
      </div>
    </section>
  );
}
