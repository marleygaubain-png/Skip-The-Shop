import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Eye,
  EyeOff,
  Lock,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import type { SiteBranding } from '../../types/booking';
import { BrandLogo } from '../BrandLogo';

export interface OwnerAuthSession {
  token: string;
  username: string;
  roleTitle: string;
  configSource: 'env' | 'authorized';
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
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const trimmedUser = username.trim();
    const trimmedPass = password.trim();

    if (!trimmedUser || !trimmedPass) {
      setErrorMessage('Please enter both your Owner Login and Password.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/owner-auth', {
        method: 'POST',
        cache: 'no-store',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          action: 'login',
          username: trimmedUser,
          password: trimmedPass,
        }),
      });

      const data = (await res.json()) as {
        authenticated?: boolean;
        token?: string;
        username?: string;
        roleTitle?: string;
        configSource?: 'env' | 'authorized';
        error?: string;
      };

      if (!res.ok) {
        setErrorMessage(data.error || 'Invalid Owner Login or Password.');
        return;
      }

      if (!data.authenticated || !data.token || !data.username) {
        setErrorMessage('Authentication response was incomplete. Please try again.');
        return;
      }

      // Clear local form secrets before handing session token into React memory
      setPassword('');
      onAuthenticated({
        token: data.token,
        username: data.username,
        roleTitle: data.roleTitle || 'Authorized Staff',
        configSource: data.configSource === 'env' ? 'env' : 'authorized',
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
                Restricted Access
              </p>
              <h1 className="font-slab text-xl sm:text-2xl font-extrabold mt-0.5">
                Owner Portal Sign-In
              </h1>
            </div>
            <div className="w-11 h-11 rounded-xl bg-charcoal border border-charcoal-border flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5 text-crimson-light" aria-hidden="true" />
            </div>
          </div>

          <div className="p-6 sm:p-7">
            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Sign in with your authorized Owner &amp; Operator or Website Maintenance credentials
                to access dispatch, quotes, hourly schedule blocks, and loyalty controls.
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
                  placeholder="Enter authorized username"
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
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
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

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 bg-crimson hover:bg-crimson-dark disabled:opacity-60 text-white font-extrabold text-sm sm:text-base py-3 px-5 rounded-xl shadow-md transition-colors mt-2"
              >
                <UserCheck className="w-4 h-4" aria-hidden="true" />
                <span>{submitting ? 'Signing In...' : 'Sign In to Owner Portal'}</span>
              </button>

              <div className="pt-3 border-t border-slate-200 flex items-start gap-2 text-[11px] text-slate-500 leading-snug">
                <ShieldCheck
                  className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <span>
                  Authorized accounts only. Verified on the server — session stays active only in
                  this tab until you lock the portal or close the window.
                </span>
              </div>
            </form>
          </div>
        </div>
      </main>
    </div>
  );
}
