import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  CreditCard,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  RefreshCw,
  Save,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  fetchOwnerIntegrations,
  saveOwnerIntegrations,
  testOwnerIntegration,
  type MaskedSecretFieldSummary,
  type OwnerIntegrationFieldKey,
  type OwnerIntegrationsClientSummary,
} from '../../utils/paymentClient';

interface OwnerIntegrationsPanelProps {
  currentUserEmail: string;
  getFirebaseIdToken: (forceRefresh?: boolean) => Promise<string | undefined>;
  onIntegrationsUpdated: () => Promise<void>;
  onShowToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

function SourcePill({
  field,
  emptyLabel = 'Not Set',
}: {
  field: MaskedSecretFieldSummary;
  emptyLabel?: string;
}) {
  if (field.decryptionError) {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-extrabold px-2 py-0.5 rounded bg-crimson/10 text-crimson border border-crimson/30">
        <AlertTriangle className="w-3 h-3" aria-hidden="true" />
        Re-enter key
      </span>
    );
  }
  if (!field.configured) {
    return (
      <span className="inline-flex items-center text-[11px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200">
        {emptyLabel}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-[11px] font-extrabold px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 border border-emerald-300 font-mono">
      <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" aria-hidden="true" />
      <span>{field.masked}</span>
      <span className="font-sans text-[10px] font-bold uppercase text-emerald-700 ml-1">
        ({field.source === 'portal' ? 'Portal' : 'Env'})
      </span>
    </span>
  );
}

export function OwnerIntegrationsPanel({
  currentUserEmail,
  getFirebaseIdToken,
  onIntegrationsUpdated,
  onShowToast,
}: OwnerIntegrationsPanelProps) {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [summary, setSummary] = useState<OwnerIntegrationsClientSummary | null>(null);

  // Email provider UI mode
  const [emailTab, setEmailTab] = useState<'resend' | 'smtp'>('resend');

  // Newly typed secrets (never pre-populated with raw keys)
  const [stripeSecretKey, setStripeSecretKey] = useState('');
  const [stripeWebhookSecret, setStripeWebhookSecret] = useState('');
  const [resendApiKey, setResendApiKey] = useState('');
  const [smtpPass, setSmtpPass] = useState('');
  const [geminiApiKey, setGeminiApiKey] = useState('');

  // Editable non-secret email settings
  const [emailFrom, setEmailFrom] = useState('');
  const [emailReplyTo, setEmailReplyTo] = useState('');
  const [smtpHost, setSmtpHost] = useState('');
  const [smtpPort, setSmtpPort] = useState('465');
  const [smtpUser, setSmtpUser] = useState('');

  // Visibility toggles for newly typed secrets
  const [reveal, setReveal] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);
  const [clearingField, setClearingField] = useState<OwnerIntegrationFieldKey | null>(null);
  const [testingAction, setTestingAction] = useState<
    'test_stripe' | 'test_email' | 'test_gemini' | null
  >(null);
  const [testBanner, setTestBanner] = useState<{
    tone: 'success' | 'error';
    text: string;
  } | null>(null);

