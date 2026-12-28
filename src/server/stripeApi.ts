import crypto from 'node:crypto';
import { FieldValue } from 'firebase-admin/firestore';
import type { Appointment } from '../types/booking.ts';
import {
  applyCustomerOptionalServiceRemovals,
  buildSlotId,
  formatCurrency,
  type RemovableQuoteServiceKey,
} from '../utils/bookingLogic.ts';
import { BUSINESS_WEBSITE_URL } from '../utils/constants.ts';
import {
  getAdminFirestoreDb,
  getOwnerAlertRecipientEmails,
  hasLikelyAdminWriteCredentials,
} from './firebaseAdmin.ts';

export interface StripeConfigStatus {
  configured: boolean;
  secretKey: string;
  webhookSecret: string;
  mode: 'live' | 'test' | 'unconfigured';
}

export interface StripeCheckoutSessionObject {
  id: string;
  url?: string | null;
  status?: string | null;
  payment_status?: string | null;
  amount_total?: number | null;
  currency?: string | null;
  customer_email?: string | null;
  client_reference_id?: string | null;
  payment_intent?: string | { id?: string } | null;
  metadata?: Record<string, string | undefined>;
}

export function getStripeConfig(
  env: Record<string, string | undefined> = process.env
): StripeConfigStatus {
  const secretKey = (env.STRIPE_SECRET_KEY || '').trim();
  const webhookSecret = (env.STRIPE_WEBHOOK_SECRET || '').trim();
  const validKey = secretKey.startsWith('sk_live_') || secretKey.startsWith('sk_test_') || secretKey.startsWith('rk_');
  const mode: StripeConfigStatus['mode'] = !validKey
    ? 'unconfigured'
    : secretKey.startsWith('sk_live_') || secretKey.startsWith('rk_live_')
      ? 'live'
      : 'test';

  return {
    configured: validKey,
    secretKey: validKey ? secretKey : '',
    webhookSecret,
    mode,
  };
}

export function resolveSafePublicOrigin(
  requestOrigin?: string,
  env: Record<string, string | undefined> = process.env
): string {
  const candidates = [
    (requestOrigin || '').trim(),
    (env.APP_URL || '').trim(),
    BUSINESS_WEBSITE_URL,
  ];

  for (const raw of candidates) {
    if (!raw || raw === 'MY_APP_URL') continue;
    try {
      const u = new URL(raw);
      if (u.protocol === 'https:' || u.protocol === 'http:') {
        return `${u.protocol}//${u.host}`;
      }
    } catch {
      // Try next
    }
  }
  return BUSINESS_WEBSITE_URL;
}

export interface CreateStripeDepositSessionParams {
  secretKey: string;
  appointmentId: string;
  appointmentCode: string;
  customerUid: string;
  customerEmail: string;
  customerName: string;
  vehicleTitle: string;
  date: string;
  timeFrame: string;
  depositDollars: number;
  effectiveTotalDollars: number;
  removedServices: RemovableQuoteServiceKey[];
  origin: string;
  fetchFn?: typeof fetch;
}

