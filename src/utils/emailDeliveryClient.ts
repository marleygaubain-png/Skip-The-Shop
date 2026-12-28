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
  firebaseIdToken?: string
): Promise<EmailServiceStatus> {
  if (!firebaseIdToken) {
    return { checked: true, configured: false, provider: null };
  }
  try {
    const res = await fetch('/api/send-email', {
      method: 'GET',
      cache: 'no-store',
      headers: {
        Authorization: `Bearer ${firebaseIdToken}`,
        'X-Firebase-Id-Token': firebaseIdToken,
      },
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
      error: 'No email address is saved on this record.',
    };
  }
  if (!params.firebaseIdToken) {
    return {
      sent: false,
      configured: false,
      provider: null,
      error: 'Owner session expired. Please sign in with your Owner Google Account to send emails.',
    };
  }

  try {
    const res = await fetch('/api/send-email', {
      method: 'POST',
      cache: 'no-store',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${params.firebaseIdToken}`,
        'X-Firebase-Id-Token': params.firebaseIdToken,
      },
      body: JSON.stringify({
        to: cleanTo,
        subject: params.subject,
        html: params.html,
        plainText: params.plainText,
        firebaseIdToken: params.firebaseIdToken,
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