  const webhookUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/api/stripe-webhook`
      : 'https://www.skiptheshop.site/api/stripe-webhook';

  const applySummaryToForm = useCallback((next: OwnerIntegrationsClientSummary) => {
    setSummary(next);
    setEmailFrom(next.email.emailFrom || '');
    setEmailReplyTo(next.email.emailReplyTo || '');
    setSmtpHost(next.email.smtpHost || '');
    setSmtpPort(next.email.smtpPort || '465');
    setSmtpUser(next.email.smtpUser || '');
    if (next.email.activeProvider === 'smtp' && !next.email.resendApiKey.configured) {
      setEmailTab('smtp');
    } else if (next.email.activeProvider === 'resend') {
      setEmailTab('resend');
    }
  }, []);

  const loadSummary = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const token = await getFirebaseIdToken(false);
      if (!token) {
        setLoadError('Sign in with an authorized Owner Google account to manage API keys.');
        return;
      }
      let res = await fetchOwnerIntegrations(token);
      if (!res.ok) {
        const fresh = await getFirebaseIdToken(true);
        if (fresh && fresh !== token) {
          res = await fetchOwnerIntegrations(fresh);
        }
      }
      if (!res.ok) {
        setLoadError(res.error);
      } else {
        applySummaryToForm(res.summary);
      }
    } finally {
      setLoading(false);
    }
  }, [getFirebaseIdToken, applySummaryToForm]);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setTestBanner(null);

    const token = await getFirebaseIdToken(true);
    if (!token) {
      onShowToast('Please re-authenticate with Google before saving API keys.', 'error');
      return;
    }

    const updates: Partial<Record<OwnerIntegrationFieldKey, string>> = {
      emailFrom: emailFrom.trim(),
      emailReplyTo: emailReplyTo.trim(),
      smtpHost: smtpHost.trim(),
      smtpPort: smtpPort.trim(),
      smtpUser: smtpUser.trim(),
    };
    if (stripeSecretKey.trim()) updates.stripeSecretKey = stripeSecretKey.trim();
    if (stripeWebhookSecret.trim()) updates.stripeWebhookSecret = stripeWebhookSecret.trim();
    if (resendApiKey.trim()) updates.resendApiKey = resendApiKey.trim();
    if (smtpPass.trim()) updates.smtpPass = smtpPass.trim();
    if (geminiApiKey.trim()) updates.geminiApiKey = geminiApiKey.trim();

    setSaving(true);
    try {
      const res = await saveOwnerIntegrations({
        firebaseIdToken: token,
        updates,
      });
      if (!res.ok) {
        setTestBanner({ tone: 'error', text: res.error });
        onShowToast(res.error, 'error');
        return;
      }

      // Wipe newly pasted plaintext secrets from browser memory immediately after save
      setStripeSecretKey('');
      setStripeWebhookSecret('');
      setResendApiKey('');
      setSmtpPass('');
      setGeminiApiKey('');
      applySummaryToForm(res.summary);
      await onIntegrationsUpdated();
      setTestBanner({
        tone: 'success',
        text: 'API keys & integration settings saved securely! Changes are active immediately across the site.',
      });
      onShowToast('API keys saved securely and activated live!');
    } finally {
      setSaving(false);
    }
  };

  const handleClearSecret = async (field: OwnerIntegrationFieldKey, label: string) => {
    const token = await getFirebaseIdToken(true);
    if (!token) {
      onShowToast('Please sign in with Google again.', 'error');
      return;
    }
    setClearingField(field);
    setTestBanner(null);
    try {
      const res = await saveOwnerIntegrations({
        firebaseIdToken: token,
        updates: {},
        clearFields: [field],
      });
      if (!res.ok) {
        onShowToast(res.error, 'error');
        return;
      }
      applySummaryToForm(res.summary);
      await onIntegrationsUpdated();
      onShowToast(`Cleared portal-saved ${label}.`, 'info');
    } finally {
      setClearingField(null);
    }
  };

  const handleRunTest = async (action: 'test_stripe' | 'test_email' | 'test_gemini') => {
    const token = await getFirebaseIdToken(true);
    if (!token) {
      onShowToast('Please sign in with Google again.', 'error');
      return;
    }
    setTestingAction(action);
    setTestBanner(null);
    try {
      const res = await testOwnerIntegration({ firebaseIdToken: token, action });
      if (res.ok) {
        const msg = res.message || 'Connection test succeeded!';
        setTestBanner({ tone: 'success', text: msg });
        onShowToast(msg);
      } else {
        const errMsg = res.error || 'Connection test failed.';
        setTestBanner({ tone: 'error', text: errMsg });
        onShowToast(errMsg, 'error');
      }
    } finally {
      setTestingAction(null);
    }
  };

  const handleCopyWebhookUrl = async () => {
    try {
      await navigator.clipboard.writeText(webhookUrl);
      onShowToast('Copied Stripe Webhook URL to clipboard!');
    } catch {
      onShowToast(webhookUrl, 'info');
    }
  };

  const toggleReveal = (key: string) => {
    setReveal((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div className="bg-white rounded-2xl chrome-border p-5 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-200">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-navy text-white flex items-center justify-center shrink-0">
            <KeyRound className="w-5 h-5 text-crimson-light" aria-hidden="true" />
          </div>
          <div>
            <h3 className="font-slab text-lg font-extrabold text-navy">
              API Keys &amp; Integrations Setup (Owner Handoff Ready)
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Enter or rotate your own Stripe, Email, and Gemini AI keys right here — no code edits
              or redeploys required. Keys are stored server-side only and never readable from any
              browser.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {summary && (
            <span className="inline-flex items-center gap-1 text-[11px] font-extrabold px-2.5 py-1 rounded-md bg-navy/5 text-navy border border-navy/15">
              <Lock className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
              <span>
                {summary.encryptionMode === 'aes-256-gcm'
                  ? 'AES-256-GCM Encrypted'
                  : 'Server-Only Locked'}
              </span>
            </span>
          )}
          <button
            type="button"
            onClick={() => void loadSummary()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1.5 rounded-lg border border-slate-300 bg-offwhite hover:bg-slate-100 text-navy disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {loading && !summary ? (
        <div className="py-8 flex items-center justify-center gap-2 text-sm text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin text-navy" aria-hidden="true" />
          <span>Loading live integration key status...</span>
        </div>
      ) : loadError && !summary ? (
        <div
          role="alert"
          className="rounded-xl bg-amber-50 border border-amber-300 p-4 text-xs text-amber-950 flex items-start gap-2.5"
        >
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1">
            <p className="font-extrabold">Could not reach the server integrations endpoint</p>
            <p>{loadError}</p>
          </div>
        </div>
      ) : (
        summary && (
          <form onSubmit={(e) => void handleSave(e)} className="space-y-5">
            {!summary.adminWriteReady && (
              <div
                role="alert"
                className="rounded-xl bg-amber-50 border border-amber-300 p-3.5 text-xs text-amber-950 flex items-start gap-2.5"
              >
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
                <div className="space-y-1">
                  <p className="font-extrabold">
                    One-time host bootstrap needed on Vercel before saving keys from this form
                  </p>
                  <p>
                    Add{' '}
                    <code className="font-mono bg-white px-1.5 py-0.5 rounded border border-amber-300">
                      FIREBASE_SERVICE_ACCOUNT_JSON
                    </code>{' '}
                    once in Vercel → Settings → Environment Variables (already automatic on Google
                    Cloud Run). After that one-time setup, all Stripe, Email, and Gemini keys below
                    can be updated anytime directly from this portal.
                  </p>
                </div>
              </div>
            )}

            {testBanner && (
              <div
                role="alert"
                className={`rounded-xl p-3.5 text-xs font-bold flex items-start gap-2 border ${
                  testBanner.tone === 'success'
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                    : 'bg-crimson/10 border-crimson/30 text-crimson'
                }`}
              >
                {testBanner.tone === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-crimson shrink-0 mt-0.5" aria-hidden="true" />
                )}
                <span>{testBanner.text}</span>
              </div>
            )}

            {/* SECTION A: STRIPE CHECKOUT KEYS */}
            <div className="rounded-xl border border-slate-200 bg-offwhite/70 p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CreditCard className="w-4 h-4 text-crimson" aria-hidden="true" />
                  <h4 className="font-slab text-sm sm:text-base font-extrabold text-navy">
                    1. Stripe Deposit Payments
                  </h4>
                  <span
                    className={`text-[11px] font-extrabold px-2 py-0.5 rounded border ${
                      summary.stripe.configured
                        ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                        : 'bg-amber-100 text-amber-950 border-amber-300'
                    }`}
                  >
                    {summary.stripe.configured
                      ? `${summary.stripe.mode.toUpperCase()} Ready`
                      : 'Not Configured'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void handleRunTest('test_stripe')}
                  disabled={testingAction !== null || !summary.stripe.configured}
                  className="inline-flex items-center gap-1.5 text-xs font-extrabold px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:border-navy text-navy disabled:opacity-50"
                >
                  {testingAction === 'test_stripe' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                  )}
                  <span>Test Stripe Key</span>
                </button>
              </div>

              <div className="grid md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <label htmlFor="int-stripe-secret" className="text-xs font-extrabold text-navy">
                      Stripe Secret Key
                    </label>
                    <div className="flex items-center gap-1.5">
                      <SourcePill field={summary.stripe.secretKey} />
                      {summary.stripe.secretKey.hasPortalOverride && (
                        <button
                          type="button"
                          onClick={() => void handleClearSecret('stripeSecretKey', 'Stripe Secret Key')}
                          disabled={clearingField !== null}
                          title="Clear portal-saved Stripe Secret Key"
                          className="p-1 text-slate-400 hover:text-crimson"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="relative">
                    <input
                      id="int-stripe-secret"
                      type={reveal.stripeSecretKey ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={stripeSecretKey}
                      onChange={(e) => setStripeSecretKey(e.target.value)}
                      placeholder={
                        summary.stripe.secretKey.configured
                          ? 'Leave blank to keep saved key, or paste new sk_live_...'
                          : 'Paste sk_live_... (or sk_test_... for testing)'
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white pl-3 pr-9 py-2 text-xs font-mono text-charcoal"
                    />
                    <button
                      type="button"
                      onClick={() => toggleReveal('stripeSecretKey')}
                      aria-label={reveal.stripeSecretKey ? 'Hide Stripe secret key' : 'Show Stripe secret key'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-navy"
                    >
                      {reveal.stripeSecretKey ? (
                        <EyeOff className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <Eye className="w-4 h-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Stripe Dashboard → Developers → API Keys → Secret key.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <label htmlFor="int-stripe-webhook" className="text-xs font-extrabold text-navy">
                      Stripe Webhook Signing Secret
                    </label>
                    <div className="flex items-center gap-1.5">
                      <SourcePill field={summary.stripe.webhookSecret} emptyLabel="Optional Backup" />
                      {summary.stripe.webhookSecret.hasPortalOverride && (
                        <button
                          type="button"
                          onClick={() =>
                            void handleClearSecret('stripeWebhookSecret', 'Stripe Webhook Secret')
                          }
                          disabled={clearingField !== null}
                          title="Clear portal-saved Stripe Webhook Secret"
                          className="p-1 text-slate-400 hover:text-crimson"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="relative">
                    <input
                      id="int-stripe-webhook"
                      type={reveal.stripeWebhookSecret ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={stripeWebhookSecret}
                      onChange={(e) => setStripeWebhookSecret(e.target.value)}
                      placeholder={
                        summary.stripe.webhookSecret.configured
                          ? 'Leave blank to keep saved secret, or paste new whsec_...'
                          : 'Paste whsec_... from Stripe Webhooks'
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white pl-3 pr-9 py-2 text-xs font-mono text-charcoal"
                    />
                    <button
                      type="button"
                      onClick={() => toggleReveal('stripeWebhookSecret')}
                      aria-label={
                        reveal.stripeWebhookSecret
                          ? 'Hide Stripe webhook secret'
                          : 'Show Stripe webhook secret'
                      }
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-navy"
                    >
                      {reveal.stripeWebhookSecret ? (
                        <EyeOff className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <Eye className="w-4 h-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  <div className="flex items-center justify-between gap-2 rounded-lg bg-white border border-slate-200 px-2.5 py-1.5 text-[11px]">
                    <span className="truncate text-slate-600">
                      Endpoint: <code className="font-mono font-bold text-navy">{webhookUrl}</code>
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleCopyWebhookUrl()}
                      className="inline-flex items-center gap-1 font-bold text-crimson hover:underline shrink-0"
                    >
                      <Copy className="w-3 h-3" aria-hidden="true" />
                      <span>Copy</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* SECTION B: AUTOMATIC EMAIL DELIVERY */}
            <div className="rounded-xl border border-slate-200 bg-offwhite/70 p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Mail className="w-4 h-4 text-crimson" aria-hidden="true" />
                  <h4 className="font-slab text-sm sm:text-base font-extrabold text-navy">
                    2. Automatic Customer Emails &amp; Owner Alerts
                  </h4>
                  <span
                    className={`text-[11px] font-extrabold px-2 py-0.5 rounded border ${
                      summary.email.configured
                        ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                        : 'bg-amber-100 text-amber-950 border-amber-300'
                    }`}
                  >
                    {summary.email.configured
                      ? `Active (${summary.email.activeProvider?.toUpperCase()})`
                      : 'Not Configured'}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <div className="inline-flex rounded-lg border border-slate-300 bg-white p-0.5 text-xs font-bold">
                    <button
                      type="button"
                      onClick={() => setEmailTab('resend')}
                      className={`px-2.5 py-1 rounded-md transition ${
                        emailTab === 'resend' ? 'bg-navy text-white' : 'text-slate-600 hover:text-navy'
                      }`}
                    >
                      Resend API
                    </button>
                    <button
                      type="button"
                      onClick={() => setEmailTab('smtp')}
                      className={`px-2.5 py-1 rounded-md transition ${
                        emailTab === 'smtp' ? 'bg-navy text-white' : 'text-slate-600 hover:text-navy'
                      }`}
                    >
                      Gmail / SMTP
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleRunTest('test_email')}
                    disabled={testingAction !== null || !summary.email.configured}
                    className="inline-flex items-center gap-1.5 text-xs font-extrabold px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:border-navy text-navy disabled:opacity-50"
                  >
                    {testingAction === 'test_email' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Send className="w-3.5 h-3.5 text-crimson" aria-hidden="true" />
                    )}
                    <span>Send Test Email</span>
                  </button>
                </div>
              </div>

              {emailTab === 'resend' ? (
                <div className="grid md:grid-cols-3 gap-4">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <label htmlFor="int-resend-key" className="text-xs font-extrabold text-navy">
                        Resend API Key
                      </label>
                      <div className="flex items-center gap-1">
                        <SourcePill field={summary.email.resendApiKey} />
                        {summary.email.resendApiKey.hasPortalOverride && (
                          <button
                            type="button"
                            onClick={() => void handleClearSecret('resendApiKey', 'Resend API Key')}
                            disabled={clearingField !== null}
                            title="Clear portal-saved Resend API Key"
                            className="p-1 text-slate-400 hover:text-crimson"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="relative">
                      <input
                        id="int-resend-key"
                        type={reveal.resendApiKey ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={resendApiKey}
                        onChange={(e) => setResendApiKey(e.target.value)}
                        placeholder={
                          summary.email.resendApiKey.configured
                            ? 'Leave blank to keep saved key'
                            : 'Paste re_... from resend.com'
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white pl-3 pr-9 py-2 text-xs font-mono text-charcoal"
                      />
                      <button
                        type="button"
                        onClick={() => toggleReveal('resendApiKey')}
                        aria-label="Toggle Resend API key visibility"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-navy"
                      >
                        {reveal.resendApiKey ? (
                          <EyeOff className="w-4 h-4" aria-hidden="true" />
                        ) : (
                          <Eye className="w-4 h-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="int-email-from" className="block text-xs font-extrabold text-navy">
                      From Sender Address
                    </label>
                    <input
                      id="int-email-from"
                      type="text"
                      value={emailFrom}
                      onChange={(e) => setEmailFrom(e.target.value)}
                      placeholder="Skip The Shop L.L.C. <quotes@skiptheshop.site>"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-charcoal"
                    />
                    <p className="text-[11px] text-slate-500">
                      Use a domain verified in your Resend account.
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="int-email-replyto" className="block text-xs font-extrabold text-navy">
                      Customer Reply-To Email
                    </label>
                    <input
                      id="int-email-replyto"
                      type="email"
                      value={emailReplyTo}
                      onChange={(e) => setEmailReplyTo(e.target.value)}
                      placeholder={currentUserEmail || 'owner@skiptheshop.site'}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-charcoal"
                    />
                    <p className="text-[11px] text-slate-500">
                      Where customer replies land when they reply to quotes.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  <div className="space-y-1.5">
                    <label htmlFor="int-smtp-user" className="block text-xs font-extrabold text-navy">
                      Gmail / SMTP Email Address
                    </label>
                    <input
                      id="int-smtp-user"
                      type="email"
                      value={smtpUser}
                      onChange={(e) => setSmtpUser(e.target.value)}
                      placeholder="business@gmail.com"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-charcoal"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <label htmlFor="int-smtp-pass" className="text-xs font-extrabold text-navy">
                        Gmail 16-Char App Password
                      </label>
                      <div className="flex items-center gap-1">
                        <SourcePill field={summary.email.smtpPass} />
                        {summary.email.smtpPass.hasPortalOverride && (
                          <button
                            type="button"
                            onClick={() => void handleClearSecret('smtpPass', 'SMTP Password')}
                            disabled={clearingField !== null}
                            title="Clear portal-saved SMTP Password"
                            className="p-1 text-slate-400 hover:text-crimson"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="relative">
                      <input
                        id="int-smtp-pass"
                        type={reveal.smtpPass ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={smtpPass}
                        onChange={(e) => setSmtpPass(e.target.value)}
                        placeholder={
                          summary.email.smtpPass.configured
                            ? 'Leave blank to keep saved password'
                            : '16-char Google App Password'
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white pl-3 pr-9 py-2 text-xs font-mono text-charcoal"
                      />
                      <button
                        type="button"
                        onClick={() => toggleReveal('smtpPass')}
                        aria-label="Toggle SMTP password visibility"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-navy"
                      >
                        {reveal.smtpPass ? (
                          <EyeOff className="w-4 h-4" aria-hidden="true" />
                        ) : (
                          <Eye className="w-4 h-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div className="col-span-2 space-y-1.5">
                      <label htmlFor="int-smtp-host" className="block text-xs font-extrabold text-navy">
                        SMTP Host
                      </label>
                      <input
                        id="int-smtp-host"
                        type="text"
                        value={smtpHost}
                        onChange={(e) => setSmtpHost(e.target.value)}
                        placeholder="smtp.gmail.com"
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono text-charcoal"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label htmlFor="int-smtp-port" className="block text-xs font-extrabold text-navy">
                        Port
                      </label>
                      <input
                        id="int-smtp-port"
                        type="text"
                        value={smtpPort}
                        onChange={(e) => setSmtpPort(e.target.value)}
                        placeholder="465"
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono text-charcoal"
                      />
                    </div>
                  </div>
                </div>
              )}

              <p className="text-[11px] text-slate-500">
                Note: If both a Resend API Key and Gmail SMTP are filled in, Resend is used first.
                Clear the Resend API Key above if you want to switch to Gmail SMTP. Test email sends
                to <strong>{currentUserEmail}</strong>.
              </p>
            </div>

            {/* SECTION C: GEMINI VIN PARTS LOOKUP KEY */}
            <div className="rounded-xl border border-slate-200 bg-offwhite/70 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-crimson" aria-hidden="true" />
                  <h4 className="font-slab text-sm sm:text-base font-extrabold text-navy">
                    3. Gemini AI Key (Mechanic Live VIN Parts &amp; Oil Spec Lookup)
                  </h4>
                  <SourcePill field={summary.gemini.apiKey} />
                  {summary.gemini.apiKey.hasPortalOverride && (
                    <button
                      type="button"
                      onClick={() => void handleClearSecret('geminiApiKey', 'Gemini API Key')}
                      disabled={clearingField !== null}
                      title="Clear portal-saved Gemini API Key"
                      className="p-1 text-slate-400 hover:text-crimson"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => void handleRunTest('test_gemini')}
                  disabled={testingAction !== null || !summary.gemini.configured}
                  className="inline-flex items-center gap-1.5 text-xs font-extrabold px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:border-navy text-navy disabled:opacity-50"
                >
                  {testingAction === 'test_gemini' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                  )}
                  <span>Test Gemini Key</span>
                </button>
              </div>

              <div className="relative max-w-xl">
                <input
                  id="int-gemini-key"
                  type={reveal.geminiApiKey ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={geminiApiKey}
                  onChange={(e) => setGeminiApiKey(e.target.value)}
                  placeholder={
                    summary.gemini.apiKey.configured
                      ? 'Leave blank to keep saved Gemini key, or paste a new AIza... key'
                      : 'Paste AIza... key from aistudio.google.com/apikey'
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white pl-3 pr-9 py-2 text-xs font-mono text-charcoal"
                />
                <button
                  type="button"
                  onClick={() => toggleReveal('geminiApiKey')}
                  aria-label="Toggle Gemini API key visibility"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-navy"
                >
                  {reveal.geminiApiKey ? (
                    <EyeOff className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Eye className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200">
              <p className="text-[11px] text-slate-500">
                {summary.updatedAt
                  ? `Last updated ${new Date(summary.updatedAt).toLocaleString()}${
                      summary.updatedByEmail ? ` by ${summary.updatedByEmail}` : ''
                    }`
                  : 'Leave any secret input blank to preserve its current saved value.'}
              </p>

              <button
                type="submit"
                disabled={saving || !summary.adminWriteReady}
                className="btn-enamel-red inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-extrabold text-sm text-white disabled:opacity-50"
              >
                {saving ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Save className="w-4 h-4" aria-hidden="true" />
                )}
                <span>{saving ? 'Encrypting & Saving...' : 'Save API Keys & Integrations'}</span>
              </button>
            </div>
          </form>
        )
      )}
    </div>
  );
}