export async function createStripeDepositCheckoutSession(
  params: CreateStripeDepositSessionParams
): Promise<StripeCheckoutSessionObject> {
  const fetchImpl = params.fetchFn ?? fetch;
  const unitAmountCents = Math.round(params.depositDollars * 100);
  if (!Number.isFinite(unitAmountCents) || unitAmountCents < 50) {
    throw new Error('Stripe Checkout requires a minimum deposit amount of $0.50.');
  }

  const remainingDollars = Math.max(
    0,
    Number((params.effectiveTotalDollars - params.depositDollars).toFixed(2))
  );

  const form = new URLSearchParams();
  form.set('mode', 'payment');
  form.set(
    'success_url',
    `${params.origin}/?payment=success&session_id={CHECKOUT_SESSION_ID}&appt=${encodeURIComponent(
      params.appointmentId
    )}#account/appointments`
  );
  form.set(
    'cancel_url',
    `${params.origin}/?payment=cancelled&appt=${encodeURIComponent(
      params.appointmentId
    )}#account/appointments`
  );
  form.set('client_reference_id', params.appointmentId);

  if (params.customerEmail && params.customerEmail.includes('@')) {
    form.set('customer_email', params.customerEmail);
  }

  form.set('line_items[0][quantity]', '1');
  form.set('line_items[0][price_data][currency]', 'usd');
  form.set('line_items[0][price_data][unit_amount]', String(unitAmountCents));
  form.set(
    'line_items[0][price_data][product_data][name]',
    `Mobile Oil Change Slot Deposit (${params.appointmentCode})`
  );
  form.set(
    'line_items[0][price_data][product_data][description]',
    `${params.vehicleTitle} · ${params.date} at ${params.timeFrame} — Applied 100% toward $${formatCurrency(
      params.effectiveTotalDollars
    )} total (Remaining balance after service: $${formatCurrency(remainingDollars)})`
  );

  const metaEntries: Record<string, string> = {
    appointmentId: params.appointmentId,
    appointmentCode: params.appointmentCode,
    customerUid: params.customerUid,
    customerName: params.customerName.slice(0, 100),
    depositDollars: params.depositDollars.toFixed(2),
    effectiveTotalDollars: params.effectiveTotalDollars.toFixed(2),
    removedServices: params.removedServices.join(','),
  };

  for (const [k, v] of Object.entries(metaEntries)) {
    form.set(`metadata[${k}]`, v);
    form.set(`payment_intent_data[metadata][${k}]`, v);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);
  try {
    const res = await fetchImpl('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${params.secretKey}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: form.toString(),
    });

    const data = (await res.json().catch(() => ({}))) as StripeCheckoutSessionObject & {
      error?: { message?: string };
    };
    if (!res.ok || !data.id || !data.url) {
      throw new Error(
        data?.error?.message || `Stripe Checkout session creation failed (HTTP ${res.status}).`
      );
    }
    return data;
  } finally {
    clearTimeout(timer);
  }
}

