import { formatCurrency } from '../src/utils/bookingLogic.ts';
import { BUSINESS_PHONE_DISPLAY, BUSINESS_WEBSITE_URL } from '../src/utils/constants.ts';
import { escapeHtml } from '../src/utils/quoteEmailTemplate.ts';
import {
  extractBearerJwt,
  getAdminFirestoreDb,
  getOwnerAlertRecipientEmails,
  hasLikelyAdminWriteCredentials,
  readFirestoreDocumentWithUserToken,
  verifyCallerFirebaseIdToken,
} from '../src/server/firebaseAdmin.ts';
import { resolveEffectiveServerEnv } from '../src/server/integrationsStore.ts';
import { deliverServerEmail, type SendEmailTransports } from './send-email.ts';

export type BookingAlertEventType =
  | 'estimate_requested'
  | 'quote_confirmed'
  | 'p2p_deposit_submitted'
  | 'quote_declined'
  | 'rescheduled'
  | 'cancelled'
  | 'contact_message';

export interface NotifyBookingExecutionResult {
  status: number;
  body: Record<string, unknown>;
}

const rateBuckets = new Map<string, { count: number; resetAt: number }>();
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX_NOTIFICATIONS = 30;

function checkNotifyRateLimit(clientIp: string, now: number): boolean {
  const bucket = rateBuckets.get(clientIp);
  if (!bucket || now > bucket.resetAt) {
    rateBuckets.set(clientIp, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return true;
  }
  if (bucket.count >= RATE_MAX_NOTIFICATIONS) return false;
  bucket.count += 1;
  return true;
}

export async function executeNotifyBookingPost(params: {
  body: unknown;
  authorizationHeader?: string | string[];
  firebaseIdTokenHeader?: string | string[];
  clientIp: string;
  env?: Record<string, string | undefined>;
  now?: number;
  transports?: SendEmailTransports;
}): Promise<NotifyBookingExecutionResult> {
  const now = params.now ?? Date.now();
  const env = await resolveEffectiveServerEnv(params.env);

  if (!checkNotifyRateLimit(params.clientIp, now)) {
    return {
      status: 429,
      body: { error: 'Too many notification requests right now.' },
    };
  }

  const bodyObj =
    params.body && typeof params.body === 'object' && !Array.isArray(params.body)
      ? (params.body as Record<string, unknown>)
      : {};

  const event = typeof bodyObj.event === 'string' ? (bodyObj.event as BookingAlertEventType) : null;
  if (!event) {
    return { status: 400, body: { error: 'Missing notification event type.' } };
  }

  const ownerRecipients = await getOwnerAlertRecipientEmails(env);

  // Contact Form Inquiry notification (verifies existing /contactMessages/{messageId} document when Admin DB is active)
  if (event === 'contact_message') {
    const messageId = typeof bodyObj.messageId === 'string' ? bodyObj.messageId.trim() : '';
    let contactDoc: Record<string, unknown> | null = null;

    if (messageId && hasLikelyAdminWriteCredentials(env)) {
      try {
        const db = getAdminFirestoreDb(env);
        const snap = await db.collection('contactMessages').doc(messageId).get();
        if (snap.exists) {
          contactDoc = snap.data() || null;
        }
      } catch {
        // Fallback to sanitized body fields if Admin read unavailable
      }
    }

    const senderName = String(contactDoc?.name ?? bodyObj.name ?? '').trim().slice(0, 80);
    const senderEmail = String(contactDoc?.email ?? bodyObj.email ?? '').trim().slice(0, 160);
    const topic = String(contactDoc?.topic ?? bodyObj.topic ?? 'General Question')
      .trim()
      .slice(0, 80);
    const vehicle = String(contactDoc?.vehicle ?? bodyObj.vehicle ?? '').trim().slice(0, 80);
    const messageText = String(contactDoc?.message ?? bodyObj.message ?? '')
      .trim()
      .slice(0, 1500);

    if (!senderName || !senderEmail || !messageText) {
      return { status: 400, body: { error: 'Incomplete contact message details.' } };
    }

    const subject = `New Website Inquiry (${topic}) — ${senderName}`;
    const html = `<!DOCTYPE html>
<html lang="en">
<body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#0f172a;background:#f8fafc;padding:20px;">
  <div style="max-width:580px;margin:0 auto;background:#ffffff;border:1px solid #cbd5e1;border-top:5px solid #c8102e;border-radius:12px;padding:24px;">
    <p style="margin:0 0 6px 0;font-size:11px;font-weight:800;letter-spacing:1.2px;text-transform:uppercase;color:#c8102e;">
      Skip The Shop · Contact Form Inquiry
    </p>
    <h2 style="margin:0 0 12px 0;font-size:20px;color:#0f172a;">${escapeHtml(topic)}</h2>
    <p style="margin:4px 0;font-size:14px;"><strong>From:</strong> ${escapeHtml(senderName)} (<a href="mailto:${escapeHtml(senderEmail)}">${escapeHtml(senderEmail)}</a>)</p>
    ${vehicle ? `<p style="margin:4px 0;font-size:14px;"><strong>Vehicle:</strong> ${escapeHtml(vehicle)}</p>` : ''}
    <div style="margin:16px 0;padding:14px 16px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;font-size:14px;line-height:1.6;white-space:pre-wrap;">${escapeHtml(messageText)}</div>
    <p style="margin:16px 0 0 0;font-size:13px;">
      <a href="${BUSINESS_WEBSITE_URL}/owner" style="display:inline-block;padding:10px 18px;background:#13294b;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:700;">View &amp; Reply in Owner Inbox &rarr;</a>
    </p>
  </div>
</body>
</html>`;

    const plainText =
      `NEW CONTACT FORM INQUIRY — ${topic}\n` +
      `From: ${senderName} <${senderEmail}>\n` +
      (vehicle ? `Vehicle: ${vehicle}\n` : '') +
      `\nMessage:\n${messageText}\n\nOwner Portal: ${BUSINESS_WEBSITE_URL}/owner`;

    let sentAny = false;
    for (const ownerEmail of ownerRecipients) {
      const res = await deliverServerEmail({
        to: ownerEmail,
        subject,
        html,
        plainText,
        replyTo: senderEmail,
        env,
        transports: params.transports,
      });
      if (res.sent) sentAny = true;
    }

    return { status: 200, body: { ok: true, sent: sentAny } };
  }

  // All appointment lifecycle notifications require a verified Firebase ID token owning the appointment
  const idToken = extractBearerJwt(
    params.authorizationHeader,
    params.firebaseIdTokenHeader,
    bodyObj.firebaseIdToken
  );
  const caller = await verifyCallerFirebaseIdToken({ idToken, env });
  if (!caller.valid) {
    return { status: 401, body: { error: 'Authentication required.' } };
  }

  const appointmentId =
    typeof bodyObj.appointmentId === 'string' ? bodyObj.appointmentId.trim() : '';
  if (!appointmentId) {
    return { status: 400, body: { error: 'Missing appointmentId.' } };
  }

  let rawAppt: Record<string, unknown> | null = null;
  if (hasLikelyAdminWriteCredentials(env)) {
    try {
      const db = getAdminFirestoreDb(env);
      const snap = await db.collection('appointments').doc(appointmentId).get();
      if (snap.exists) rawAppt = snap.data() || null;
    } catch {
      // Fallback
    }
  }
  if (!rawAppt && idToken) {
    rawAppt = await readFirestoreDocumentWithUserToken({
      collectionPath: 'appointments',
      docId: appointmentId,
      idToken,
      env,
    });
  }

  if (!rawAppt || rawAppt.customerUid !== caller.uid) {
    return { status: 403, body: { error: 'Not authorized for this appointment.' } };
  }

  const code = String(rawAppt.code || 'STS');
  const customerName = String(rawAppt.customerName || 'Customer').trim();
  const customerEmail = String(rawAppt.email || caller.email || '').trim();
  const phone = String(rawAppt.phone || '').trim();
  const address = String(rawAppt.address || '').trim();
  const dateStr = String(rawAppt.date || '');
  const timeFrameStr = String(rawAppt.timeFrame || '');
  const vehicleTitle =
    [rawAppt.year, rawAppt.make, rawAppt.model]
      .map((v) => String(v || '').trim())
      .filter(Boolean)
      .join(' ') || 'Vehicle';
  const vin = String(rawAppt.vin || '');
  const packageType = String(rawAppt.packageType || '');
  const oilType = String(rawAppt.oilType || '');
  const partsOption = String(rawAppt.partsOption || '');
  const laborPrice = Number(rawAppt.laborPrice || 0);
  const totalQuote =
    typeof rawAppt.totalQuote === 'number' ? rawAppt.totalQuote : laborPrice;

  const eventLabels: Record<Exclude<BookingAlertEventType, 'contact_message'>, { title: string; accent: string }> = {
    estimate_requested: {
      title: `New Estimate Request: ${code} — ${vehicleTitle}`,
      accent: '#c8102e',
    },
    quote_confirmed: {
      title: `Quote Confirmed: ${code} — ${customerName} (${dateStr} @ ${timeFrameStr})`,
      accent: '#059669',
    },
    p2p_deposit_submitted: {
      title: `Deposit Transfer Reported (${String(rawAppt.depositPaymentMethod || 'Transfer').toUpperCase()}): ${code} — Verify & Confirm`,
      accent: '#d97706',
    },
    quote_declined: {
      title: `Quote Declined: ${code} — ${customerName}`,
      accent: '#d97706',
    },
    rescheduled: {
      title: `Appointment Rescheduled: ${code} — Now ${dateStr} @ ${timeFrameStr}`,
      accent: '#13294b',
    },
    cancelled: {
      title: `Appointment Cancelled: ${code} — ${customerName}`,
      accent: '#b91c1c',
    },
  };

  const meta = eventLabels[event];
  const extraDetail =
    event === 'p2p_deposit_submitted'
      ? `<p style="margin:10px 0;padding:10px 12px;background:#fffbeb;border:1px solid #fde68a;border-radius:8px;font-size:13px;"><strong>Customer Payment Note:</strong> ${escapeHtml(String(rawAppt.customerPaymentReference || 'Submitted transfer'))} · Amount: $${formatCurrency(Number(rawAppt.depositAmount || 25))}</p>`
      : event === 'quote_declined' && rawAppt.customerDeclineNote
        ? `<p style="margin:10px 0;padding:10px 12px;background:#fffbeb;border:1px solid #fde68a;border-radius:8px;font-size:13px;"><strong>Customer Note:</strong> ${escapeHtml(String(rawAppt.customerDeclineNote))}</p>`
        : '';

  const ownerHtml = `<!DOCTYPE html>
<html lang="en">
<body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#0f172a;background:#f8fafc;padding:20px;">
  <div style="max-width:580px;margin:0 auto;background:#ffffff;border:1px solid #cbd5e1;border-top:5px solid ${meta.accent};border-radius:12px;padding:24px;">
    <p style="margin:0 0 6px 0;font-size:11px;font-weight:800;letter-spacing:1.2px;text-transform:uppercase;color:${meta.accent};">
      Skip The Shop Dispatch Alert
    </p>
    <h2 style="margin:0 0 14px 0;font-size:19px;color:#0f172a;">${escapeHtml(meta.title)}</h2>
    ${extraDetail}
    <table style="width:100%;border-collapse:collapse;font-size:13.5px;">
      <tr><td style="padding:5px 0;color:#475569;">Customer</td><td style="padding:5px 0;font-weight:700;text-align:right;">${escapeHtml(customerName)} · ${escapeHtml(phone)}</td></tr>
      <tr><td style="padding:5px 0;color:#475569;">Email</td><td style="padding:5px 0;text-align:right;">${escapeHtml(customerEmail)}</td></tr>
      <tr><td style="padding:5px 0;color:#475569;">Vehicle</td><td style="padding:5px 0;font-weight:700;text-align:right;">${escapeHtml(vehicleTitle)}${vin ? ` (VIN: ${escapeHtml(vin)})` : ''}</td></tr>
      <tr><td style="padding:5px 0;color:#475569;">Requested Slot</td><td style="padding:5px 0;font-weight:700;color:#c8102e;text-align:right;">${escapeHtml(dateStr)} @ ${escapeHtml(timeFrameStr)}</td></tr>
      <tr><td style="padding:5px 0;color:#475569;">Address</td><td style="padding:5px 0;text-align:right;">${escapeHtml(address)}</td></tr>
      <tr><td style="padding:5px 0;color:#475569;">Service</td><td style="padding:5px 0;text-align:right;">${escapeHtml(packageType)} · ${escapeHtml(oilType)}</td></tr>
      <tr><td style="padding:5px 0;color:#475569;">Parts</td><td style="padding:5px 0;text-align:right;">${escapeHtml(partsOption)}</td></tr>
      <tr><td style="padding:5px 0;color:#475569;">Quote / Base Total</td><td style="padding:5px 0;font-weight:800;text-align:right;">$${formatCurrency(totalQuote)}</td></tr>
    </table>
    <p style="margin:18px 0 0 0;font-size:13px;">
      <a href="${BUSINESS_WEBSITE_URL}/owner" style="display:inline-block;padding:10px 18px;background:#13294b;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:700;">Open Owner Dispatch Portal &rarr;</a>
    </p>
  </div>
</body>
</html>`;

  const ownerPlain =
    `${meta.title}\n` +
    `Customer: ${customerName} (${phone} / ${customerEmail})\n` +
    `Vehicle: ${vehicleTitle} ${vin ? `(VIN: ${vin})` : ''}\n` +
    `Slot: ${dateStr} at ${timeFrameStr}\n` +
    `Address: ${address}\n` +
    `Package: ${packageType} · ${oilType} · ${partsOption}\n` +
    `Owner Portal: ${BUSINESS_WEBSITE_URL}/owner`;

  let sentOwner = false;
  for (const ownerEmail of ownerRecipients) {
    const res = await deliverServerEmail({
      to: ownerEmail,
      subject: meta.title,
      html: ownerHtml,
      plainText: ownerPlain,
      replyTo: customerEmail || undefined,
      env,
      transports: params.transports,
    });
    if (res.sent) sentOwner = true;
  }

  // When a customer submits a new Estimate Request, also email them an immediate confirmation receipt!
  if (event === 'estimate_requested' && customerEmail && customerEmail.includes('@')) {
    const firstName = customerName.split(/\s+/)[0] || 'there';
    const custSubject = `Estimate Request Received (${code}) — ${vehicleTitle} | Skip The Shop L.L.C.`;
    const custHtml = `<!DOCTYPE html>
<html lang="en">
<body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#0f172a;background:#eef2f6;padding:20px;">
  <div style="max-width:580px;margin:0 auto;background:#ffffff;border:1px solid #cbd5e1;border-top:6px solid #c8102e;border-radius:14px;padding:26px;">
    <p style="margin:0 0 6px 0;font-size:11px;font-weight:800;letter-spacing:1.3px;text-transform:uppercase;color:#c8102e;">
      Skip The Shop L.L.C. · Estimate Request Received
    </p>
    <h2 style="margin:0 0 10px 0;font-size:22px;color:#0f172a;">Thanks ${escapeHtml(firstName)}! We're preparing your itemized quote.</h2>
    <p style="margin:0 0 18px 0;font-size:14px;line-height:1.6;color:#334155;">
      We received request <strong>${escapeHtml(code)}</strong> for your <strong>${escapeHtml(vehicleTitle)}</strong> (preferred window: <strong>${escapeHtml(dateStr)} at ${escapeHtml(timeFrameStr)}</strong>). No payment was charged today.
    </p>
    <div style="padding:14px 16px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;font-size:13px;line-height:1.6;color:#334155;">
      <strong style="color:#0f172a;">What happens next:</strong><br/>
      1. Our mechanic verifies your exact oil capacity, OEM filter fitment, and service zone.<br/>
      2. You'll receive an itemized quote via email and inside <strong>My Appointments</strong>.<br/>
      3. Once you approve the quote, pay your flat slot deposit online to lock in your arrival window.
    </div>
    <p style="margin:18px 0 0 0;font-size:13px;">
      <a href="${BUSINESS_WEBSITE_URL}#account/appointments" style="display:inline-block;padding:11px 20px;background:#fef2f2;border:2px solid #c8102e;color:#b91c1c;text-decoration:none;border-radius:10px;font-weight:800;">Track Status in My Appointments &rarr;</a>
    </p>
    <p style="margin:18px 0 0 0;font-size:12px;color:#64748b;">
      Questions? Reply to this email or call (Call Only): ${escapeHtml(BUSINESS_PHONE_DISPLAY)}.
    </p>
  </div>
</body>
</html>`;
    const custPlain =
      `Hi ${firstName},\n\n` +
      `We received your Skip The Shop L.L.C. estimate request (${code}) for your ${vehicleTitle} (${dateStr} at ${timeFrameStr}).\n` +
      `Once we verify your oil capacity and filter specs, we will send your itemized quote so you can review and pay your slot deposit to confirm.\n\n` +
      `Track anytime: ${BUSINESS_WEBSITE_URL}#account/appointments\n` +
      `Call Only: ${BUSINESS_PHONE_DISPLAY}`;

    await deliverServerEmail({
      to: customerEmail,
      subject: custSubject,
      html: custHtml,
      plainText: custPlain,
      env,
      transports: params.transports,
    }).catch(() => {});
  }

  return { status: 200, body: { ok: true, sent: sentOwner } };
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
    res.setHeader('Allow', 'POST, OPTIONS');
    res.status(204).end();
    return;
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST, OPTIONS');
    res.status(405).json({ error: 'Method Not Allowed. Use POST /api/notify-booking.' });
    return;
  }

  const authHeader = req.headers?.authorization || req.headers?.Authorization;
  const firebaseTokenHeader =
    req.headers?.['x-firebase-id-token'] || req.headers?.['X-Firebase-Id-Token'];
  const forwarded = req.headers?.['x-forwarded-for'];
  const clientIp =
    (Array.isArray(forwarded) ? forwarded[0] : forwarded)?.split(',')[0]?.trim() ||
    req.socket?.remoteAddress ||
    'unknown';

  const result = await executeNotifyBookingPost({
    body: req.body,
    authorizationHeader: authHeader,
    firebaseIdTokenHeader: firebaseTokenHeader,
    clientIp,
  });
  res.status(result.status).json(result.body);
}
