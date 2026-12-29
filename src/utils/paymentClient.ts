import type { BookingAlertEventType } from '../../api/notify-booking';
import type { RemovableQuoteServiceKey } from './bookingLogic';

export interface StripeCheckoutClientStatus {
  checked: boolean;
  configured: boolean;
  mode: 'live' | 'test' | 'unconfigured';
  webhookConfigured: boolean;
  adminWriteReady: boolean;
}

export async function fetchStripeCheckoutStatus(): Promise<StripeCheckoutClientStatus> {
  try {
    const res = await fetch('/api/stripe-checkout', {
      method: 'GET',
      cache: 'no-store',
    });
    if (!res.ok) {
      return {
        checked: true,
        configured: false,
        mode: 'unconfigured',
        webhookConfigured: false,
        adminWriteReady: false,
      };
    }
    const data = (await res.json()) as {
      configured?: boolean;
      mode?: 'live' | 'test' | 'unconfigured';
      webhookConfigured?: boolean;
      adminWriteReady?: boolean;
    };
    return {
      checked: true,
      configured: Boolean(data.configured),
      mode: data.mode || 'unconfigured',
      webhookConfigured: Boolean(data.webhookConfigured),
      adminWriteReady: Boolean(data.adminWriteReady),
    };
  } catch {
    return {
      checked: true,
      configured: false,
      mode: 'unconfigured',
      webhookConfigured: false,
      adminWriteReady: false,
    };
  }
}

