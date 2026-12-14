import crypto from 'node:crypto';
import nodemailer from 'nodemailer';

/**
 * Server-side Automatic Customer Email Delivery API (/api/send-email)
 *
 * Security design:
 * - Strictly requires a server-verified Owner Portal Bearer token (prevents open spam relay).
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

const RATE_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const RATE_MAX_EMAILS = 40;
const MAX_SUBJECT_LEN = 200;
const MAX_HTML_LEN = 120_000;
const MAX_TEXT_LEN = 40_000;
const EMAIL_REGEX = /^[^\s@,;<>()[\]\\]+@[^\s@,;<>()[\]\\]+\.[^\s@,;<>()[\]\\]{2,}$/;

const rateBuckets = new Map<string, RateBucket>();

const FIREBASE_GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
const DEFAULT_FIREBASE_PROJECT_ID = 'gen-lang-client-0671687759';
const DEFAULT_OWNER_EMAIL = 'marleygaubain@gmail.com';

let cachedGoogleCerts: { certs: Record<string, string>; expiresAt: number } | null = null;

/** Exposed strictly for deterministic unit testing. */
export function __resetEmailRateLimitForTests(): void {
  rateBuckets.clear();
  cachedGoogleCerts = null;
}

export type OwnerTokenVerifier = (
  token: string | null,
  now?: number
) => { valid: boolean };

export type GoogleCertsFetcher = () => Promise<Record<string, string>>;

function timingSafeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    const hashA = crypto.createHash('sha256').update(bufA).digest();
    const hashB = crypto.createHash('sha256').update(bufB).digest();
    crypto.timingSafeEqual(hashA, hashB);
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

