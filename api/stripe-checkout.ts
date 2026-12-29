import { FieldValue } from 'firebase-admin/firestore';
import type { Appointment } from '../src/types/booking.ts';
import {
  applyCustomerOptionalServiceRemovals,
  normalizeStatus,
} from '../src/utils/bookingLogic.ts';
import {
  computeEffectiveDepositAmount,
  DEFAULT_FLAT_DEPOSIT_AMOUNT,
} from '../src/utils/depositLogic.ts';
import {
  extractBearerJwt,
  getAdminFirestoreDb,
  hasLikelyAdminWriteCredentials,
  isAuthorizedAdminCaller,
  readFirestoreDocumentWithUserToken,
  verifyCallerFirebaseIdToken,
} from '../src/server/firebaseAdmin.ts';
import { resolveEffectiveServerEnv } from '../src/server/integrationsStore.ts';
import {
  createStripeDepositCheckoutSession,
  getStripeConfig,
  parseRemovedServicesList,
  resolveSafePublicOrigin,
} from '../src/server/stripeApi.ts';

export interface StripeCheckoutExecutionResult {
  status: number;
  body: Record<string, unknown>;
}

const rateBuckets = new Map<string, { count: number; resetAt: number }>();
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX_SESSIONS = 25;

function checkCheckoutRateLimit(clientIp: string, now: number): boolean {
  const bucket = rateBuckets.get(clientIp);
  if (!bucket || now > bucket.resetAt) {
    rateBuckets.set(clientIp, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return true;
  }
  if (bucket.count >= RATE_MAX_SESSIONS) return false;
  bucket.count += 1;
  return true;
}

export async function executeStripeCheckoutStatus(params?: {
  env?: Record<string, string | undefined>;
}): Promise<StripeCheckoutExecutionResult> {
  const env = await resolveEffectiveServerEnv(params?.env);
  const stripeCfg = getStripeConfig(env);
  return {
    status: 200,
    body: {
      configured: stripeCfg.configured,
      mode: stripeCfg.mode,
      webhookConfigured: Boolean(stripeCfg.webhookSecret),
      adminWriteReady: hasLikelyAdminWriteCredentials(env),
    },
  };
}

export async function executeStripeCheckoutPost(params: {
  body: unknown;
  authorizationHeader?: string | string[];
  firebaseIdTokenHeader?: string | string[];
  requestOrigin?: string;
  clientIp: string;
  env?: Record<string, string | undefined>;
  now?: number;
  fetchFn?: typeof fetch;
}): Promise<StripeCheckoutExecutionResult> {
  const now = params.now ?? Date.now();
  const env = await resolveEffectiveServerEnv(params.env);

  if (!checkCheckoutRateLimit(params.clientIp, now)) {
    return {
      status: 429,
      body: { error: 'Too many checkout requests right now. Please wait a minute and retry.' },
    };
  }

  const stripeCfg = getStripeConfig(env);
  if (!stripeCfg.configured) {
    return {
      status: 503,
      body: {
        configured: false,
        error:
          'Online card & digital-wallet deposit checkout is being activated. Please contact us or use an alternate payment option if enabled.',
      },
    };
  }

  if (!hasLikelyAdminWriteCredentials(env)) {
    return {
      status: 503,
      body: {
        configured: false,
        error:
          'Server Firestore Admin credentials (FIREBASE_SERVICE_ACCOUNT_JSON) are required on this host before accepting Stripe deposits.',
      },
    };
  }

  const bodyObj =
    params.body && typeof params.body === 'object' && !Array.isArray(params.body)
      ? (params.body as Record<string, unknown>)
      : {};

  const idToken = extractBearerJwt(
    params.authorizationHeader,
    params.firebaseIdTokenHeader,
    bodyObj.firebaseIdToken
  );

  const caller = await verifyCallerFirebaseIdToken({ idToken, env });
  if (!caller.valid) {
    return {
      status: 401,
      body: { error: 'Please sign in with Google to pay your appointment deposit.' },
    };
  }

  const appointmentId =
    typeof bodyObj.appointmentId === 'string' ? bodyObj.appointmentId.trim() : '';
  if (!appointmentId || !/^[A-Za-z0-9_-]{1,128}$/.test(appointmentId)) {
    return {
      status: 400,
      body: { error: 'A valid appointment ID is required.' },
    };
  }

  let rawAppt: Record<string, unknown> | null = null;
  const adminDb = getAdminFirestoreDb(env);
  try {
    const snap = await adminDb.collection('appointments').doc(appointmentId).get();
    if (snap.exists) {
      rawAppt = snap.data() || null;
    }
  } catch {
    if (idToken) {
      rawAppt = await readFirestoreDocumentWithUserToken({
        collectionPath: 'appointments',
        docId: appointmentId,
        idToken,
        env,
      });
    }
  }

  if (!rawAppt) {
    return {
      status: 404,
      body: { error: 'Appointment record not found.' },
    };
  }

  const isOwnerOrAdmin = await isAuthorizedAdminCaller({
    caller,
    idToken,
    env,
  });
  if (rawAppt.customerUid !== caller.uid && !isOwnerOrAdmin) {
    return {
      status: 403,
      body: { error: 'You are not authorized to pay the deposit for this appointment.' },
    };
  }

  const status = normalizeStatus(String(rawAppt.status || ''));
  if (status !== 'Quoted' && status !== 'Confirmed') {
    return {
      status: 400,
      body: {
        error: `Deposits can only be paid once your itemized quote is ready (current status: ${status}).`,
      },
    };
  }

  if (rawAppt.depositStatus === 'paid') {
    return {
      status: 409,
      body: { error: 'The deposit for this appointment has already been paid.' },
    };
  }

  const removedServices = parseRemovedServicesList(bodyObj.removedServices);
  const apptForCalc = {
    id: appointmentId,
    ...rawAppt,
  } as unknown as Appointment;
  const adjusted = applyCustomerOptionalServiceRemovals(apptForCalc, removedServices);
  const effectiveTotalDollars = adjusted.hasChanges
    ? adjusted.totalQuote
    : typeof rawAppt.totalQuote === 'number'
      ? rawAppt.totalQuote
      : adjusted.totalQuote;

  // Load default deposit setting from /siteSettings/payments if appointment didn't override depositAmount
  let configuredDefaultDeposit = DEFAULT_FLAT_DEPOSIT_AMOUNT;
  if (rawAppt.depositAmount === undefined) {
    try {
      const paySnap = await adminDb.collection('siteSettings').doc('payments').get();
      if (paySnap.exists) {
        const payData = paySnap.data();
        if (payData?.depositEnabled === false) {
          configuredDefaultDeposit = 0;
        } else if (
          typeof payData?.defaultDepositAmount === 'number' &&
          Number.isFinite(payData.defaultDepositAmount)
        ) {
          configuredDefaultDeposit = payData.defaultDepositAmount;
        }
      }
    } catch {
      // Keep $25 default
    }
  }

  const requestedDeposit =
    typeof rawAppt.depositAmount === 'number' && Number.isFinite(rawAppt.depositAmount)
      ? rawAppt.depositAmount
      : configuredDefaultDeposit;

  const depositDollars = computeEffectiveDepositAmount({
    totalQuote: effectiveTotalDollars,
    configuredDepositAmount: requestedDeposit,
    depositRequired: rawAppt.depositRequired !== false && rawAppt.depositStatus !== 'waived',
  });

  if (depositDollars <= 0) {
    return {
      status: 400,
      body: {
        error: 'No deposit is required for this quote — you can confirm your appointment directly.',
      },
    };
  }

  const origin = resolveSafePublicOrigin(params.requestOrigin, env);
  const vehicleTitle =
    [rawAppt.year, rawAppt.make, rawAppt.model]
      .map((v) => String(v || '').trim())
      .filter(Boolean)
      .join(' ') || 'Your Vehicle';

  try {
    const session = await createStripeDepositCheckoutSession({
      secretKey: stripeCfg.secretKey,
      appointmentId,
      appointmentCode: String(rawAppt.code || 'STS'),
      customerUid: String(rawAppt.customerUid || caller.uid),
      customerEmail: String(rawAppt.email || caller.email || '').trim(),
      customerName: String(rawAppt.customerName || '').trim(),
      vehicleTitle,
      date: String(rawAppt.date || ''),
      timeFrame: String(rawAppt.timeFrame || ''),
      depositDollars,
      effectiveTotalDollars,
      removedServices: adjusted.removedKeys,
      origin,
      fetchFn: params.fetchFn,
    });

    try {
      await adminDb.collection('appointments').doc(appointmentId).update({
        stripeCheckoutSessionId: session.id,
        updatedAt: FieldValue.serverTimestamp(),
      });
    } catch {
      // Non-fatal pre-redirect tracking update
    }

    return {
      status: 200,
      body: {
        url: session.url,
        sessionId: session.id,
        depositAmount: depositDollars,
        effectiveTotal: effectiveTotalDollars,
      },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to start Stripe Checkout right now.';
    return {
      status: 502,
      body: { error: msg },
    };
  }
}

interface ServerlessRequest {
  method?: string;
  body?: unknown;
  headers?: Record<string, string | string[] | undefined>;
  socket?: { remoteAddress?: string };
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

  if (req.method === 'GET') {
    const result = await executeStripeCheckoutStatus();
    res.status(result.status).json(result.body);
    return;
  }

  if (req.method === 'POST') {
    const authHeader = req.headers?.authorization || req.headers?.Authorization;
    const firebaseTokenHeader =
      req.headers?.['x-firebase-id-token'] || req.headers?.['X-Firebase-Id-Token'];
    const rawOrigin = req.headers?.origin || req.headers?.Origin;
    const requestOrigin = Array.isArray(rawOrigin) ? rawOrigin[0] : rawOrigin;
    const forwarded = req.headers?.['x-forwarded-for'];
    const clientIp =
      (Array.isArray(forwarded) ? forwarded[0] : forwarded)?.split(',')[0]?.trim() ||
      req.socket?.remoteAddress ||
      'unknown';

    const result = await executeStripeCheckoutPost({
      body: req.body,
      authorizationHeader: authHeader,
      firebaseIdTokenHeader: firebaseTokenHeader,
      requestOrigin,
      clientIp,
    });
    res.status(result.status).json(result.body);
    return;
  }

  res.setHeader('Allow', 'GET, POST, OPTIONS');
  res.status(405).json({ error: 'Method Not Allowed. Use GET or POST /api/stripe-checkout.' });
}