export async function retrieveStripeCheckoutSession(params: {
  secretKey: string;
  sessionId: string;
  fetchFn?: typeof fetch;
}): Promise<StripeCheckoutSessionObject> {
  const fetchImpl = params.fetchFn ?? fetch;
  const cleanId = params.sessionId.trim();
  if (!/^cs_(test|live)_[A-Za-z0-9]+$/.test(cleanId)) {
    throw new Error('Invalid Stripe Checkout session ID format.');
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  try {
    const res = await fetchImpl(
      `https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(cleanId)}`,
      {
        method: 'GET',
        signal: controller.signal,
        headers: {
          Authorization: `Bearer ${params.secretKey}`,
          Accept: 'application/json',
        },
      }
    );

    const data = (await res.json().catch(() => ({}))) as StripeCheckoutSessionObject & {
      error?: { message?: string };
    };
    if (!res.ok || !data.id) {
      throw new Error(
        data?.error?.message || `Could not retrieve Stripe Checkout session (HTTP ${res.status}).`
      );
    }
    return data;
  } finally {
    clearTimeout(timer);
  }
}

export function verifyStripeWebhookSignature(params: {
  rawBody: string | Buffer;
  signatureHeader?: string | string[];
  webhookSecret: string;
  toleranceSec?: number;
  nowSec?: number;
}): { valid: true; event: Record<string, unknown> } | { valid: false; reason: string } {
  const headerVal = Array.isArray(params.signatureHeader)
    ? params.signatureHeader[0]
    : params.signatureHeader;
  if (!headerVal || typeof headerVal !== 'string') {
    return { valid: false, reason: 'Missing Stripe-Signature header.' };
  }
  if (!params.webhookSecret) {
    return { valid: false, reason: 'STRIPE_WEBHOOK_SECRET is not configured on the server.' };
  }

  const rawStr = Buffer.isBuffer(params.rawBody)
    ? params.rawBody.toString('utf8')
    : String(params.rawBody ?? '');

  let timestampStr = '';
  const signatures: string[] = [];
  for (const part of headerVal.split(',')) {
    const [k, v] = part.trim().split('=');
    if (k === 't' && v) timestampStr = v;
    if (k === 'v1' && v) signatures.push(v);
  }

  const timestamp = Number(timestampStr);
  if (!Number.isFinite(timestamp) || signatures.length === 0) {
    return { valid: false, reason: 'Malformed Stripe-Signature header.' };
  }

  const nowSec = params.nowSec ?? Math.floor(Date.now() / 1000);
  const tolerance = params.toleranceSec ?? 300;
  if (Math.abs(nowSec - timestamp) > tolerance) {
    return { valid: false, reason: 'Stripe webhook timestamp outside tolerance window.' };
  }

  const expectedHex = crypto
    .createHmac('sha256', params.webhookSecret)
    .update(`${timestamp}.${rawStr}`, 'utf8')
    .digest('hex');
  const expectedBuf = Buffer.from(expectedHex, 'hex');

  let matched = false;
  for (const candidateHex of signatures) {
    if (!/^[0-9a-f]{64}$/i.test(candidateHex)) continue;
    const candBuf = Buffer.from(candidateHex, 'hex');
    if (candBuf.length === expectedBuf.length && crypto.timingSafeEqual(candBuf, expectedBuf)) {
      matched = true;
    }
  }

  if (!matched) {
    return { valid: false, reason: 'Invalid Stripe webhook HMAC signature.' };
  }

  try {
    const event = JSON.parse(rawStr) as Record<string, unknown>;
    return { valid: true, event };
  } catch {
    return { valid: false, reason: 'Invalid JSON payload in Stripe webhook.' };
  }
}

const ALLOWED_REMOVABLE_KEYS = new Set<RemovableQuoteServiceKey>([
  'airFilter',
  'wiperLeft',
  'wiperRight',
  'wipersAll',
]);

export function parseRemovedServicesList(raw: unknown): RemovableQuoteServiceKey[] {
  if (Array.isArray(raw)) {
    return raw.filter(
      (item): item is RemovableQuoteServiceKey =>
        typeof item === 'string' && ALLOWED_REMOVABLE_KEYS.has(item as RemovableQuoteServiceKey)
    );
  }
  if (typeof raw === 'string' && raw.trim()) {
    return raw
      .split(',')
      .map((s) => s.trim())
      .filter((item): item is RemovableQuoteServiceKey =>
        ALLOWED_REMOVABLE_KEYS.has(item as RemovableQuoteServiceKey)
      );
  }
  return [];
}

export interface FulfillDepositResult {
  ok: boolean;
  alreadyConfirmed: boolean;
  appointmentId: string;
  appointmentCode: string;
  paidDollars: number;
  effectiveTotalDollars: number;
  remainingDollars: number;
  appointmentData?: Record<string, unknown>;
  error?: string;
}

/**
 * Atomically marks an appointment's deposit as Paid + status Confirmed and locks its hourly
 * `/bookedSlots/{slotId}` document in Firestore using `firebase-admin`.
 */
export async function fulfillStripeDepositInFirestore(params: {
  session: StripeCheckoutSessionObject;
  env?: Record<string, string | undefined>;
}): Promise<FulfillDepositResult> {
  const env = params.env ?? process.env;
  const session = params.session;
  if (session.payment_status !== 'paid') {
    return {
      ok: false,
      alreadyConfirmed: false,
      appointmentId: '',
      appointmentCode: '',
      paidDollars: 0,
      effectiveTotalDollars: 0,
      remainingDollars: 0,
      error: `Stripe session ${session.id} is not paid yet (status: ${session.payment_status || 'unknown'}).`,
    };
  }

  const appointmentId = (
    session.metadata?.appointmentId ||
    session.client_reference_id ||
    ''
  ).trim();
  if (!appointmentId) {
    return {
      ok: false,
      alreadyConfirmed: false,
      appointmentId: '',
      appointmentCode: '',
      paidDollars: 0,
      effectiveTotalDollars: 0,
      remainingDollars: 0,
      error: 'Stripe Checkout session is missing appointmentId metadata.',
    };
  }

  if (!hasLikelyAdminWriteCredentials(env)) {
    return {
      ok: false,
      alreadyConfirmed: false,
      appointmentId,
      appointmentCode: session.metadata?.appointmentCode || '',
      paidDollars: Number(((session.amount_total || 0) / 100).toFixed(2)),
      effectiveTotalDollars: Number(session.metadata?.effectiveTotalDollars || 0),
      remainingDollars: 0,
      error:
        'Server Firestore Admin credentials are required on non-GCP hosts to finalize Stripe confirmation. Add FIREBASE_SERVICE_ACCOUNT_JSON to your environment variables.',
    };
  }

  const db = getAdminFirestoreDb(env);
  const apptRef = db.collection('appointments').doc(appointmentId);
  const snap = await apptRef.get();
  if (!snap.exists) {
    return {
      ok: false,
      alreadyConfirmed: false,
      appointmentId,
      appointmentCode: session.metadata?.appointmentCode || '',
      paidDollars: 0,
      effectiveTotalDollars: 0,
      remainingDollars: 0,
      error: `Appointment ${appointmentId} was not found in Firestore.`,
    };
  }

  const rawData = snap.data() || {};
  const paidDollars = Number(Math.max(0, (session.amount_total || 0) / 100).toFixed(2));
  const paymentIntentId =
    typeof session.payment_intent === 'string'
      ? session.payment_intent
      : typeof session.payment_intent?.id === 'string'
        ? session.payment_intent.id
        : '';

  if (
    rawData.depositStatus === 'paid' &&
    rawData.stripeCheckoutSessionId === session.id &&
    rawData.status === 'Confirmed'
  ) {
    const existingTotal = Number(rawData.totalQuote ?? rawData.laborPrice ?? 0);
    return {
      ok: true,
      alreadyConfirmed: true,
      appointmentId,
      appointmentCode: String(rawData.code || ''),
      paidDollars,
      effectiveTotalDollars: existingTotal,
      remainingDollars: Math.max(0, Number((existingTotal - paidDollars).toFixed(2))),
      appointmentData: rawData,
    };
  }

  const removedKeys = parseRemovedServicesList(session.metadata?.removedServices);
  const apptForCalc = {
    id: appointmentId,
    ...rawData,
  } as unknown as Appointment;

  const adjusted = applyCustomerOptionalServiceRemovals(apptForCalc, removedKeys);
  const effectiveTotalDollars = adjusted.hasChanges
    ? adjusted.totalQuote
    : typeof rawData.totalQuote === 'number'
      ? rawData.totalQuote
      : adjusted.totalQuote;
  const remainingDollars = Math.max(
    0,
    Number((effectiveTotalDollars - paidDollars).toFixed(2))
  );

  const updatePayload: Record<string, unknown> = {
    status: 'Confirmed',
    depositRequired: true,
    depositAmount: paidDollars,
    depositStatus: 'paid',
    depositPaidAmount: paidDollars,
    depositPaidAt: FieldValue.serverTimestamp(),
    depositPaymentMethod: 'stripe',
    stripeCheckoutSessionId: session.id,
    stripePaymentIntentId: paymentIntentId,
    updatedAt: FieldValue.serverTimestamp(),
  };

  if (adjusted.hasChanges) {
    updatePayload.addons = adjusted.addons;
    updatePayload.airFilterSupply = adjusted.airFilterSupply;
    updatePayload.wiperSupply = adjusted.wiperSupply;
    updatePayload.quoteLineItems = adjusted.quoteLineItems;
    updatePayload.partsQuote = adjusted.partsQuote;
    updatePayload.totalQuote = adjusted.totalQuote;
  }

  const batch = db.batch();
  batch.update(apptRef, updatePayload);

  const dateStr = String(rawData.date || '').trim();
  const timeFrameStr = String(rawData.timeFrame || '').trim();
  if (dateStr && timeFrameStr) {
    const slotId = buildSlotId(dateStr, timeFrameStr);
    const slotRef = db.collection('bookedSlots').doc(slotId);
    batch.set(slotRef, {
      date: dateStr,
      timeFrame: timeFrameStr,
      appointmentId,
      status: 'Confirmed',
      updatedAt: FieldValue.serverTimestamp(),
    });
  }

  await batch.commit();

  return {
    ok: true,
    alreadyConfirmed: false,
    appointmentId,
    appointmentCode: String(rawData.code || ''),
    paidDollars,
    effectiveTotalDollars,
    remainingDollars,
    appointmentData: {
      ...rawData,
      ...updatePayload,
    },
  };
}

export { getOwnerAlertRecipientEmails };