function getHeaderString(value?: string | string[]): string | null {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function extractOwnerHmacBearerToken(authorizationHeader?: string | string[]): string | null {
  const headerVal = getHeaderString(authorizationHeader);
  if (!headerVal) return null;
  const match = headerVal.match(/^Bearer\s+([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/);
  return match ? match[1] : null;
}

function extractJwtBearerToken(authorizationHeader?: string | string[]): string | null {
  const headerVal = getHeaderString(authorizationHeader);
  if (!headerVal) return null;
  const match = headerVal.match(/^Bearer\s+([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/);
  return match ? match[1] : null;
}

function extractFirebaseIdToken(
  firebaseIdTokenHeader?: string | string[],
  authorizationHeader?: string | string[]
): string | null {
  const direct = getHeaderString(firebaseIdTokenHeader);
  if (direct && /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(direct)) {
    return direct;
  }
  return extractJwtBearerToken(authorizationHeader);
}

function getStatelessOwnerSecret(
  env: Record<string, string | undefined> = process.env
): Buffer | null {
  const envSecret = (env.OWNER_SESSION_SECRET || '').trim();
  if (envSecret.length >= 16) {
    return crypto.createHash('sha256').update(envSecret).digest();
  }
  const envUser = (env.OWNER_PORTAL_USERNAME || '').trim();
  const envPass = (env.OWNER_PORTAL_PASSWORD || '').trim();
  if (envUser && envPass) {
    return crypto
      .createHash('sha256')
      .update(`sts-owner-session-v1:${envUser.toLowerCase()}:${envPass}`)
      .digest();
  }
  return null;
}

function verifyStatelessOwnerToken(
  token: string | null,
  env: Record<string, string | undefined> = process.env,
  now = Date.now()
): { valid: boolean } {
  if (!token) return { valid: false };
  const secret = getStatelessOwnerSecret(env);
  if (!secret) return { valid: false };

  const parts = token.split('.');
  if (parts.length !== 2) return { valid: false };
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return { valid: false };

  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(payloadB64)
    .digest('base64url');
  if (!timingSafeStringEqual(sigB64, expectedSig)) {
    return { valid: false };
  }

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      sub?: unknown;
      role?: unknown;
      jti?: unknown;
      exp?: unknown;
    };
    if (
      parsed.role !== 'owner' ||
      typeof parsed.sub !== 'string' ||
      typeof parsed.jti !== 'string' ||
      typeof parsed.exp !== 'number'
    ) {
      return { valid: false };
    }
    if (parsed.exp <= now) return { valid: false };
    return { valid: true };
  } catch {
    return { valid: false };
  }
}

async function fetchGooglePublicCerts(now: number, forceRefresh = false): Promise<Record<string, string>> {
  if (!forceRefresh && cachedGoogleCerts && cachedGoogleCerts.expiresAt > now) {
    return cachedGoogleCerts.certs;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8_000);
  try {
    const res = await fetch(FIREBASE_GOOGLE_CERTS_URL, {
      method: 'GET',
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`Could not fetch Google signing certificates (HTTP ${res.status}).`);
    }
    const certs = (await res.json()) as Record<string, string>;
    const cacheControl = res.headers.get('cache-control') || '';
    const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
    const maxAgeSec = maxAgeMatch ? Math.max(60, Math.min(86_400, Number(maxAgeMatch[1]))) : 3600;
    cachedGoogleCerts = {
      certs,
      expiresAt: now + maxAgeSec * 1000,
    };
    return certs;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Cryptographically verifies a Firebase Auth RS256 ID token against Google's official X.509
 * public certificates and confirms the caller is the verified owner account.
 */
export async function verifyFirebaseOwnerIdToken(params: {
  idToken: string | null;
  env?: Record<string, string | undefined>;
  now?: number;
  fetchGoogleCerts?: GoogleCertsFetcher;
}): Promise<{ valid: boolean }> {
  const { idToken } = params;
  if (!idToken) return { valid: false };

  const parts = idToken.split('.');
  if (parts.length !== 3) return { valid: false };
  const [headerB64, payloadB64, sigB64] = parts;
  if (!headerB64 || !payloadB64 || !sigB64) return { valid: false };

  let header: { alg?: unknown; kid?: unknown };
  let payload: {
    aud?: unknown;
    iss?: unknown;
    sub?: unknown;
    exp?: unknown;
    iat?: unknown;
    email?: unknown;
    email_verified?: unknown;
  };
  try {
    header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8'));
    payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
  } catch {
    return { valid: false };
  }

  // Strictly require RS256 and a string key ID (blocks alg:none / HS256 downgrade attacks)
  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid.trim()) {
    return { valid: false };
  }

  const now = params.now ?? Date.now();
  const nowSec = Math.floor(now / 1000);
  const env = params.env ?? process.env;
  const projectId = (env.FIREBASE_PROJECT_ID || DEFAULT_FIREBASE_PROJECT_ID).trim();
  const ownerEmail = (env.OWNER_EMAIL || DEFAULT_OWNER_EMAIL).trim().toLowerCase();

  if (
    payload.aud !== projectId ||
    payload.iss !== `https://securetoken.google.com/${projectId}` ||
    typeof payload.sub !== 'string' ||
    payload.sub.length === 0 ||
    typeof payload.exp !== 'number' ||
    payload.exp <= nowSec ||
    typeof payload.iat !== 'number' ||
    payload.iat > nowSec + 300 ||
    payload.email_verified !== true ||
    typeof payload.email !== 'string' ||
    payload.email.trim().toLowerCase() !== ownerEmail
  ) {
    return { valid: false };
  }

  try {
    let certs = params.fetchGoogleCerts
      ? await params.fetchGoogleCerts()
      : await fetchGooglePublicCerts(now, false);
    let certPem = certs[header.kid];
    if (!certPem && !params.fetchGoogleCerts) {
      // Handle Google public key rotation seamlessly
      certs = await fetchGooglePublicCerts(now, true);
      certPem = certs[header.kid];
    }
    if (!certPem || typeof certPem !== 'string') {
      return { valid: false };
    }

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${payloadB64}`);
    verifier.end();
    const sigBuf = Buffer.from(sigB64, 'base64url');
    return { valid: verifier.verify(certPem, sigBuf) };
  } catch {
    return { valid: false };
  }
}

async function verifyOwnerRequest(params: {
  authorizationHeader?: string | string[];
  firebaseIdTokenHeader?: string | string[];
  env?: Record<string, string | undefined>;
  now: number;
  verifyToken?: OwnerTokenVerifier;
  fetchGoogleCerts?: GoogleCertsFetcher;
}): Promise<{ valid: boolean }> {
  const ownerToken = extractOwnerHmacBearerToken(params.authorizationHeader);
  if (ownerToken) {
    const hmacResult = params.verifyToken
      ? params.verifyToken(ownerToken, params.now)
      : verifyStatelessOwnerToken(ownerToken, params.env, params.now);
    if (hmacResult.valid) {
      return { valid: true };
    }
  }

  const firebaseIdToken = extractFirebaseIdToken(
    params.firebaseIdTokenHeader,
    params.authorizationHeader
  );
  if (firebaseIdToken) {
    return verifyFirebaseOwnerIdToken({
      idToken: firebaseIdToken,
      env: params.env,
      now: params.now,
      fetchGoogleCerts: params.fetchGoogleCerts,
    });
  }

  return { valid: false };
}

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

export async function executeSendEmailStatus(params: {
  authorizationHeader?: string | string[];
  firebaseIdTokenHeader?: string | string[];
  env?: Record<string, string | undefined>;
  now?: number;
  verifyToken?: OwnerTokenVerifier;
  fetchGoogleCerts?: GoogleCertsFetcher;
}): Promise<SendEmailExecutionResult> {
  const now = params.now ?? Date.now();
  const verified = await verifyOwnerRequest({
    authorizationHeader: params.authorizationHeader,
    firebaseIdTokenHeader: params.firebaseIdTokenHeader,
    env: params.env,
    now,
    verifyToken: params.verifyToken,
    fetchGoogleCerts: params.fetchGoogleCerts,
  });
  if (!verified.valid) {
    return {
      status: 401,
      body: { error: 'Owner Portal authentication required.' },
    };
  }

  const config = resolveEmailProviderConfig(params.env);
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
  verifyToken?: OwnerTokenVerifier;
  fetchGoogleCerts?: GoogleCertsFetcher;
}): Promise<SendEmailExecutionResult> {
  const now = params.now ?? Date.now();
  const verified = await verifyOwnerRequest({
    authorizationHeader: params.authorizationHeader,
    firebaseIdTokenHeader: params.firebaseIdTokenHeader,
    env: params.env,
    now,
    verifyToken: params.verifyToken,
    fetchGoogleCerts: params.fetchGoogleCerts,
  });
  if (!verified.valid) {
    return {
      status: 401,
      body: {
        error:
          'Owner authentication required to send customer emails. Sign in with your Owner Google Account and try again.',
      },
    };
  }

  if (!checkAndIncrementRateLimit(params.clientIp, now)) {
    return {
      status: 429,
      body: { error: 'Email rate limit reached. Please wait a few minutes and try again.' },
    };
  }

  const bodyObj =
    params.body && typeof params.body === 'object' && !Array.isArray(params.body)
      ? (params.body as Record<string, unknown>)
      : {};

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

  const config = resolveEmailProviderConfig(params.env);
  if (!config.configured || !config.provider) {
    return {
      status: 503,
      body: {
        sent: false,
        configured: false,
        provider: null,
        error:
          'Automatic email delivery is not configured yet. Add RESEND_API_KEY + EMAIL_FROM (or Gmail SMTP_USER + SMTP_PASS) in your server Environment Variables.',
      },
    };
  }

  const payload: EmailTransportPayload = {
    from: config.from,
    to,
    replyTo: requestedReplyTo || config.replyTo,
    subject,
    html,
    text: plainText || subject,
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
      status: 200,
      body: {
        sent: true,
        configured: true,
        provider: config.provider,
        messageId: result.id || null,
      },
    };
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : 'Could not send email right now.';
    return {
      status: 502,
      body: {
        sent: false,
        configured: true,
        provider: config.provider,
        error: `Email delivery failed: ${rawMsg.slice(0, 220)}`,
      },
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

/**
 * Vercel Serverless Function entrypoint for GET/POST /api/send-email
 */
export default async function handler(req: ServerlessRequest, res: ServerlessResponse) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'OPTIONS') {
    res.setHeader('Allow', 'GET, POST, OPTIONS');
    res.status(204).end();
    return;
  }

  const authHeader = req.headers?.authorization || req.headers?.Authorization;
  const firebaseIdTokenHeader =
    req.headers?.['x-firebase-id-token'] || req.headers?.['X-Firebase-Id-Token'];

  if (req.method === 'GET') {
    const result = await executeSendEmailStatus({
      authorizationHeader: authHeader,
      firebaseIdTokenHeader,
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
      firebaseIdTokenHeader,
      clientIp,
    });
    res.status(result.status).json(result.body);
    return;
  }

  res.setHeader('Allow', 'GET, POST, OPTIONS');
  res.status(405).json({ error: 'Method Not Allowed. Use GET or POST /api/send-email.' });
}
