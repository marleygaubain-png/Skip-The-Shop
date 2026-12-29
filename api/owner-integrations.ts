import {
  extractBearerJwt,
  isAuthorizedAdminCaller,
  verifyCallerFirebaseIdToken,
} from '../src/server/firebaseAdmin.ts';
import {
  buildMaskedIntegrationsSummary,
  loadPortalIntegrationsFromFirestore,
  PLAIN_FIELDS,
  resolveEffectiveServerEnv,
  savePortalIntegrationsToFirestore,
  SECRET_FIELDS,
  type AnyIntegrationField,
} from '../src/server/integrationsStore.ts';
import { getStripeConfig } from '../src/server/stripeApi.ts';
import { deliverServerEmail, type SendEmailTransports } from './send-email.ts';

export interface OwnerIntegrationsExecutionResult {
  status: number;
  body: Record<string, unknown>;
}

const ALLOWED_FIELDS = new Set<AnyIntegrationField>([...SECRET_FIELDS, ...PLAIN_FIELDS]);

async function authorizeOwnerRequest(params: {
  authorizationHeader?: string | string[];
  firebaseIdTokenHeader?: string | string[];
  bodyToken?: unknown;
  env?: Record<string, string | undefined>;
}) {
  const env = params.env ?? process.env;
  const idToken = extractBearerJwt(
    params.authorizationHeader,
    params.firebaseIdTokenHeader,
    params.bodyToken
  );
  const caller = await verifyCallerFirebaseIdToken({ idToken, env });
  if (!caller.valid || !caller.emailVerified) {
    return {
      authorized: false as const,
      status: 401,
      error: 'Verified Owner Google Sign-In is required.',
    };
  }
  const isAdmin = await isAuthorizedAdminCaller({ caller, idToken, env });
  if (!isAdmin) {
    return {
      authorized: false as const,
      status: 403,
      error: 'Only authorized owners/staff can manage API keys & integrations.',
    };
  }
  return { authorized: true as const, caller };
}

export async function executeOwnerIntegrationsGet(params: {
  authorizationHeader?: string | string[];
  firebaseIdTokenHeader?: string | string[];
  env?: Record<string, string | undefined>;
}): Promise<OwnerIntegrationsExecutionResult> {
  const env = params.env ?? process.env;
  const authResult = await authorizeOwnerRequest({
    authorizationHeader: params.authorizationHeader,
    firebaseIdTokenHeader: params.firebaseIdTokenHeader,
    env,
  });
  if (!authResult.authorized) {
    return { status: authResult.status, body: { error: authResult.error } };
  }

  const loaded = await loadPortalIntegrationsFromFirestore({ env, forceRefresh: true });
  const summary = buildMaskedIntegrationsSummary({
    baseEnv: env,
    portalValues: loaded.values,
    decryptionErrors: loaded.decryptionErrors,
    updatedAt: loaded.updatedAt,
    updatedByEmail: loaded.updatedByEmail,
  });

  return {
    status: 200,
    body: summary as unknown as Record<string, unknown>,
  };
}

