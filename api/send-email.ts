import nodemailer from 'nodemailer';
import {
  extractBearerJwt,
  isAuthorizedAdminCaller,
  verifyCallerFirebaseIdToken,
} from '../src/server/firebaseAdmin.ts';
import { resolveEffectiveServerEnv } from '../src/server/integrationsStore.ts';

/**
 * Server-side Automatic Customer Email Delivery API (/api/send-email)
 *
 * Security design:
 * - Strictly requires a cryptographically verified Owner/Staff Firebase ID token.
 * - Reads provider credentials exclusively from server-side process.env:
 *     Option A (Resend): RESEND_API_KEY + EMAIL_FROM (+ optional EMAIL_REPLY_TO)
 *     Option B (SMTP / Gmail App Password): SMTP_USER + SMTP_PASS (+ optional SMTP_HOST, SMTP_PORT, EMAIL_FROM)
 * - Validates single recipient email, strips CR/LF header injection, bounds HTML/text sizes,
 *   and enforces per-IP rate limiting.
 */

export type EmailProviderKind = 'resend' | 'smtp';

export interface EmailProviderConfig {
  configured: boolean;
  provider: EmailProviderKind | null;
  from: string;
  replyTo?: string;
  resendApiKey?: string;
  smtp?: {
    host: string;
    port: number;
    secure: boolean;
    user: string;
    pass: string;
  };
}

export interface SendEmailExecutionResult {
  status: number;
  body: Record<string, unknown>;
}

export interface EmailTransportPayload {
  from: string;
  to: string;
  replyTo?: string;
  subject: string;
  html: string;
  text: string;
}

export interface SendEmailTransports {
  sendViaResend?: (apiKey: string, payload: EmailTransportPayload) => Promise<{ id?: string }>;
  sendViaSmtp?: (
    smtp: NonNullable<EmailProviderConfig['smtp']>,
    payload: EmailTransportPayload
  ) => Promise<{ id?: string }>;
}

interface RateBucket {
  count: number;
  resetAt: number;
}

const RATE_WINDOW_MS = 15 * 60 * 1000;
const RATE_MAX_EMAILS = 40;
const MAX_SUBJECT_LEN = 200;
const MAX_HTML_LEN = 120_000;
const MAX_TEXT_LEN = 40_000;
const EMAIL_REGEX = /^[^\s@,;<>()[\]\\]+@[^\s@,;<>()[\]\\]+\.[^\s@,;<>()[\]\\]{2,}$/;

const rateBuckets = new Map<string, RateBucket>();

export function __resetEmailRateLimitForTests(): void {
  rateBuckets.clear();
}

export type GoogleCertsFetcher = () => Promise<Record<string, string>>;
export type FirebaseLookupFetcher = (
  idToken: string,
  apiKey: string
) => Promise<{ localId?: string; email?: string; emailVerified?: boolean } | null>;

function sanitizeHeaderValue(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\r\n\0]+/g, ' ').trim();
}

export function isValidSingleEmail(raw: string): boolean {
  if (!raw || raw.length > 254) return false;
  if (/[\r\n,;\s]/.test(raw)) return false;
  return EMAIL_REGEX.test(raw);
}

