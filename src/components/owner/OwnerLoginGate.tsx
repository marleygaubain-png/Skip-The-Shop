import { useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  ArrowLeft,
  ExternalLink,
  Loader2,
  Lock,
  LogOut,
  ShieldCheck,
} from 'lucide-react';
import { isEmbeddedPreviewIframe } from '../../firebase';
import type { SiteBranding } from '../../types/booking';
import { OWNER_EMAIL } from '../../utils/constants';
import { BrandLogo } from '../BrandLogo';

interface OwnerLoginGateProps {
  user: User | null;
  authLoading?: boolean;
  authPopupFallbackNeeded?: boolean;
  siteBranding: SiteBranding;
  onSignInWithGoogle: () => Promise<void> | void;
  onSignOut: () => Promise<void> | void;
  onBackToCustomer: () => void;
}

export function OwnerLoginGate({
  user,
  authLoading = false,
  authPopupFallbackNeeded = false,
  siteBranding,
  onSignInWithGoogle,
  onSignOut,
  onBackToCustomer,
}: OwnerLoginGateProps) {
  const [busy, setBusy] = useState(false);

  const handleGoogleSignIn = async () => {
    setBusy(true);
    try {
      await onSignInWithGoogle();
    } finally {
      setBusy(false);
    }
  };

  const handleSwitchGoogleAccount = async () => {
    setBusy(true);
    try {
      await onSignOut();
      await onSignInWithGoogle();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col hero-bg text-white">
      <div className="enamel-red-stripe" />

      <header className="navy-enamel-bar">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-[76px] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
            <BrandLogo
              variant="dark-surface"
              customLogoUrl={siteBranding.logoDataUrl}
              className="h-11 w-11 sm:h-13 sm:w-13 shrink-0"
            />
            <div className="min-w-0">
              <span className="block font-slab font-extrabold text-sm sm:text-base tracking-wide text-white leading-none truncate">
                SKIP THE SHOP <span className="text-crimson-light">L.L.C.</span>
              </span>
              <span className="block font-condensed text-[11px] font-bold uppercase tracking-[0.16em] text-chrome mt-1">
                Owner &amp; Dispatch Portal
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onBackToCustomer}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-navy-light/60 hover:bg-navy-light border border-chrome-dark/40 text-xs sm:text-sm font-bold text-chrome-light hover:text-white transition-colors shrink-0"
          >
            <ArrowLeft className="w-4 h-4 text-crimson-light" aria-hidden="true" />
            <span>Back to Customer Site</span>
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-12 sm:py-16">
        <div className="w-full max-w-md card-chrome-enamel text-slate-900 rounded-2xl overflow-hidden">
          <div className="navy-enamel-bar text-white px-6 py-5 border-b-2 border-crimson flex items-center justify-between gap-3">
            <div>
              <p className="font-condensed text-[11px] font-bold uppercase tracking-[0.18em] text-crimson-light">
                Verified Google Access
              </p>
              <h1 className="font-slab text-xl sm:text-2xl font-extrabold mt-0.5">
                Owner &amp; Staff Sign-In
              </h1>
            </div>
            <div className="w-11 h-11 rounded-xl bg-navy-dark/80 border border-chrome-dark/40 flex items-center justify-center shrink-0 shadow-inner">
              <Lock className="w-5 h-5 text-crimson-light" aria-hidden="true" />
            </div>
          </div>

          <div className="p-6 sm:p-7 space-y-5">
            {authLoading ? (
              <div className="py-8 flex flex-col items-center justify-center gap-3 text-slate-600">
                <Loader2 className="w-7 h-7 animate-spin text-navy" aria-hidden="true" />
                <p className="text-sm font-bold text-navy">Verifying Owner &amp; Staff Access...</p>
              </div>
            ) : user ? (
              <div className="space-y-4">
                <div
                  role="alert"
                  className="rounded-xl bg-amber-50 border border-amber-300 p-4 flex items-start gap-3 text-xs sm:text-sm text-amber-950"
                >
                  <AlertTriangle
                    className="w-5 h-5 text-amber-700 shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <div className="space-y-1">
                    <p className="font-extrabold text-amber-950">
                      Unauthorized Google Account
                    </p>
                    <p className="text-xs text-amber-900 leading-relaxed">
                      You are signed in as <strong>{user.email}</strong>, which is a customer
                      account. Only <strong>{OWNER_EMAIL}</strong> and co-owner/staff Google emails
                      added in <strong>Payments &amp; Staff</strong> can open the Dispatch Portal.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleSwitchGoogleAccount()}
                  className="btn-enamel-red w-full inline-flex items-center justify-center gap-2 disabled:opacity-60 font-extrabold text-sm py-3.5 px-5 rounded-xl"
                >
                  {busy && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                  <span>Switch to Authorized Owner Google Account</span>
                </button>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void onSignOut()}
                    className="btn-chrome-outline inline-flex items-center justify-center gap-1.5 font-bold text-xs py-2.5 px-3 rounded-xl"
                  >
                    <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Sign Out</span>
                  </button>
                  <button
                    type="button"
                    onClick={onBackToCustomer}
                    className="btn-enamel-navy inline-flex items-center justify-center gap-1.5 font-bold text-xs py-2.5 px-3 rounded-xl"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Customer Site</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  Sign in with your authorized Owner or Staff Google Account to manage live quotes,
                  slot deposits, hourly schedule blocks, customer inquiries, and accounting
                  receipts.
                </p>

                <button
                  type="button"
                  disabled={busy}
                  data-testid="owner-google-signin-btn"
                  onClick={() => void handleGoogleSignIn()}
                  className="w-full inline-flex items-center justify-center gap-3 rounded-xl bg-navy hover:bg-navy-light disabled:opacity-60 text-white font-extrabold text-sm sm:text-base py-3.5 px-5 shadow-md transition-colors"
                >
                  {busy ? (
                    <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                  ) : (
                    <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#EA4335"
                        d="M12 10.2v3.9h5.5c-.2 1.3-1.6 3.8-5.5 3.8-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.2.8 3.9 1.5l2.7-2.6C16.9 3.2 14.7 2.2 12 2.2 6.6 2.2 2.2 6.6 2.2 12S6.6 21.8 12 21.8c6.9 0 9.6-4.8 9.6-7.3 0-.5-.1-.9-.1-1.3H12z"
                      />
                    </svg>
                  )}
                  <span>{busy ? 'Opening Google Sign-In...' : 'Sign In with Google'}</span>
                </button>

                {authPopupFallbackNeeded && isEmbeddedPreviewIframe() && (
                  <a
                    href={window.location.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-amber-50 border border-amber-300 px-4 py-2.5 text-xs font-extrabold text-amber-950 hover:bg-amber-100"
                  >
                    <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Popup blocked in preview — Open Owner Portal in Browser Tab</span>
                  </a>
                )}
              </div>
            )}

            <div className="pt-3 border-t border-slate-200 flex items-start gap-2 text-[11px] text-slate-500 leading-snug">
              <ShieldCheck
                className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span>
                Single-step Google authentication. Additional staff or co-owner Google emails can be
                added or revoked anytime under <strong>Payments &amp; Staff</strong>.
              </span>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
