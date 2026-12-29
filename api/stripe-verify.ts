import { formatCurrency } from '../src/utils/bookingLogic.ts';
import { BUSINESS_WEBSITE_URL, DEFAULT_MECHANIC_NAME } from '../src/utils/constants.ts';
import { buildStatusUpdateEmail, escapeHtml } from '../src/utils/quoteEmailTemplate.ts';
import { resolveAppointmentTravelFields } from '../src/utils/travelFeeLogic.ts';
import {
  extractBearerJwt,
  getOwnerAlertRecipientEmails,
  isAuthorizedAdminCaller,
  verifyCallerFirebaseIdToken,
} from '../src/server/firebaseAdmin.ts';
import { resolveEffectiveServerEnv } from '../src/server/integrationsStore.ts';
import {
  fulfillStripeDepositInFirestore,
  getStripeConfig,
  retrieveStripeCheckoutSession,
  type FulfillDepositResult,
} from '../src/server/stripeApi.ts';
import { deliverServerEmail, type SendEmailTransports } from './send-email.ts';

export interface StripeVerifyExecutionResult {
  status: number;
  body: Record<string, unknown>;
}

export async function sendDepositConfirmationEmails(params: {
  fulfilled: FulfillDepositResult;
  env?: Record<string, string | undefined>;
  transports?: SendEmailTransports;
}): Promise<void> {
  const { fulfilled } = params;
  if (!fulfilled.ok || fulfilled.alreadyConfirmed || !fulfilled.appointmentData) {
    return;
  }

  const a = fulfilled.appointmentData;
  const customerEmail = String(a.email || '').trim();
  const customerName = String(a.customerName || 'Valued Customer').trim();
  const code = fulfilled.appointmentCode || String(a.code || 'STS');
  const vehicleTitle =
    [a.year, a.make, a.model]
      .map((v) => String(v || '').trim())
      .filter(Boolean)
      .join(' ') || 'Vehicle';
  const dateStr = String(a.date || '');
  const timeFrameStr = String(a.timeFrame || '');
  const addressStr = String(a.address || '');
  const phoneStr = String(a.phone || '');
  const travel = resolveAppointmentTravelFields(a as Record<string, unknown>);

  // 1. Branded Customer Deposit Receipt & Confirmed Slot Email
  if (customerEmail && customerEmail.includes('@')) {
    const statusEmail = buildStatusUpdateEmail({
      email: customerEmail,
      customerName,
      code,
      status: 'Confirmed',
      vehicleTitle,
      engine: String(a.engine || ''),
      address: addressStr,
      date: dateStr,
      timeFrame: timeFrameStr,
      packageType: String(a.packageType || ''),
      oilType: String(a.oilType || ''),
      totalQuote: fulfilled.effectiveTotalDollars,
      laborPrice: Number(a.laborPrice || 0),
      partsQuote: typeof a.partsQuote === 'number' ? a.partsQuote : null,
      finalTravelFee: travel.finalTravelFee,
      depositPaidAmount: fulfilled.paidDollars,
      remainingBalance: fulfilled.remainingDollars,
      mechanicNote: String(a.mechanicNote || ''),
      ownerName: DEFAULT_MECHANIC_NAME,
      siteUrl: BUSINESS_WEBSITE_URL,
    });

    await deliverServerEmail({
      to: customerEmail,
      subject: statusEmail.subject,
      html: statusEmail.html,
      plainText: statusEmail.plainText,
      env: params.env,
      transports: params.transports,
    }).catch(() => {});
  }

  // 2. Instant Owner / Dispatch Deposit Paid Alert Email
  const ownerRecipients = await getOwnerAlertRecipientEmails(params.env);
  const subject = `Deposit Paid ($${formatCurrency(fulfilled.paidDollars)}) & Confirmed: ${code} — ${customerName} (${dateStr} @ ${timeFrameStr})`;
  const html = `<!DOCTYPE html>
<html lang="en">
<body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#0f172a;background:#f8fafc;padding:20px;">
  <div style="max-width:580px;margin:0 auto;background:#ffffff;border:1px solid #cbd5e1;border-top:5px solid #059669;border-radius:12px;padding:24px;">
    <p style="margin:0 0 6px 0;font-size:11px;font-weight:800;letter-spacing:1.2px;text-transform:uppercase;color:#059669;">
      Stripe Deposit Paid · Slot Locked
    </p>
    <h2 style="margin:0 0 14px 0;font-size:20px;color:#0f172a;">
      ${escapeHtml(code)} Confirmed for ${escapeHtml(dateStr)} at ${escapeHtml(timeFrameStr)}
    </h2>
    <table style="width:100%;border-collapse:collapse;font-size:14px;">
      <tr><td style="padding:6px 0;color:#475569;">Customer</td><td style="padding:6px 0;font-weight:700;text-align:right;">${escapeHtml(customerName)} (${escapeHtml(phoneStr)})</td></tr>
      <tr><td style="padding:6px 0;color:#475569;">Vehicle</td><td style="padding:6px 0;font-weight:700;text-align:right;">${escapeHtml(vehicleTitle)}</td></tr>
      <tr><td style="padding:6px 0;color:#475569;">Location</td><td style="padding:6px 0;font-weight:600;text-align:right;">${escapeHtml(addressStr)}</td></tr>
      <tr><td style="padding:6px 0;color:#475569;">Total Quoted</td><td style="padding:6px 0;font-weight:700;text-align:right;">$${formatCurrency(fulfilled.effectiveTotalDollars)}</td></tr>
      <tr><td style="padding:6px 0;color:#059669;font-weight:700;">Deposit Paid (Stripe)</td><td style="padding:6px 0;font-weight:800;color:#059669;text-align:right;">-$${formatCurrency(fulfilled.paidDollars)}</td></tr>
      <tr style="border-top:1px solid #e2e8f0;"><td style="padding:10px 0 0 0;font-weight:800;">Remaining Driveway Balance</td><td style="padding:10px 0 0 0;font-weight:900;color:#c8102e;text-align:right;font-size:16px;">$${formatCurrency(fulfilled.remainingDollars)}</td></tr>
    </table>
    <p style="margin:18px 0 0 0;font-size:13px;">
      <a href="${BUSINESS_WEBSITE_URL}/owner" style="display:inline-block;padding:10px 18px;background:#13294b;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:700;">Open Owner Dispatch Portal &rarr;</a>
    </p>
  </div>
</body>
</html>`;

  const plainText =
    `STRIPE DEPOSIT PAID & SLOT CONFIRMED (${code})\n` +
    `Customer: ${customerName} (${phoneStr})\n` +
    `Vehicle: ${vehicleTitle}\n` +
    `Scheduled: ${dateStr} at ${timeFrameStr}\n` +
    `Address: ${addressStr}\n` +
    `Total Quoted: $${formatCurrency(fulfilled.effectiveTotalDollars)}\n` +
    `Deposit Paid via Stripe: $${formatCurrency(fulfilled.paidDollars)}\n` +
    `Remaining Driveway Balance: $${formatCurrency(fulfilled.remainingDollars)}\n` +
    `Owner Portal: ${BUSINESS_WEBSITE_URL}/owner`;

  for (const ownerEmail of ownerRecipients) {
    await deliverServerEmail({
      to: ownerEmail,
      subject,
      html,
      plainText,
      replyTo: customerEmail || undefined,
      env: params.env,
      transports: params.transports,
    }).catch(() => {});
  }
}