export function resolveEmailProviderConfig(
  env: Record<string, string | undefined> = process.env
): EmailProviderConfig {
  const resendApiKey = (env.RESEND_API_KEY || '').trim();
  const smtpUser = (env.SMTP_USER || '').trim();
  const smtpPass = (env.SMTP_PASS || '').trim();
  const rawSmtpHost = (env.SMTP_HOST || '').trim();
  const rawSmtpPort = Number((env.SMTP_PORT || '').trim());
  const rawFrom = sanitizeHeaderValue(env.EMAIL_FROM || '');
  const rawReplyTo = sanitizeHeaderValue(env.EMAIL_REPLY_TO || '');
  const replyTo = rawReplyTo && isValidSingleEmail(rawReplyTo) ? rawReplyTo : undefined;

  if (resendApiKey) {
    return {
      configured: true,
      provider: 'resend',
      from: rawFrom || 'Skip The Shop L.L.C. <onboarding@resend.dev>',
      replyTo,
      resendApiKey,
    };
  }

  const inferredHost =
    rawSmtpHost ||
    (smtpUser.toLowerCase().endsWith('@gmail.com') ? 'smtp.gmail.com' : '');

  if (inferredHost && smtpUser && smtpPass) {
    const port = Number.isFinite(rawSmtpPort) && rawSmtpPort > 0 ? rawSmtpPort : 465;
    const secure = port === 465;
    return {
      configured: true,
      provider: 'smtp',
      from: rawFrom || `Skip The Shop L.L.C. <${smtpUser}>`,
      replyTo: replyTo || (isValidSingleEmail(smtpUser) ? smtpUser : undefined),
      smtp: {
        host: inferredHost,
        port,
        secure,
        user: smtpUser,
        pass: smtpPass,
      },
    };
  }

  return {
    configured: false,
    provider: null,
    from: '',
  };
}

function checkAndIncrementRateLimit(clientIp: string, now: number): boolean {
  const bucket = rateBuckets.get(clientIp);
  if (!bucket || now > bucket.resetAt) {
    rateBuckets.set(clientIp, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return true;
  }
  if (bucket.count >= RATE_MAX_EMAILS) {
    return false;
  }
  bucket.count += 1;
  return true;
}

async function defaultSendViaResend(
  apiKey: string,
  payload: EmailTransportPayload
): Promise<{ id?: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: payload.from,
        to: [payload.to],
        reply_to: payload.replyTo,
        subject: payload.subject,
        html: payload.html,
        text: payload.text,
      }),
    });

    const data = (await res.json().catch(() => ({}))) as {
      id?: string;
      message?: string;
      error?: { message?: string };
    };

    if (!res.ok) {
      const errMsg =
        data?.message || data?.error?.message || `Email provider returned HTTP ${res.status}.`;
      throw new Error(errMsg);
    }

    return { id: data.id };
  } finally {
    clearTimeout(timer);
  }
}

async function defaultSendViaSmtp(
  smtp: NonNullable<EmailProviderConfig['smtp']>,
  payload: EmailTransportPayload
): Promise<{ id?: string }> {
  const transporter = nodemailer.createTransport({
    host: smtp.host,
    port: smtp.port,
    secure: smtp.secure,
    auth: {
      user: smtp.user,
      pass: smtp.pass,
    },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  });

  const info = await transporter.sendMail({
    from: payload.from,
    to: payload.to,
    replyTo: payload.replyTo,
    subject: payload.subject,
    html: payload.html,
    text: payload.text,
  });

  return { id: info.messageId };
}

export async function deliverServerEmail(params: {
  to: string;
  subject: string;
  html: string;
  plainText?: string;
  replyTo?: string;
  env?: Record<string, string | undefined>;
  transports?: SendEmailTransports;
}): Promise<{
  sent: boolean;
  configured: boolean;
  provider: EmailProviderKind | null;
  messageId?: string | null;
  error?: string;
}> {
  const config = resolveEmailProviderConfig(params.env);
  if (!config.configured || !config.provider) {
    return {
      sent: false,
      configured: false,
      provider: null,
      error:
        'Automatic email delivery is not configured yet. Add RESEND_API_KEY + EMAIL_FROM (or Gmail SMTP_USER + SMTP_PASS) in your server Environment Variables.',
    };
  }

  const cleanTo = sanitizeHeaderValue(params.to);
  const cleanSubject = sanitizeHeaderValue(params.subject).slice(0, MAX_SUBJECT_LEN);
  if (!isValidSingleEmail(cleanTo) || !cleanSubject || !params.html) {
    return {
      sent: false,
      configured: true,
      provider: config.provider,
      error: 'Invalid email recipient, subject, or HTML content.',
    };
  }

  const cleanReplyTo = sanitizeHeaderValue(params.replyTo);
  const payload: EmailTransportPayload = {
    from: config.from,
    to: cleanTo,
    replyTo:
      cleanReplyTo && isValidSingleEmail(cleanReplyTo) ? cleanReplyTo : config.replyTo,
    subject: cleanSubject,
    html: params.html.slice(0, MAX_HTML_LEN),
    text: (params.plainText || cleanSubject).slice(0, MAX_TEXT_LEN),
  };

  try {
    let result: { id?: string };
    if (config.provider === 'resend' && config.resendApiKey) {
      const sendResend = params.transports?.sendViaResend ?? defaultSendViaResend;
      result = await sendResend(config.resendApiKey, payload);
    } else if (config.provider === 'smtp' && config.smtp) {
      const sendSmtp = params.transports?.sendViaSmtp ?? defaultSendViaSmtp;
      result = await sendSmtp(config.smtp, payload);
    } else {
      throw new Error('Email provider configuration is incomplete.');
    }

    return {
      sent: true,
      configured: true,
      provider: config.provider,
      messageId: result.id || null,
    };
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : 'Could not send email right now.';
    return {
      sent: false,
      configured: true,
      provider: config.provider,
      error: `Email delivery failed: ${rawMsg.slice(0, 220)}`,
    };
  }
}

