export interface FormattedAuthError {
  code: string;
  message: string;
  tone: 'error' | 'info';
  durationMs: number;
  unauthorizedHost?: string;
}

export function extractAuthErrorCode(error: unknown): string {
  if (error && typeof error === 'object' && 'code' in error) {
    const code = (error as { code?: unknown }).code;
    if (typeof code === 'string' && code.trim()) {
      return code.trim();
    }
  }
  if (error instanceof Error) {
    const match = error.message.match(/auth\/[a-z0-9-]+/i);
    if (match) return match[0].toLowerCase();
  }
  return 'auth/unknown';
}

export function formatGoogleAuthError(
  error: unknown,
  hostname?: string
): FormattedAuthError {
  const code = extractAuthErrorCode(error);
  const host = (hostname || '').trim();

  switch (code) {
    case 'auth/unauthorized-domain':
      return {
        code,
        message: host
          ? `Domain "${host}" is not authorized for Google Sign-In yet. Add "${host}" in Firebase Console → Authentication → Settings → Authorized domains.`
          : 'This domain is not authorized for Google Sign-In yet. Add your site domain in Firebase Console → Authentication → Settings → Authorized domains.',
        tone: 'error',
        durationMs: 12000,
        unauthorizedHost: host || undefined,
      };
    case 'auth/popup-blocked':
      return {
        code,
        message:
          'Your browser blocked the Google Sign-In popup. Please allow popups for this site and click Sign in with Google again.',
        tone: 'error',
        durationMs: 7000,
      };
    case 'auth/popup-closed-by-user':
      return {
        code,
        message: 'Google Sign-In was closed before completing. Click Sign in with Google to try again.',
        tone: 'info',
        durationMs: 4500,
      };
    case 'auth/cancelled-popup-request':
      return {
        code,
        message: 'A Google Sign-In window is already open—please complete it or try again.',
        tone: 'info',
        durationMs: 4500,
      };
    case 'auth/network-request-failed':
      return {
        code,
        message: 'Network error contacting Google Sign-In. Please check your connection and try again.',
        tone: 'error',
        durationMs: 6000,
      };
    case 'auth/operation-not-allowed':
      return {
        code,
        message:
          'Google Sign-In is currently disabled in Firebase Authentication settings for this project.',
        tone: 'error',
        durationMs: 8000,
      };
    case 'auth/internal-error':
      return {
        code,
        message:
          'Google Sign-In encountered a browser or configuration error. Please allow third-party cookies/popups or try opening the site in a standard browser tab.',
        tone: 'error',
        durationMs: 7500,
      };
    default: {
      const rawMsg =
        error instanceof Error && error.message
          ? error.message
          : `Google Sign-In failed (${code}).`;
      return {
        code,
        message: `Google Sign-In failed (${code}): ${rawMsg}`,
        tone: 'error',
        durationMs: 7500,
      };
    }
  }
}

export function formatEmailAuthError(error: unknown): FormattedAuthError {
  const code = extractAuthErrorCode(error);

  switch (code) {
    case 'auth/email-already-in-use':
      return {
        code,
        message:
          'An account with this email already exists. Switch to Sign In or use Forgot Password.',
        tone: 'error',
        durationMs: 6500,
      };
    case 'auth/invalid-email':
      return {
        code,
        message: 'Please enter a valid email address.',
        tone: 'error',
        durationMs: 5000,
      };
    case 'auth/weak-password':
      return {
        code,
        message: 'Please choose a password with at least 6 characters.',
        tone: 'error',
        durationMs: 5500,
      };
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return {
        code,
        message: 'Incorrect email or password. Please try again or click Forgot Password.',
        tone: 'error',
        durationMs: 6000,
      };
    case 'auth/too-many-requests':
      return {
        code,
        message: 'Too many sign-in attempts. Please wait a few minutes and try again.',
        tone: 'error',
        durationMs: 7000,
      };
    case 'auth/operation-not-allowed':
      return {
        code,
        message:
          'Email/Password sign-in is not enabled yet in Firebase Authentication. Enable the Email/Password provider in Firebase Console → Authentication → Sign-in method.',
        tone: 'error',
        durationMs: 11000,
      };
    case 'auth/account-deactivated':
      return {
        code,
        message:
          'This account has been deactivated and removed from Driveway Rewards. Switch to Create Account if you would like to sign up again.',
        tone: 'error',
        durationMs: 8000,
      };
    case 'auth/re-signup-password-mismatch':
      return {
        code,
        message:
          'This email was previously registered. Enter your previous password to re-register, or click Forgot Password to reset it first.',
        tone: 'error',
        durationMs: 8000,
      };
    case 'auth/network-request-failed':
      return {
        code,
        message: 'Network error contacting authentication server. Please check your connection.',
        tone: 'error',
        durationMs: 6000,
      };
    default: {
      const rawMsg =
        error instanceof Error && error.message
          ? error.message
          : `Authentication failed (${code}).`;
      return {
        code,
        message: rawMsg,
        tone: 'error',
        durationMs: 6500,
      };
    }
  }
}