export async function executeStripeVerifyPost(params: {
  body: unknown;
  authorizationHeader?: string | string[];
  firebaseIdTokenHeader?: string | string[];
  env?: Record<string, string | undefined>;
  fetchFn?: typeof fetch;
  transports?: SendEmailTransports;
}): Promise<StripeVerifyExecutionResult> {
  const env = await resolveEffectiveServerEnv(params.env);
  const stripeCfg = getStripeConfig(env);
  if (!stripeCfg.configured) {
    return {
      status: 503,
      body: { error: 'Stripe is not configured on this server.' },
    };
  }

  const bodyObj =
    params.body && typeof params.body === 'object' && !Array.isArray(params.body)
      ? (params.body as Record<string, unknown>)
      : {};

  const sessionId = typeof bodyObj.sessionId === 'string' ? bodyObj.sessionId.trim() : '';
  const expectedApptId =
    typeof bodyObj.appointmentId === 'string' ? bodyObj.appointmentId.trim() : '';
  if (!sessionId) {
    return {
      status: 400,
      body: { error: 'Missing Stripe sessionId.' },
    };
  }

  const idToken = extractBearerJwt(
    params.authorizationHeader,
    params.firebaseIdTokenHeader,
    bodyObj.firebaseIdToken
  );
  const caller = await verifyCallerFirebaseIdToken({ idToken, env });

  try {
    const session = await retrieveStripeCheckoutSession({
      secretKey: stripeCfg.secretKey,
      sessionId,
      fetchFn: params.fetchFn,
    });

    const metaApptId = (
      session.metadata?.appointmentId ||
      session.client_reference_id ||
      ''
    ).trim();
    if (expectedApptId && metaApptId && expectedApptId !== metaApptId) {
      return {
        status: 400,
        body: { error: 'Stripe session does not match the requested appointment.' },
      };
    }

    if (caller.valid) {
      const isOwner = await isAuthorizedAdminCaller({ caller, idToken, env });
      if (
        session.metadata?.customerUid &&
        session.metadata.customerUid !== caller.uid &&
        !isOwner
      ) {
        return {
          status: 403,
          body: { error: 'You are not authorized to verify this checkout session.' },
        };
      }
    }

    if (session.payment_status !== 'paid') {
      return {
        status: 202,
        body: {
          paid: false,
          paymentStatus: session.payment_status || 'unpaid',
          message: 'Payment has not completed yet.',
        },
      };
    }

    const fulfilled = await fulfillStripeDepositInFirestore({ session, env });
    if (!fulfilled.ok) {
      return {
        status: 500,
        body: {
          paid: true,
          confirmed: false,
          error: fulfilled.error || 'Could not finalize appointment confirmation.',
        },
      };
    }

    await sendDepositConfirmationEmails({
      fulfilled,
      env,
      transports: params.transports,
    });

    return {
      status: 200,
      body: {
        paid: true,
        confirmed: true,
        alreadyConfirmed: fulfilled.alreadyConfirmed,
        appointmentId: fulfilled.appointmentId,
        appointmentCode: fulfilled.appointmentCode,
        depositPaidAmount: fulfilled.paidDollars,
        effectiveTotal: fulfilled.effectiveTotalDollars,
        remainingBalance: fulfilled.remainingDollars,
      },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to verify Stripe payment right now.';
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
    res.setHeader('Allow', 'POST, OPTIONS');
    res.status(204).end();
    return;
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST, OPTIONS');
    res.status(405).json({ error: 'Method Not Allowed. Use POST /api/stripe-verify.' });
    return;
  }

  const authHeader = req.headers?.authorization || req.headers?.Authorization;
  const firebaseTokenHeader =
    req.headers?.['x-firebase-id-token'] || req.headers?.['X-Firebase-Id-Token'];

  const result = await executeStripeVerifyPost({
    body: req.body,
    authorizationHeader: authHeader,
    firebaseIdTokenHeader: firebaseTokenHeader,
  });
  res.status(result.status).json(result.body);
}