export async function verifyFirebaseOwnerIdToken(params: {
  idToken: string | null;
  env?: Record<string, string | undefined>;
  now?: number;
  fetchGoogleCerts?: GoogleCertsFetcher;
  lookupFirebaseUser?: FirebaseLookupFetcher;
}): Promise<{ valid: boolean; reason?: string }> {
  const verified = await verifyCallerFirebaseIdToken(params);
  if (!verified.valid) {
    return { valid: false, reason: verified.reason };
  }
  if (!verified.emailVerified) {
    return { valid: false, reason: 'email_unverified' };
  }
  const isAdmin = await isAuthorizedAdminCaller({
    caller: verified,
    idToken: params.idToken,
    env: params.env,
    checkFirestoreAdmin: !params.fetchGoogleCerts && !params.lookupFirebaseUser,
  });
  if (!isAdmin) {
    return { valid: false, reason: 'email_mismatch' };
  }
  return { valid: true };
}

export async function executeSendEmailStatus(params: {
  authorizationHeader?: string | string[];
  firebaseIdTokenHeader?: string | string[];
  env?: Record<string, string | undefined>;
  now?: number;
  fetchGoogleCerts?: GoogleCertsFetcher;
  lookupFirebaseUser?: FirebaseLookupFetcher;
}): Promise<SendEmailExecutionResult> {
  const idToken = extractBearerJwt(params.authorizationHeader, params.firebaseIdTokenHeader);
  const verified = await verifyFirebaseOwnerIdToken({
    idToken,
    env: params.env,
    now: params.now,
    fetchGoogleCerts: params.fetchGoogleCerts,
    lookupFirebaseUser: params.lookupFirebaseUser,
  });
  if (!verified.valid) {
    return {
      status: 401,
      body: {
        error: 'Owner Portal Google Sign-In required.',
        reason: verified.reason || 'unauthorized',
      },
    };
  }

  const effectiveEnv = await resolveEffectiveServerEnv(params.env);
  const config = resolveEmailProviderConfig(effectiveEnv);
  return {
    status: 200,
    body: {
      configured: config.configured,
      provider: config.provider,
    },
  };
}

