import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  Loader2,
  Mail,
  Plus,
  RotateCcw,
  Save,
  ShieldCheck,
  Trash2,
  Users,
  Wallet,
} from 'lucide-react';
import type { AuthorizedAdminEmail, SitePaymentSettings } from '../../types/booking';
import { formatCurrency } from '../../utils/bookingLogic';
import { OWNER_EMAIL } from '../../utils/constants';
import { sanitizePaymentSettingsInput } from '../../utils/depositLogic';
import type { EmailServiceStatus } from '../../utils/emailDeliveryClient';
import type { StripeCheckoutClientStatus } from '../../utils/paymentClient';

interface OwnerPaymentsStaffTabProps {
  currentUserEmail: string;
  paymentSettings: SitePaymentSettings;
  stripeStatus: StripeCheckoutClientStatus;
  emailServiceStatus: EmailServiceStatus;
  authorizedAdmins: AuthorizedAdminEmail[];
  onSavePaymentSettings: (settings: SitePaymentSettings) => Promise<void>;
  onAddAdminEmail: (params: {
    email: string;
    name: string;
    roleTitle: string;
    receiveAlerts: boolean;
  }) => Promise<void>;
  onRemoveAdminEmail: (email: string) => Promise<void>;
  onOpenResetDb: () => void;
  onShowToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

const DEPOSIT_PRESETS = [15, 25, 35, 50];

export function OwnerPaymentsStaffTab({
  currentUserEmail,
  paymentSettings,
  stripeStatus,
  emailServiceStatus,
  authorizedAdmins,
  onSavePaymentSettings,
  onAddAdminEmail,
  onRemoveAdminEmail,
  onOpenResetDb,
  onShowToast,
}: OwnerPaymentsStaffTabProps) {
  const [depositEnabled, setDepositEnabled] = useState(paymentSettings.depositEnabled);
  const [defaultDepositInput, setDefaultDepositInput] = useState(
    String(paymentSettings.defaultDepositAmount)
  );
  const [refundPolicyText, setRefundPolicyText] = useState(paymentSettings.refundPolicyText);
  const [venmoEnabled, setVenmoEnabled] = useState(paymentSettings.venmoEnabled);
  const [venmoHandle, setVenmoHandle] = useState(paymentSettings.venmoHandle);
  const [zelleEnabled, setZelleEnabled] = useState(paymentSettings.zelleEnabled);
  const [zelleHandle, setZelleHandle] = useState(paymentSettings.zelleHandle);
  const [cashAppEnabled, setCashAppEnabled] = useState(paymentSettings.cashAppEnabled);
  const [cashAppHandle, setCashAppHandle] = useState(paymentSettings.cashAppHandle);
  const [savingPayments, setSavingPayments] = useState(false);

  // Staff / Co-owner form
  const [staffEmail, setStaffEmail] = useState('');
  const [staffName, setStaffName] = useState('');
  const [staffRole, setStaffRole] = useState('Owner & Operator');
  const [staffAlerts, setStaffAlerts] = useState(true);
  const [addingStaff, setAddingStaff] = useState(false);
  const [removingEmail, setRemovingEmail] = useState<string | null>(null);

  useEffect(() => {
    setDepositEnabled(paymentSettings.depositEnabled);
    setDefaultDepositInput(String(paymentSettings.defaultDepositAmount));
    setRefundPolicyText(paymentSettings.refundPolicyText);
    setVenmoEnabled(paymentSettings.venmoEnabled);
    setVenmoHandle(paymentSettings.venmoHandle);
    setZelleEnabled(paymentSettings.zelleEnabled);
    setZelleHandle(paymentSettings.zelleHandle);
    setCashAppEnabled(paymentSettings.cashAppEnabled);
    setCashAppHandle(paymentSettings.cashAppHandle);
  }, [paymentSettings]);

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    if (venmoEnabled && !venmoHandle.trim()) {
      onShowToast('Enter your Venmo @handle or turn off Venmo.', 'error');
      return;
    }
    if (zelleEnabled && !zelleHandle.trim()) {
      onShowToast('Enter your Zelle phone or email or turn off Zelle.', 'error');
      return;
    }
    if (cashAppEnabled && !cashAppHandle.trim()) {
      onShowToast('Enter your Cash App $cashtag or turn off Cash App.', 'error');
      return;
    }

    const sanitized = sanitizePaymentSettingsInput({
      depositEnabled,
      defaultDepositAmount: parseFloat(defaultDepositInput) || 0,
      refundPolicyText,
      venmoEnabled,
      venmoHandle,
      zelleEnabled,
      zelleHandle,
      cashAppEnabled,
      cashAppHandle,
    });

    setSavingPayments(true);
    try {
      await onSavePaymentSettings(sanitized);
      onShowToast(
        sanitized.depositEnabled
          ? `Payment settings saved! Default deposit: $${formatCurrency(sanitized.defaultDepositAmount)}.`
          : 'Payment settings saved! Slot deposits are currently turned off.'
      );
    } catch (err) {
      onShowToast(
        err instanceof Error ? err.message : 'Could not save payment settings.',
        'error'
      );
    } finally {
      setSavingPayments(false);
    }
  };