export async function startStripeDepositCheckout(params: {
  firebaseIdToken: string;
  appointmentId: string;
  removedServices?: RemovableQuoteServiceKey[];
}): Promise<{
  ok: boolean;
  url?: string;
  sessionId?: string;
  depositAmount?: number;
  error?: string;
}> {
  try {
    const res = await fetch('/api/stripe-checkout', {
      method: 'POST',
      cache: 'no-store',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${params.firebaseIdToken}`,
      },
      body: JSON.stringify({
        appointmentId: params.appointmentId,
        removedServices: params.removedServices || [],
      }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      url?: string;
      sessionId?: string;
      depositAmount?: number;
      error?: string;
    };
    if (!res.ok || !data.url) {
      return {
        ok: false,
        error: data.error || `Unable to launch Stripe Checkout (HTTP ${res.status}).`,
      };
    }
    return {
      ok: true,
      url: data.url,
      sessionId: data.sessionId,
      depositAmount: data.depositAmount,
    };
  } catch {
    return {
      ok: false,
      error: 'Network error while connecting to Stripe Checkout. Please try again.',
    };
  }
}

export async function verifyStripeDepositReturn(params: {
  sessionId: string;
  appointmentId?: string;
  firebaseIdToken?: string;
}): Promise<{
  ok: boolean;
  paid: boolean;
  confirmed: boolean;
  appointmentId?: string;
  appointmentCode?: string;
  depositPaidAmount?: number;
  remainingBalance?: number;
  error?: string;
}> {
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (params.firebaseIdToken) {
      headers.Authorization = `Bearer ${params.firebaseIdToken}`;
    }
    const res = await fetch('/api/stripe-verify', {
      method: 'POST',
      cache: 'no-store',
      headers,
      body: JSON.stringify({
        sessionId: params.sessionId,
        appointmentId: params.appointmentId,
      }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      paid?: boolean;
      confirmed?: boolean;
      appointmentId?: string;
      appointmentCode?: string;
      depositPaidAmount?: number;
      remainingBalance?: number;
      error?: string;
    };
    return {
      ok: res.ok && Boolean(data.confirmed),
      paid: Boolean(data.paid),
      confirmed: Boolean(data.confirmed),
      appointmentId: data.appointmentId,
      appointmentCode: data.appointmentCode,
      depositPaidAmount: data.depositPaidAmount,
      remainingBalance: data.remainingBalance,
      error: data.error,
    };
  } catch {
    return {
      ok: false,
      paid: false,
      confirmed: false,
      error: 'Network error while verifying your Stripe deposit.',
    };
  }
}

export async function sendBookingLifecycleNotification(params: {
  event: BookingAlertEventType;
  appointmentId?: string;
  messageId?: string;
  name?: string;
  email?: string;
  topic?: string;
  vehicle?: string;
  message?: string;
  firebaseIdToken?: string;
}): Promise<void> {
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (params.firebaseIdToken) {
      headers.Authorization = `Bearer ${params.firebaseIdToken}`;
    }
    await fetch('/api/notify-booking', {
      method: 'POST',
      cache: 'no-store',
      headers,
      body: JSON.stringify({
        event: params.event,
        appointmentId: params.appointmentId,
        messageId: params.messageId,
        name: params.name,
        email: params.email,
        topic: params.topic,
        vehicle: params.vehicle,
        message: params.message,
      }),
    });
  } catch {
    // Non-blocking background notification
  }
}

export type IntegrationKeySource = 'portal' | 'env' | 'none';

export interface MaskedSecretFieldSummary {
  configured: boolean;
  source: IntegrationKeySource;
  masked: string;
  hasPortalOverride: boolean;
  hasEnvFallback: boolean;
  decryptionError?: boolean;
}

export interface OwnerIntegrationsClientSummary {
  adminWriteReady: boolean;
  encryptionMode: 'aes-256-gcm' | 'firestore-iam-only';
  updatedAt: number | null;
  updatedByEmail: string;
  stripe: {
    configured: boolean;
    mode: 'live' | 'test' | 'unconfigured';
    secretKey: MaskedSecretFieldSummary;
    webhookSecret: MaskedSecretFieldSummary;
  };
  email: {
    configured: boolean;
    activeProvider: 'resend' | 'smtp' | null;
    resendApiKey: MaskedSecretFieldSummary;
    emailFrom: string;
    emailFromSource: IntegrationKeySource;
    emailReplyTo: string;
    emailReplyToSource: IntegrationKeySource;
    smtpHost: string;
    smtpHostSource: IntegrationKeySource;
    smtpPort: string;
    smtpPortSource: IntegrationKeySource;
    smtpUser: string;
    smtpUserSource: IntegrationKeySource;
    smtpPass: MaskedSecretFieldSummary;
  };
  gemini: {
    configured: boolean;
    apiKey: MaskedSecretFieldSummary;
  };
}

export type OwnerIntegrationFieldKey =
  | 'stripeSecretKey'
  | 'stripeWebhookSecret'
  | 'resendApiKey'
  | 'emailFrom'
  | 'emailReplyTo'
  | 'smtpHost'
  | 'smtpPort'
  | 'smtpUser'
  | 'smtpPass'
  | 'geminiApiKey';

export async function fetchOwnerIntegrations(
  firebaseIdToken: string
): Promise<{ ok: true; summary: OwnerIntegrationsClientSummary } | { ok: false; error: string }> {
  try {
    const res = await fetch('/api/owner-integrations', {
      method: 'GET',
      cache: 'no-store',
      headers: {
        Authorization: `Bearer ${firebaseIdToken}`,
      },
    });
    const data = (await res.json().catch(() => ({}))) as OwnerIntegrationsClientSummary & {
      error?: string;
    };
    if (!res.ok) {
      return {
        ok: false,
        error: data.error || `Could not load API keys status (HTTP ${res.status}).`,
      };
    }
    return { ok: true, summary: data };
  } catch {
    return {
      ok: false,
      error: 'Network error while loading API keys & integrations status.',
    };
  }
}

export async function saveOwnerIntegrations(params: {
  firebaseIdToken: string;
  updates: Partial<Record<OwnerIntegrationFieldKey, string>>;
  clearFields?: OwnerIntegrationFieldKey[];
}): Promise<{ ok: true; summary: OwnerIntegrationsClientSummary } | { ok: false; error: string }> {
  try {
    const res = await fetch('/api/owner-integrations', {
      method: 'POST',
      cache: 'no-store',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${params.firebaseIdToken}`,
      },
      body: JSON.stringify({
        action: 'save',
        updates: params.updates,
        clearFields: params.clearFields || [],
      }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      summary?: OwnerIntegrationsClientSummary;
      error?: string;
    };
    if (!res.ok || !data.ok || !data.summary) {
      return {
        ok: false,
        error: data.error || `Could not save API keys (HTTP ${res.status}).`,
      };
    }
    return { ok: true, summary: data.summary };
  } catch {
    return {
      ok: false,
      error: 'Network error while saving API keys.',
    };
  }
}

export async function testOwnerIntegration(params: {
  firebaseIdToken: string;
  action: 'test_stripe' | 'test_email' | 'test_gemini';
}): Promise<{ ok: boolean; message?: string; error?: string }> {
  try {
    const res = await fetch('/api/owner-integrations', {
      method: 'POST',
      cache: 'no-store',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${params.firebaseIdToken}`,
      },
      body: JSON.stringify({ action: params.action }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      message?: string;
      error?: string;
    };
    return {
      ok: Boolean(res.ok && data.ok),
      message: data.message,
      error: data.error || (!res.ok ? `Connection test failed (HTTP ${res.status}).` : undefined),
    };
  } catch {
    return {
      ok: false,
      error: 'Network error while running connection test.',
    };
  }
}