export async function executeOwnerIntegrationsPost(params: {
  body: unknown;
  authorizationHeader?: string | string[];
  firebaseIdTokenHeader?: string | string[];
  env?: Record<string, string | undefined>;
  fetchFn?: typeof fetch;
  transports?: SendEmailTransports;
}): Promise<OwnerIntegrationsExecutionResult> {
  const env = params.env ?? process.env;
  const bodyObj =
    params.body && typeof params.body === 'object' && !Array.isArray(params.body)
      ? (params.body as Record<string, unknown>)
      : {};

  const authResult = await authorizeOwnerRequest({
    authorizationHeader: params.authorizationHeader,
    firebaseIdTokenHeader: params.firebaseIdTokenHeader,
    bodyToken: bodyObj.firebaseIdToken,
    env,
  });
  if (!authResult.authorized) {
    return { status: authResult.status, body: { error: authResult.error } };
  }

  const action = typeof bodyObj.action === 'string' ? bodyObj.action.trim() : 'save';
  const fetchImpl = params.fetchFn ?? fetch;

  // 1. Test Stripe Secret Key Connection
  if (action === 'test_stripe') {
    const effectiveEnv = await resolveEffectiveServerEnv(env, { forcePortalLookup: true });
    const stripeCfg = getStripeConfig(effectiveEnv);
    if (!stripeCfg.configured) {
      return {
        status: 400,
        body: { ok: false, error: 'Save a Stripe Secret Key first before testing Stripe.' },
      };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);
    try {
      const res = await fetchImpl('https://api.stripe.com/v1/account', {
        method: 'GET',
        signal: controller.signal,
        headers: {
          Authorization: `Bearer ${stripeCfg.secretKey}`,
          Accept: 'application/json',
        },
      });
      const data = (await res.json().catch(() => ({}))) as {
        id?: string;
        business_profile?: { name?: string };
        settings?: { dashboard?: { display_name?: string } };
        charges_enabled?: boolean;
        error?: { message?: string };
      };
      if (!res.ok) {
        return {
          status: 400,
          body: {
            ok: false,
            error:
              data?.error?.message ||
              `Stripe rejected this key (HTTP ${res.status}). Check that you pasted the full sk_live_ or sk_test_ key.`,
          },
        };
      }
      const accountName =
        data.business_profile?.name ||
        data.settings?.dashboard?.display_name ||
        data.id ||
        'Stripe Account';
      return {
        status: 200,
        body: {
          ok: true,
          mode: stripeCfg.mode,
          accountName,
          chargesEnabled: Boolean(data.charges_enabled),
          message: `Connected to ${accountName} (${stripeCfg.mode.toUpperCase()} mode${
            data.charges_enabled ? ' — charges enabled' : ' — finish Stripe onboarding to enable live charges'
          }).`,
        },
      };
    } catch {
      return {
        status: 502,
        body: { ok: false, error: 'Could not reach Stripe API right now. Please try again.' },
      };
    } finally {
      clearTimeout(timer);
    }
  }

  // 2. Send Live Test Email to the Signed-In Owner
  if (action === 'test_email') {
    const effectiveEnv = await resolveEffectiveServerEnv(env, { forcePortalLookup: true });
    const delivered = await deliverServerEmail({
      to: authResult.caller.email,
      subject: 'Skip The Shop — Test Email Delivery Confirmed',
      html: `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;padding:24px;background:#f8fafc;color:#0f172a;">
        <div style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #cbd5e1;border-top:5px solid #c8102e;border-radius:12px;padding:22px;">
          <h2 style="margin:0 0 8px 0;color:#13294b;">Automatic Email Delivery is Live!</h2>
          <p style="margin:0;font-size:14px;line-height:1.5;">Your Skip The Shop Owner Portal email credentials verified successfully. Quote emails, deposit receipts, and dispatch alerts are ready to send automatically.</p>
        </div>
      </div>`,
      plainText:
        'Skip The Shop — Your Owner Portal email credentials verified successfully. Quote emails, deposit receipts, and dispatch alerts are ready to send automatically.',
      env: effectiveEnv,
      transports: params.transports,
    });

    if (!delivered.configured || !delivered.sent) {
      return {
        status: delivered.configured ? 502 : 400,
        body: {
          ok: false,
          error: delivered.error || 'Could not send test email.',
        },
      };
    }

    return {
      status: 200,
      body: {
        ok: true,
        provider: delivered.provider,
        recipient: authResult.caller.email,
        message: `Test email sent to ${authResult.caller.email} via ${(delivered.provider || '').toUpperCase()}!`,
      },
    };
  }

  // 3. Test Gemini API Key for VIN Parts Lookup
  if (action === 'test_gemini') {
    const effectiveEnv = await resolveEffectiveServerEnv(env, { forcePortalLookup: true });
    const geminiKey = (effectiveEnv.GEMINI_API_KEY || '').trim();
    if (!geminiKey) {
      return {
        status: 400,
        body: { ok: false, error: 'Save a Gemini API Key first before testing VIN AI lookup.' },
      };
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);
    try {
      const res = await fetchImpl(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash?key=${encodeURIComponent(
          geminiKey
        )}`,
        { method: 'GET', signal: controller.signal }
      );
      const data = (await res.json().catch(() => ({}))) as {
        name?: string;
        error?: { message?: string };
      };
      if (!res.ok) {
        return {
          status: 400,
          body: {
            ok: false,
            error:
              data?.error?.message ||
              `Google AI rejected this Gemini API key (HTTP ${res.status}).`,
          },
        };
      }
      return {
        status: 200,
        body: {
          ok: true,
          message: 'Gemini API key is active and ready for live VIN parts & oil spec lookups!',
        },
      };
    } catch {
      return {
        status: 502,
        body: { ok: false, error: 'Could not reach Google Gemini API right now.' },
      };
    } finally {
      clearTimeout(timer);
    }
  }

  // 4. Default Action: Save / Clear Portal-Managed API Keys
  if (action !== 'save') {
    return { status: 400, body: { error: `Unsupported action: ${action}` } };
  }

  const rawUpdates =
    bodyObj.updates && typeof bodyObj.updates === 'object' && !Array.isArray(bodyObj.updates)
      ? (bodyObj.updates as Record<string, unknown>)
      : {};
  const updates: Partial<Record<AnyIntegrationField, string>> = {};
  for (const [k, v] of Object.entries(rawUpdates)) {
    if (ALLOWED_FIELDS.has(k as AnyIntegrationField) && typeof v === 'string') {
      updates[k as AnyIntegrationField] = v;
    }
  }

  const clearFields: AnyIntegrationField[] = Array.isArray(bodyObj.clearFields)
    ? bodyObj.clearFields.filter(
        (f): f is AnyIntegrationField =>
          typeof f === 'string' && ALLOWED_FIELDS.has(f as AnyIntegrationField)
      )
    : [];

  const saved = await savePortalIntegrationsToFirestore({
    updates,
    clearFields,
    updatedByEmail: authResult.caller.email,
    env,
  });

  if (!saved.ok) {
    return { status: saved.status, body: { ok: false, error: saved.error } };
  }

  const loaded = await loadPortalIntegrationsFromFirestore({ env, forceRefresh: true });
  const summary = buildMaskedIntegrationsSummary({
    baseEnv: env,
    portalValues: loaded.values,
    decryptionErrors: loaded.decryptionErrors,
    updatedAt: loaded.updatedAt,
    updatedByEmail: loaded.updatedByEmail,
  });

  return {
    status: 200,
    body: {
      ok: true,
      summary,
    },
  };
}

interface ServerlessRequest {
  method?: string;
  body?: unknown;
  headers?: Record<string, string | string[] | undefined>;
}

interface ServerlessResponse {
  status: (code: number) => ServerlessResponse;
  setHeader: (name: string, value: string) => void;
  json: (payload: unknown) => void;
  end: () => void;
}

export default async function handler(req: ServerlessRequest, res: ServerlessResponse) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'OPTIONS') {
    res.setHeader('Allow', 'GET, POST, OPTIONS');
    res.status(204).end();
    return;
  }

  const authHeader = req.headers?.authorization || req.headers?.Authorization;
  const firebaseTokenHeader =
    req.headers?.['x-firebase-id-token'] || req.headers?.['X-Firebase-Id-Token'];

  if (req.method === 'GET') {
    const result = await executeOwnerIntegrationsGet({
      authorizationHeader: authHeader,
      firebaseIdTokenHeader: firebaseTokenHeader,
    });
    res.status(result.status).json(result.body);
    return;
  }

  if (req.method === 'POST') {
    const result = await executeOwnerIntegrationsPost({
      body: req.body,
      authorizationHeader: authHeader,
      firebaseIdTokenHeader: firebaseTokenHeader,
    });
    res.status(result.status).json(result.body);
    return;
  }

  res.setHeader('Allow', 'GET, POST, OPTIONS');
  res.status(405).json({ error: 'Method Not Allowed. Use GET or POST /api/owner-integrations.' });
}