  const handleAddStaff = async (e: FormEvent) => {
    e.preventDefault();
    const cleanEmail = staffEmail.trim().toLowerCase();
    if (!cleanEmail) {
      onShowToast('Enter a Google email address to authorize.', 'error');
      return;
    }
    setAddingStaff(true);
    try {
      await onAddAdminEmail({
        email: cleanEmail,
        name: staffName.trim() || cleanEmail.split('@')[0],
        roleTitle: staffRole.trim() || 'Authorized Staff',
        receiveAlerts: staffAlerts,
      });
      setStaffEmail('');
      setStaffName('');
      onShowToast(`Authorized ${cleanEmail} for Owner & Dispatch Portal access!`);
    } catch (err) {
      onShowToast(
        err instanceof Error ? err.message : 'Could not authorize Google account.',
        'error'
      );
    } finally {
      setAddingStaff(false);
    }
  };

  return (
    <section aria-label="Payments, Deposits and Staff Settings" className="tab-panel-active space-y-6">
      <div>
        <h2 className="font-slab text-xl sm:text-2xl font-extrabold text-charcoal">
          Payments, Deposits &amp; Staff Access
        </h2>
        <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
          Configure your slot deposit rules, Stripe Checkout &amp; peer-to-peer payment options,
          and authorized co-owner / mechanic Google accounts.
        </p>
      </div>

      {/* 1. Live Server Integration Status Cards */}
      <div className="grid md:grid-cols-2 gap-4">
        <div className="bg-white rounded-2xl chrome-border p-5 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-navy text-white flex items-center justify-center shrink-0">
                <CreditCard className="w-5 h-5 text-crimson-light" aria-hidden="true" />
              </div>
              <div>
                <h3 className="font-slab text-base font-extrabold text-navy">
                  Stripe Checkout (Cards, Apple Pay, Google Pay, Cash App Pay)
                </h3>
                <p className="text-xs text-slate-500">
                  Automatic deposit collection &amp; instant hourly slot locking
                </p>
              </div>
            </div>
            <span
              className={`text-xs font-extrabold px-2.5 py-1 rounded-md border shrink-0 ${
                stripeStatus.configured && stripeStatus.adminWriteReady !== false
                  ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                  : 'bg-amber-100 text-amber-950 border-amber-300'
              }`}
            >
              {stripeStatus.configured
                ? `Active (${(stripeStatus.mode || 'live').toUpperCase()})`
                : 'Setup Needed'}
            </span>
          </div>

          {stripeStatus.configured && stripeStatus.adminWriteReady !== false ? (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-950 space-y-1">
              <p className="font-bold flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                <span>
                  Stripe Checkout is live! Customers can pay their deposit online and lock their
                  appointment slot automatically.
                </span>
              </p>
              <p className="text-[11px] text-emerald-800">
                Webhook signature verification:{' '}
                <strong>
                  {stripeStatus.webhookConfigured
                    ? 'Configured (STRIPE_WEBHOOK_SECRET active)'
                    : 'Redirect verification active (add STRIPE_WEBHOOK_SECRET for async backup)'}
                </strong>
              </p>
            </div>
          ) : (
            <div className="rounded-xl bg-offwhite border border-slate-200 p-3.5 text-xs text-slate-700 space-y-1.5">
              <p className="font-extrabold text-navy">
                Add these environment variables in your hosting dashboard to turn on instant Stripe
                Checkout deposits:
              </p>
              <ul className="list-disc pl-4 space-y-1 text-[11px]">
                <li>
                  <code className="font-mono bg-white px-1.5 py-0.5 rounded border border-slate-200">
                    STRIPE_SECRET_KEY
                  </code>{' '}
                  — Your Stripe secret key (<code className="font-mono">sk_live_...</code> or{' '}
                  <code className="font-mono">sk_test_...</code>)
                </li>
                <li>
                  <code className="font-mono bg-white px-1.5 py-0.5 rounded border border-slate-200">
                    STRIPE_WEBHOOK_SECRET
                  </code>{' '}
                  — Webhook signing secret (<code className="font-mono">whsec_...</code>) pointing
                  to <code className="font-mono">/api/stripe-webhook</code>
                </li>
                {stripeStatus.adminWriteReady === false && (
                  <li>
                    <code className="font-mono bg-white px-1.5 py-0.5 rounded border border-slate-200">
                      FIREBASE_SERVICE_ACCOUNT_JSON
                    </code>{' '}
                    — Service account JSON string (needed on Vercel so the server can mark paid
                    deposits confirmed automatically; pre-configured automatically on Cloud Run).
                  </li>
                )}
              </ul>
            </div>
          )}
        </div>

        <div className="bg-white rounded-2xl chrome-border p-5 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-navy text-white flex items-center justify-center shrink-0">
                <Mail className="w-5 h-5 text-crimson-light" aria-hidden="true" />
              </div>
              <div>
                <h3 className="font-slab text-base font-extrabold text-navy">
                  Automatic Email Receipts &amp; Dispatch Alerts
                </h3>
                <p className="text-xs text-slate-500">
                  Sends quotes, deposit receipts, status updates &amp; owner alerts
                </p>
              </div>
            </div>
            <span
              className={`text-xs font-extrabold px-2.5 py-1 rounded-md border shrink-0 ${
                emailServiceStatus.configured
                  ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                  : 'bg-amber-100 text-amber-950 border-amber-300'
              }`}
            >
              {emailServiceStatus.configured
                ? `Active (${emailServiceStatus.provider?.toUpperCase()})`
                : 'Setup Needed'}
            </span>
          </div>

          {emailServiceStatus.configured ? (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-950">
              <p className="font-bold flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                <span>
                  Outbound email delivery is active via{' '}
                  {emailServiceStatus.provider === 'resend' ? 'Resend' : 'SMTP'}. Customers and
                  authorized staff with alerts enabled receive real-time emails automatically.
                </span>
              </p>
            </div>
          ) : (
            <div className="rounded-xl bg-offwhite border border-slate-200 p-3.5 text-xs text-slate-700 space-y-1.5">
              <p className="font-extrabold text-navy">
                Configure either Resend or Gmail SMTP in your server environment variables:
              </p>
              <ul className="list-disc pl-4 space-y-1 text-[11px]">
                <li>
                  <strong>Option A (Resend):</strong>{' '}
                  <code className="font-mono bg-white px-1.5 py-0.5 rounded border border-slate-200">
                    RESEND_API_KEY
                  </code>{' '}
                  +{' '}
                  <code className="font-mono bg-white px-1.5 py-0.5 rounded border border-slate-200">
                    EMAIL_FROM
                  </code>
                </li>
                <li>
                  <strong>Option B (Gmail App Password):</strong>{' '}
                  <code className="font-mono bg-white px-1.5 py-0.5 rounded border border-slate-200">
                    SMTP_USER
                  </code>{' '}
                  +{' '}
                  <code className="font-mono bg-white px-1.5 py-0.5 rounded border border-slate-200">
                    SMTP_PASS
                  </code>
                </li>
              </ul>
            </div>
          )}
        </div>
      </div>

      {/* 2. Deposit Rules & Peer-to-Peer Payment Options */}
      <form
        onSubmit={(e) => void handleSaveSettings(e)}
        className="bg-white rounded-2xl chrome-border p-5 sm:p-6 space-y-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <Wallet className="w-5 h-5 text-crimson" aria-hidden="true" />
            <h3 className="font-slab text-lg font-extrabold text-navy">
              Slot Deposit Rules &amp; Payment Handles
            </h3>
          </div>
          <span className="text-xs text-slate-500">
            Applies as the default when finalizing new customer quotes (can also be overridden per
            quote)
          </span>
        </div>

        <div className="grid md:grid-cols-2 gap-5">
          <div className="space-y-4">
            <label className="flex items-start gap-3 p-4 rounded-xl bg-offwhite border border-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={depositEnabled}
                onChange={(e) => setDepositEnabled(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-crimson rounded"
              />
              <div className="text-xs sm:text-sm">
                <span className="font-extrabold text-navy block">
                  Require Slot Deposit to Lock Finalized Quotes
                </span>
                <span className="text-xs text-slate-600 block mt-0.5">
                  Customers pay the flat deposit when confirming their finalized quote. 100% of the
                  deposit is credited toward their total invoice, with the remaining balance paid
                  in the driveway after service.
                </span>
              </div>
            </label>

            <div>
              <label
                htmlFor="default-deposit-amount"
                className="block text-xs font-extrabold uppercase tracking-wider text-navy mb-1.5"
              >
                Default Flat Deposit Amount ($)
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  id="default-deposit-amount"
                  type="number"
                  min={0}
                  max={500}
                  step="0.01"
                  disabled={!depositEnabled}
                  value={defaultDepositInput}
                  onChange={(e) => setDefaultDepositInput(e.target.value)}
                  className="w-32 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-mono font-extrabold text-navy disabled:opacity-50"
                />
                {DEPOSIT_PRESETS.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    disabled={!depositEnabled}
                    onClick={() => setDefaultDepositInput(String(amt))}
                    className={`px-3 py-2 rounded-lg text-xs font-extrabold border transition-colors ${
                      Number(defaultDepositInput) === amt
                        ? 'bg-navy text-white border-navy'
                        : 'bg-offwhite hover:bg-slate-200 text-navy border-slate-300'
                    }`}
                  >
                    ${amt}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-slate-500 mt-1">
                Automatically capped if a customer&apos;s total quote is less than the deposit
                (e.g., when redeeming a $35 Driveway Rewards credit).
              </p>
            </div>

            <div>
              <label
                htmlFor="refund-policy-input"
                className="block text-xs font-extrabold uppercase tracking-wider text-navy mb-1.5"
              >
                Deposit Credit &amp; Cancellation Policy (Shown on Quotes)
              </label>
              <textarea
                id="refund-policy-input"
                rows={3}
                maxLength={300}
                value={refundPolicyText}
                onChange={(e) => setRefundPolicyText(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs sm:text-sm text-slate-800 focus:outline-none focus:border-navy"
              />
            </div>
          </div>

          {/* Optional Direct P2P Handles */}
          <div className="rounded-xl bg-offwhite border border-slate-200 p-4 space-y-3.5">
            <div>
              <h4 className="font-slab text-sm font-extrabold text-navy">
                Optional Direct Transfer Handles (Venmo / Zelle / Cash App)
              </h4>
              <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                Stripe Checkout already supports Cards, Apple Pay, Google Pay, and Cash App Pay
                automatically. Turn these on only if you also want customers to see direct transfer
                handles (customers submit their confirmation note, and you tap{' '}
                <strong>Verify Deposit</strong> in Quotes &amp; Dispatch to lock the slot).
              </p>
            </div>

            <div className="space-y-2.5">
              <div className="bg-white rounded-xl border border-slate-200 p-3 space-y-2">
                <label className="inline-flex items-center gap-2 text-xs font-extrabold text-navy cursor-pointer">
                  <input
                    type="checkbox"
                    checked={venmoEnabled}
                    onChange={(e) => setVenmoEnabled(e.target.checked)}
                    className="w-4 h-4 accent-navy rounded"
                  />
                  <span>Enable Direct Venmo Handle</span>
                </label>
                {venmoEnabled && (
                  <input
                    type="text"
                    value={venmoHandle}
                    onChange={(e) => setVenmoHandle(e.target.value)}
                    placeholder="e.g. @SkipTheShopUT"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono font-bold text-navy"
                  />
                )}
              </div>

              <div className="bg-white rounded-xl border border-slate-200 p-3 space-y-2">
                <label className="inline-flex items-center gap-2 text-xs font-extrabold text-navy cursor-pointer">
                  <input
                    type="checkbox"
                    checked={zelleEnabled}
                    onChange={(e) => setZelleEnabled(e.target.checked)}
                    className="w-4 h-4 accent-navy rounded"
                  />
                  <span>Enable Zelle Phone or Email</span>
                </label>
                {zelleEnabled && (
                  <input
                    type="text"
                    value={zelleHandle}
                    onChange={(e) => setZelleHandle(e.target.value)}
                    placeholder="e.g. payments@skiptheshop.site or (385) 333-8263"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono font-bold text-navy"
                  />
                )}
              </div>

              <div className="bg-white rounded-xl border border-slate-200 p-3 space-y-2">
                <label className="inline-flex items-center gap-2 text-xs font-extrabold text-navy cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cashAppEnabled}
                    onChange={(e) => setCashAppEnabled(e.target.checked)}
                    className="w-4 h-4 accent-navy rounded"
                  />
                  <span>Enable Direct Cash App $Cashtag</span>
                </label>
                {cashAppEnabled && (
                  <input
                    type="text"
                    value={cashAppHandle}
                    onChange={(e) => setCashAppHandle(e.target.value)}
                    placeholder="e.g. $SkipTheShop"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono font-bold text-navy"
                  />
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="flex justify-end pt-2 border-t border-slate-200">
          <button
            type="submit"
            disabled={savingPayments}
            className="btn-enamel-red inline-flex items-center gap-2 disabled:opacity-60 font-extrabold text-xs sm:text-sm px-5 py-3 rounded-xl"
          >
            {savingPayments ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <Save className="w-4 h-4" aria-hidden="true" />
            )}
            <span>{savingPayments ? 'Saving Settings...' : 'Save Deposit & Payment Settings'}</span>
          </button>
        </div>
      </form>

      {/* 3. Authorized Staff & Co-Owner Google Accounts */}
      <div className="bg-white rounded-2xl chrome-border p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-crimson" aria-hidden="true" />
            <h3 className="font-slab text-lg font-extrabold text-navy">
              Authorized Owner &amp; Staff Google Accounts
            </h3>
          </div>
          <span className="text-xs font-semibold text-emerald-800">
            Currently signed in: {currentUserEmail}
          </span>
        </div>

        <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
          {/* Primary Bootstrapped Owner */}
          <div className="px-4 py-3.5 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-sm text-navy">Primary Account ({OWNER_EMAIL})</span>
                <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded bg-navy text-white">
                  Primary Admin
                </span>
                <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 border border-emerald-300">
                  Booking &amp; Deposit Alerts ON
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Permanent root owner account — always authorized for Dispatch Portal &amp; Firestore
                rules.
              </p>
            </div>
            <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0" aria-hidden="true" />
          </div>

          {authorizedAdmins
            .filter((item) => item.email.toLowerCase() !== OWNER_EMAIL.toLowerCase())
            .map((admin) => (
              <div
                key={admin.email}
                className="px-4 py-3.5 bg-white flex flex-wrap items-center justify-between gap-3"
              >
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-sm text-navy">{admin.name || admin.email}</span>
                    <span className="font-mono text-xs text-slate-600">{admin.email}</span>
                    <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded bg-slate-100 text-navy border border-slate-300">
                      {admin.roleTitle}
                    </span>
                    {admin.receiveAlerts && (
                      <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
                        Email Alerts ON
                      </span>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={removingEmail === admin.email}
                  onClick={async () => {
                    setRemovingEmail(admin.email);
                    try {
                      await onRemoveAdminEmail(admin.email);
                      onShowToast(`Removed ${admin.email} from Owner Portal access.`, 'info');
                    } catch (err) {
                      onShowToast(
                        err instanceof Error ? err.message : 'Could not remove account.',
                        'error'
                      );
                    } finally {
                      setRemovingEmail(null);
                    }
                  }}
                  className="inline-flex items-center gap-1 text-xs font-bold text-slate-500 hover:text-crimson px-2.5 py-1.5 rounded-lg hover:bg-red-50 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{removingEmail === admin.email ? 'Removing...' : 'Revoke'}</span>
                </button>
              </div>
            ))}
        </div>

        {/* Add Co-Owner / Mechanic Form */}
        <form
          onSubmit={(e) => void handleAddStaff(e)}
          className="rounded-xl bg-offwhite border border-slate-200 p-4 space-y-3"
        >
          <p className="text-xs font-extrabold uppercase tracking-wider text-navy">
            Authorize Co-Owner or Mechanic Google Account (e.g., Ryan&apos;s Gmail)
          </p>
          <div className="grid sm:grid-cols-3 gap-3">
            <input
              type="email"
              required
              value={staffEmail}
              onChange={(e) => setStaffEmail(e.target.value)}
              placeholder="Google email (e.g. ryan@gmail.com)"
              className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs sm:text-sm font-semibold text-navy"
            />
            <input
              type="text"
              value={staffName}
              onChange={(e) => setStaffName(e.target.value)}
              placeholder="Full name (e.g. Ryan Greaux)"
              className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs sm:text-sm text-navy"
            />
            <input
              type="text"
              value={staffRole}
              onChange={(e) => setStaffRole(e.target.value)}
              placeholder="Role (e.g. Owner & Operator)"
              className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs sm:text-sm text-navy"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <label className="inline-flex items-center gap-2 text-xs font-bold text-navy cursor-pointer">
              <input
                type="checkbox"
                checked={staffAlerts}
                onChange={(e) => setStaffAlerts(e.target.checked)}
                className="w-4 h-4 accent-crimson rounded"
              />
              <span>Send new booking, deposit &amp; inquiry email alerts to this address</span>
            </label>
            <button
              type="submit"
              disabled={addingStaff}
              className="inline-flex items-center gap-1.5 bg-navy hover:bg-navy-light disabled:opacity-60 text-white font-extrabold text-xs px-4 py-2.5 rounded-xl transition-colors"
            >
              {addingStaff ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{addingStaff ? 'Authorizing...' : 'Authorize Google Account'}</span>
            </button>
          </div>
        </form>
      </div>

      {/* 4. Protected Danger Zone (Moved out of Top Header Bar) */}
      <div className="rounded-2xl border-2 border-red-200 bg-red-50/50 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-crimson shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <h3 className="font-slab text-base font-extrabold text-red-950">
              Danger Zone · Database Reset
            </h3>
            <p className="text-xs text-red-900 mt-0.5 leading-relaxed">
              Permanently clears appointments and manual schedule blocks (with optional toggles for
              loyalty accounts and reviews). Protected by confirmation modal.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onOpenResetDb}
          className="inline-flex items-center justify-center gap-1.5 bg-white hover:bg-crimson text-crimson hover:text-white border border-red-300 font-extrabold text-xs px-4 py-2.5 rounded-xl transition-colors whitespace-nowrap shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Open Database Reset...</span>
        </button>
      </div>
    </section>
  );
}
