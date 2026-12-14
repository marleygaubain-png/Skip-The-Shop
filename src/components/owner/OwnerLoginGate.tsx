import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import type { SiteBranding } from '../../types/booking';
import { BrandLogo } from '../BrandLogo';

export interface OwnerAuthSession {
  token: string;
  username: string;
  configSource: 'env' | 'claimed';
}

interface OwnerLoginGateProps {
  siteBranding: SiteBranding;
  onAuthenticated: (session: OwnerAuthSession) => void;
  onBackToCustomer: () => void;
}

export function OwnerLoginGate({
  siteBranding,
  onAuthenticated,
  onBackToCustomer,
}: OwnerLoginGateProps) {
  const [statusLoading, setStatusLoading] = useState(true);
  const [configured, setConfigured] = useState<boolean>(true);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const checkStatus = async () => {
      setStatusLoading(true);
      setErrorMessage(null);
      try {
        const res = await fetch('/api/owner-auth', {
          method: 'GET',
          cache: 'no-store',
        });
        if (!res.ok) {
          throw new Error('Unable to reach owner authentication service.');
        }
        const data = (await res.json()) as { configured?: boolean };
        if (active) {
          setConfigured(Boolean(data.configured));
        }
      } catch (err) {
        if (active) {
          setErrorMessage(
            err instanceof Error
              ? err.message
              : 'Could not verify Owner Portal sign-in status. Please retry.'
          );
        }
      } finally {
        if (active) {
          setStatusLoading(false);
        }
      }
    };
    void checkStatus();
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const trimmedUser = username.trim();
    const trimmedPass = password.trim();

    if (!trimmedUser || !trimmedPass) {
      setErrorMessage('Please enter both your Owner Login and Password.');
      return;
    }

    if (!configured && trimmedPass !== confirmPassword.trim()) {
      setErrorMessage('Passwords do not match. Please re-enter to confirm.');
      return;
    }

    setSubmitting(true);
    try {
      const action = configured ? 'login' : 'setup';
      const res = await fetch('/api/owner-auth', {
        method: 'POST',
        cache: 'no-store',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          action,
          username: trimmedUser,
          password: trimmedPass,
        }),
      });

      const data = (await res.json()) as {
        authenticated?: boolean;
        token?: string;
        username?: string;
        configSource?: 'env' | 'claimed';
        configured?: boolean;
        error?: string;
      };

      if (!res.ok) {
        if (res.status === 412 && data.configured === false) {
          setConfigured(false);
        }
        if (res.status === 409) {
          setConfigured(true);
        }
        setErrorMessage(data.error || 'Sign-in failed. Please check your credentials.');
        return;
      }

      if (!data.authenticated || !data.token || !data.username) {
        setErrorMessage('Authentication response was incomplete. Please try again.');
        return;
      }

      // Clear local form secrets before handing session token into React memory
      setPassword('');
      setConfirmPassword('');
      onAuthenticated({
        token: data.token,
        username: data.username,
        configSource: data.configSource === 'env' ? 'env' : 'claimed',
      });
    } catch {
      setErrorMessage('Network error while contacting Owner Portal sign-in. Please retry.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-charcoal text-white">
      {/* Signature crimson top racing stripe matching customer site */}
      <div className="h-1 bg-gradient-to-r from-crimson via-crimson-light to-crimson" />

      {/* Top Charcoal Bar */}
      <header className="border-b border-charcoal-border bg-charcoal/95">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-[70px] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <BrandLogo
              variant="dark-surface"
              customLogoUrl={siteBranding.logoDataUrl}
              className="h-9 w-9 sm:h-10 sm:w-10 shrink-0"
            />
            <div className="min-w-0">
              <span className="block font-slab font-extrabold text-sm sm:text-base tracking-wide text-white leading-none truncate">
                SKIP THE SHOP <span className="text-crimson-light">L.L.C.</span>
              </span>
              <span className="block text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400 mt-1">
                Owner &amp; Dispatch Portal
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onBackToCustomer}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-charcoal-surface hover:bg-slate-800 border border-charcoal-border text-xs sm:text-sm font-bold text-slate-200 hover:text-white transition-colors shrink-0"
          >
            <ArrowLeft className="w-4 h-4 text-crimson-light" aria-hidden="true" />
            <span>Back to Customer Site</span>
          </button>
        </div>
      </header>

      {/* Main Centered Login Card */}
      <main className="flex-1 flex items-center justify-center px-4 py-12 sm:py-16">
        <div className="w-full max-w-md bg-white text-slate-900 rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
          {/* Card Header */}
          <div className="bg-charcoal-surface text-white px-6 py-5 border-b-2 border-crimson flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-crimson-light">
                {configured ? 'Restricted Access' : 'First-Time Portal Setup'}
              </p>
              <h1 className="font-slab text-xl sm:text-2xl font-extrabold mt-0.5">
                {configured ? 'Owner Portal Sign-In' : 'Set Owner Portal Login'}
              </h1>
            </div>
            <div className="w-11 h-11 rounded-xl bg-charcoal border border-charcoal-border flex items-center justify-center shrink-0">
              {configured ? (
                <Lock className="w-5 h-5 text-crimson-light" aria-hidden="true" />
              ) : (
                <KeyRound className="w-5 h-5 text-crimson-light" aria-hidden="true" />
              )}
            </div>
          </div>

          <div className="p-6 sm:p-7">
            {statusLoading ? (
              <div className="py-10 text-center space-y-3">
                <div className="w-9 h-9 border-2 border-charcoal border-t-crimson rounded-full animate-spin mx-auto" />
                <p className="text-sm font-semibold text-slate-600">
                  Verifying Owner Portal security...
                </p>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  {configured
                    ? 'Enter your authorized Owner Login and Password to unlock dispatch, quotes, hourly schedule blocks, and loyalty controls.'
                    : 'Create your Owner Login and Password to lock the Owner Portal immediately. Once saved, setup closes automatically.'}
                </p>

                {errorMessage && (
                  <div
                    role="alert"
                    className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-3 flex items-start gap-2.5 text-xs sm:text-sm text-red-900 font-semibold"
                  >
                    <AlertCircle className="w-4 h-4 text-crimson shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{errorMessage}</span>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="owner-login-username"
                    className="block text-xs font-extrabold uppercase tracking-wide text-slate-700 mb-1.5"
                  >
                    Owner Login
                  </label>
                  <input
                    id="owner-login-username"
                    name="username"
                    type="text"
                    autoComplete="username"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Enter owner username"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-charcoal focus:border-crimson focus:ring-2 focus:ring-crimson/20 outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="owner-login-password"
                    className="block text-xs font-extrabold uppercase tracking-wide text-slate-700 mb-1.5"
                  >
                    Password
                  </label>
                  <div className="relative">
                    <input
                      id="owner-login-password"
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete={configured ? 'current-password' : 'new-password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter owner password"
                      className="w-full rounded-xl border border-slate-300 bg-white pl-3.5 pr-11 py-2.5 text-sm font-semibold text-charcoal focus:border-crimson focus:ring-2 focus:ring-crimson/20 outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-500 hover:text-charcoal"
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <Eye className="w-4 h-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>

                {!configured && (
                  <div>
                    <label
                      htmlFor="owner-login-confirm"
                      className="block text-xs font-extrabold uppercase tracking-wide text-slate-700 mb-1.5"
                    >
                      Confirm Password
                    </label>
                    <input
                      id="owner-login-confirm"
                      name="confirmPassword"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter password"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-charcoal focus:border-crimson focus:ring-2 focus:ring-crimson/20 outline-none"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full inline-flex items-center justify-center gap-2 bg-crimson hover:bg-crimson-dark disabled:opacity-60 text-white font-extrabold text-sm sm:text-base py-3 px-5 rounded-xl shadow-md transition-colors mt-2"
                >
                  <UserCheck className="w-4 h-4" aria-hidden="true" />
                  <span>
                    {submitting
                      ? configured
                        ? 'Signing In...'
                        : 'Saving Owner Access...'
                      : configured
                        ? 'Sign In to Owner Portal'
                        : 'Save & Unlock Owner Portal'}
                  </span>
                </button>

                <div className="pt-3 border-t border-slate-200 flex items-start gap-2 text-[11px] text-slate-500 leading-snug">
                  <ShieldCheck
                    className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <span>
                    Verified on the server. Session stays active only in this tab until you lock
                    the portal or close the window.
                  </span>
                </div>
              </form>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