export async function executeSendEmailPost(params: {
  body: unknown;
  authorizationHeader?: string | string[];
  firebaseIdTokenHeader?: string | string[];
  clientIp: string;
  env?: Record<string, string | undefined>;
  now?: number;
  transports?: SendEmailTransports;
  fetchGoogleCerts?: GoogleCertsFetcher;
  lookupFirebaseUser?: FirebaseLookupFetcher;
}): Promise<SendEmailExecutionResult> {
  const now = params.now ?? Date.now();
  const bodyObj =
    params.body && typeof params.body === 'object' && !Array.isArray(params.body)
      ? (params.body as Record<string, unknown>)
      : {};

  const idToken = extractBearerJwt(
    params.authorizationHeader,
    params.firebaseIdTokenHeader,
    bodyObj.firebaseIdToken
  );

  const verified = await verifyFirebaseOwnerIdToken({
    idToken,
    env: params.env,
    now,
    fetchGoogleCerts: params.fetchGoogleCerts,
    lookupFirebaseUser: params.lookupFirebaseUser,
  });
  if (!verified.valid) {
    const reason = verified.reason || 'unauthorized';
    return {
      status: 401,
      body: {
        error: `Authorized Owner Google Sign-In required to send customer emails (${reason}).`,
        reason,
      },
    };
  }

  if (!checkAndIncrementRateLimit(params.clientIp, now)) {
    return {
      status: 429,
      body: { error: 'Email rate limit reached. Please wait a few minutes and try again.' },
    };
  }

  const to = sanitizeHeaderValue(bodyObj.to);
  const subject = sanitizeHeaderValue(bodyObj.subject);
  const html = typeof bodyObj.html === 'string' ? bodyObj.html.trim() : '';
  const plainText =
    typeof bodyObj.plainText === 'string' ? bodyObj.plainText.trim().slice(0, MAX_TEXT_LEN) : '';
  const requestedReplyTo = sanitizeHeaderValue(bodyObj.replyTo);

  if (!isValidSingleEmail(to)) {
    return {
      status: 400,
      body: { error: 'A valid single recipient email address is required.' },
    };
  }
  if (!subject || subject.length > MAX_SUBJECT_LEN) {
    return {
      status: 400,
      body: { error: `Subject must be between 1 and ${MAX_SUBJECT_LEN} characters.` },
    };
  }
  if (!html || html.length > MAX_HTML_LEN) {
    return {
      status: 400,
      body: { error: 'Email HTML body is missing or exceeds maximum allowed size.' },
    };
  }
  if (requestedReplyTo && !isValidSingleEmail(requestedReplyTo)) {
    return {
      status: 400,
      body: { error: 'Invalid reply-to email address.' },
    };
  }

  const effectiveEnv = await resolveEffectiveServerEnv(params.env);
  const delivered = await deliverServerEmail({
    to,
    subject,
    html,
    plainText: plainText || subject,
    replyTo: requestedReplyTo || undefined,
    env: effectiveEnv,
    transports: params.transports,
  });

  if (!delivered.configured) {
    return {
      status: 503,
      body: {
        sent: false,
        configured: false,
        provider: null,
        error: delivered.error,
      },
    };
  }

  if (!delivered.sent) {
    return {
      status: 502,
      body: {
        sent: false,
        configured: true,
        provider: delivered.provider,
        error: delivered.error,
      },
    };
  }

  return {
    status: 200,
    body: {
      sent: true,
      configured: true,
      provider: delivered.provider,
      messageId: delivered.messageId || null,
    },
  };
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

  const authHeader = req.headers?.authorization || req.headers?.Authorization;
  const firebaseTokenHeader =
    req.headers?.['x-firebase-id-token'] || req.headers?.['X-Firebase-Id-Token'];

  if (req.method === 'GET') {
    const result = await executeSendEmailStatus({
      authorizationHeader: authHeader,
      firebaseIdTokenHeader: firebaseTokenHeader,
    });
    res.status(result.status).json(result.body);
    return;
  }

  if (req.method === 'POST') {
    const forwarded = req.headers?.['x-forwarded-for'];
    const clientIp =
      (Array.isArray(forwarded) ? forwarded[0] : forwarded)?.split(',')[0]?.trim() ||
      req.socket?.remoteAddress ||
      'unknown';

    const result = await executeSendEmailPost({
      body: req.body,
      authorizationHeader: authHeader,
      firebaseIdTokenHeader: firebaseTokenHeader,
      clientIp,
    });
    res.status(result.status).json(result.body);
    return;
  }

  res.setHeader('Allow', 'GET, POST, OPTIONS');
  res.status(405).json({ error: 'Method Not Allowed. Use GET or POST /api/send-email.' });
}
