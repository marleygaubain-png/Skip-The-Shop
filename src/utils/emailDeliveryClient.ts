export interface EmailServiceStatus {
  checked: boolean;
  configured: boolean;
  provider: 'resend' | 'smtp' | null;
}

export interface SendCustomerEmailResult {
  sent: boolean;
  configured: boolean;
  provider: 'resend' | 'smtp' | null;
  status?: number;
  error?: string;
}

export async function fetchEmailServiceStatus(
  ownerAuthToken: string,
  firebaseIdToken?: string
): Promise<EmailServiceStatus> {
  if (!ownerAuthToken && !firebaseIdToken) {
    return { checked: true, configured: false, provider: null };
  }
  const headers: Record<string, string> = {};
  if (ownerAuthToken) {
    headers.Authorization = `Bearer ${ownerAuthToken}`;
  } else if (firebaseIdToken) {
    headers.Authorization = `Bearer ${firebaseIdToken}`;
  }
  if (firebaseIdToken) {
    headers['X-Firebase-Id-Token'] = firebaseIdToken;
  }
  try {
    const res = await fetch('/api/send-email', {
      method: 'GET',
      cache: 'no-store',
      headers,
    });
    if (!res.ok) {
      return { checked: true, configured: false, provider: null };
    }
    const data = (await res.json()) as {
      configured?: boolean;
      provider?: 'resend' | 'smtp' | null;
    };
    return {
      checked: true,
      configured: Boolean(data.configured),
      provider: data.provider ?? null,
    };
  } catch {
    return { checked: true, configured: false, provider: null };
  }
}

export async function sendCustomerEmailViaApi(params: {
  ownerAuthToken: string;
  firebaseIdToken?: string;
  to: string;
  subject: string;
  html: string;
  plainText: string;
}): Promise<SendCustomerEmailResult> {
  const cleanTo = params.to.trim();
  if (!cleanTo) {
    return {
      sent: false,
      configured: true,
      provider: null,
      error: 'No email address is saved on this booking.',
    };
  }
  if (!params.ownerAuthToken && !params.firebaseIdToken) {
    return {
      sent: false,
      configured: false,
      provider: null,
      error: 'Owner session expired. Please sign in with your Owner Google Account to send emails.',
    };
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (params.ownerAuthToken) {
    headers.Authorization = `Bearer ${params.ownerAuthToken}`;
  } else if (params.firebaseIdToken) {
    headers.Authorization = `Bearer ${params.firebaseIdToken}`;
  }
  if (params.firebaseIdToken) {
    headers['X-Firebase-Id-Token'] = params.firebaseIdToken;
  }

  try {
    const res = await fetch('/api/send-email', {
      method: 'POST',
      cache: 'no-store',
      headers,
      body: JSON.stringify({
        to: cleanTo,
        subject: params.subject,
        html: params.html,
        plainText: params.plainText,
        firebaseIdToken: params.firebaseIdToken || undefined,
      }),
    });

    const data = (await res.json().catch(() => ({}))) as {
      sent?: boolean;
      configured?: boolean;
      provider?: 'resend' | 'smtp' | null;
      error?: string;
    };

    if (res.ok && data.sent) {
      return {
        sent: true,
        configured: true,
        provider: data.provider ?? null,
        status: res.status,
      };
    }

    return {
      sent: false,
      configured: data.configured ?? res.status !== 503,
      provider: data.provider ?? null,
      status: res.status,
      error: data.error || `Could not send email (HTTP ${res.status}).`,
    };
  } catch (err) {
    return {
      sent: false,
      configured: true,
      provider: null,
      error:
        err instanceof Error && err.message
          ? err.message
          : 'Network error while reaching the email delivery server.',
    };
  }
}
