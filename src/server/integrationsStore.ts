import crypto from 'node:crypto';
import { FieldValue } from 'firebase-admin/firestore';
import {
  getAdminFirestoreDb,
  getRepoFirebaseConfig,
  hasLikelyAdminWriteCredentials,
} from './firebaseAdmin.ts';

export type IntegrationKeySource = 'portal' | 'env' | 'none';
export type EncryptionStorageMode = 'aes-256-gcm' | 'firestore-iam-only';

export type SecretIntegrationField =
  | 'stripeSecretKey'
  | 'stripeWebhookSecret'
  | 'resendApiKey'
  | 'smtpPass'
  | 'geminiApiKey';

export type PlainIntegrationField =
  | 'emailFrom'
  | 'emailReplyTo'
  | 'smtpHost'
  | 'smtpPort'
  | 'smtpUser';

export type AnyIntegrationField = SecretIntegrationField | PlainIntegrationField;

export interface IntegrationSecretsPlain {
  stripeSecretKey: string;
  stripeWebhookSecret: string;
  resendApiKey: string;
  emailFrom: string;
  emailReplyTo: string;
  smtpHost: string;
  smtpPort: string;
  smtpUser: string;
  smtpPass: string;
  geminiApiKey: string;
}

interface EncryptedEnvelope {
  v: 1;
  alg: 'aes-256-gcm';
  iv: string;
  tag: string;
  ct: string;
}

interface IamOnlyEnvelope {
  v: 1;
  alg: 'iam-only';
  pt: string;
}

type StoredSecretEnvelope = EncryptedEnvelope | IamOnlyEnvelope;

export interface StoredIntegrationsDoc {
  secrets?: Partial<Record<SecretIntegrationField, StoredSecretEnvelope | null>>;
  emailFrom?: string;
  emailReplyTo?: string;
  smtpHost?: string;
  smtpPort?: string;
  smtpUser?: string;
  updatedAt?: unknown;
  updatedByEmail?: string;
}

export interface MaskedSecretFieldSummary {
  configured: boolean;
  source: IntegrationKeySource;
  masked: string;
  hasPortalOverride: boolean;
  hasEnvFallback: boolean;
  decryptionError?: boolean;
}

export interface OwnerIntegrationsSummary {
  adminWriteReady: boolean;
  encryptionMode: EncryptionStorageMode;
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

export const PRIVATE_CONFIG_COLLECTION = 'privateConfig';
export const INTEGRATIONS_DOC_ID = 'integrations';

export const SECRET_FIELDS: SecretIntegrationField[] = [
  'stripeSecretKey',
  'stripeWebhookSecret',
  'resendApiKey',
  'smtpPass',
  'geminiApiKey',
];

export const PLAIN_FIELDS: PlainIntegrationField[] = [
  'emailFrom',
  'emailReplyTo',
  'smtpHost',
  'smtpPort',
  'smtpUser',
];

const ENV_KEY_MAP: Record<AnyIntegrationField, string> = {
  stripeSecretKey: 'STRIPE_SECRET_KEY',
  stripeWebhookSecret: 'STRIPE_WEBHOOK_SECRET',
  resendApiKey: 'RESEND_API_KEY',
  emailFrom: 'EMAIL_FROM',
  emailReplyTo: 'EMAIL_REPLY_TO',
  smtpHost: 'SMTP_HOST',
  smtpPort: 'SMTP_PORT',
  smtpUser: 'SMTP_USER',
  smtpPass: 'SMTP_PASS',
  geminiApiKey: 'GEMINI_API_KEY',
};

const CACHE_TTL_MS = 30_000;
let cachedPortalValues: {
  values: Partial<IntegrationSecretsPlain>;
  decryptionErrors: Partial<Record<SecretIntegrationField, boolean>>;
  updatedAt: number | null;
  updatedByEmail: string;
  expiresAt: number;
} | null = null;

export function invalidateIntegrationsCache(): void {
  cachedPortalValues = null;
}

function stripHeaderControls(raw: string): string {
  return raw.replace(/[\r\n\0]+/g, ' ').trim();
}

export function deriveIntegrationsEncryptionKey(
  env: Record<string, string | undefined> = process.env
): { key: Buffer | null; mode: EncryptionStorageMode } {
  const explicit = (env.INTEGRATIONS_ENCRYPTION_KEY || '').trim();
  const cfg = getRepoFirebaseConfig(env);
  const salt = Buffer.from(`sts:${cfg.projectId}:${cfg.firestoreDatabaseId}`, 'utf8');
  const info = Buffer.from('skip-the-shop-owner-integrations-aes256gcm-v1', 'utf8');

  if (explicit.length >= 16) {
    const derived = Buffer.from(crypto.hkdfSync('sha256', Buffer.from(explicit, 'utf8'), salt, info, 32));
    return { key: derived, mode: 'aes-256-gcm' };
  }

  const saJson = (env.FIREBASE_SERVICE_ACCOUNT_JSON || '').trim();
  if (saJson) {
    try {
      const parsed = JSON.parse(saJson) as { private_key?: string };
      if (typeof parsed.private_key === 'string' && parsed.private_key.trim().length >= 32) {
        const derived = Buffer.from(
          crypto.hkdfSync('sha256', Buffer.from(parsed.private_key.trim(), 'utf8'), salt, info, 32)
        );
        return { key: derived, mode: 'aes-256-gcm' };
      }
    } catch {
      // Ignore malformed JSON; handled elsewhere
    }
  }

  return { key: null, mode: 'firestore-iam-only' };
}

export function encryptSecretEnvelope(
  plaintext: string,
  env: Record<string, string | undefined> = process.env
): StoredSecretEnvelope {
  const { key } = deriveIntegrationsEncryptionKey(env);
  if (!key) {
    return { v: 1, alg: 'iam-only', pt: plaintext };
  }
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    v: 1,
    alg: 'aes-256-gcm',
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    ct: encrypted.toString('base64'),
  };
}

export function decryptSecretEnvelope(
  envelope: unknown,
  env: Record<string, string | undefined> = process.env
): { ok: true; value: string } | { ok: false; reason: string } {
  if (!envelope || typeof envelope !== 'object') {
    return { ok: true, value: '' };
  }
  const rec = envelope as Partial<StoredSecretEnvelope>;
  if (rec.alg === 'iam-only' && typeof rec.pt === 'string') {
    return { ok: true, value: rec.pt };
  }
  if (
    rec.alg === 'aes-256-gcm' &&
    typeof rec.iv === 'string' &&
    typeof rec.tag === 'string' &&
    typeof rec.ct === 'string'
  ) {
    const { key } = deriveIntegrationsEncryptionKey(env);
    if (!key) {
      return {
        ok: false,
        reason: 'Missing encryption key (INTEGRATIONS_ENCRYPTION_KEY or FIREBASE_SERVICE_ACCOUNT_JSON).',
      };
    }
    try {
      const decipher = crypto.createDecipheriv(
        'aes-256-gcm',
        key,
        Buffer.from(rec.iv, 'base64')
      );
      decipher.setAuthTag(Buffer.from(rec.tag, 'base64'));
      const plain = Buffer.concat([
        decipher.update(Buffer.from(rec.ct, 'base64')),
        decipher.final(),
      ]).toString('utf8');
      return { ok: true, value: plain };
    } catch {
      return {
        ok: false,
        reason: 'Encrypted key could not be decrypted with the current server key — re-enter it to re-encrypt.',
      };
    }
  }
  return { ok: false, reason: 'Unrecognized secret envelope format.' };
}

export function maskSecretValue(raw: string, field?: SecretIntegrationField): string {
  const clean = (raw || '').trim();
  if (!clean) return '';
  const suffix = clean.length >= 8 ? clean.slice(-4) : '';
  if (field === 'smtpPass') {
    return suffix ? `••••••••${suffix}` : '••••••••';
  }
  const prefixMatch = clean.match(/^(sk_live_|sk_test_|rk_live_|rk_test_|whsec_|re_|AIza)/);
  if (prefixMatch) {
    return `${prefixMatch[1]}••••${suffix}`;
  }
  if (clean.length <= 8) return '••••••••';
  return `${clean.slice(0, 4)}••••${suffix}`;
}

export function validateIntegrationFieldUpdate(
  field: AnyIntegrationField,
  rawVal: string
): { valid: true; normalized: string } | { valid: false; error: string } {
  const trimmed = rawVal.trim();
  if (!trimmed) {
    return { valid: true, normalized: '' };
  }
  if (/[\r\n\0]/.test(trimmed)) {
    return { valid: false, error: `Invalid control characters in ${field}.` };
  }

  switch (field) {
    case 'stripeSecretKey': {
      if (
        !/^(sk_live_|sk_test_|rk_live_|rk_test_)[A-Za-z0-9_]{10,240}$/.test(trimmed)
      ) {
        return {
          valid: false,
          error:
            'Stripe Secret Key must start with sk_live_, sk_test_, rk_live_, or rk_test_ with no spaces.',
        };
      }
      return { valid: true, normalized: trimmed };
    }
    case 'stripeWebhookSecret': {
      if (!/^whsec_[A-Za-z0-9_]{10,240}$/.test(trimmed)) {
        return {
          valid: false,
          error: 'Stripe Webhook Secret must start with whsec_ with no spaces.',
        };
      }
      return { valid: true, normalized: trimmed };
    }
    case 'resendApiKey': {
      if (!/^re_[A-Za-z0-9_-]{10,240}$/.test(trimmed)) {
        return {
          valid: false,
          error: 'Resend API Key must start with re_ with no spaces.',
        };
      }
      return { valid: true, normalized: trimmed };
    }
    case 'geminiApiKey': {
      if (trimmed.length < 20 || trimmed.length > 200 || /\s/.test(trimmed)) {
        return {
          valid: false,
          error: 'Gemini API Key must be a valid Google AI Studio key (no spaces).',
        };
      }
      return { valid: true, normalized: trimmed };
    }
    case 'smtpPass': {
      if (trimmed.length > 200) {
        return { valid: false, error: 'SMTP password exceeds maximum allowed length (200 chars).' };
      }
      return { valid: true, normalized: trimmed };
    }
    case 'emailFrom': {
      const clean = stripHeaderControls(trimmed);
      if (clean.length > 180 || !clean.includes('@')) {
        return {
          valid: false,
          error: 'From Email must include a valid email address (e.g. Skip The Shop <quotes@skiptheshop.site>).',
        };
      }
      return { valid: true, normalized: clean };
    }
    case 'emailReplyTo': {
      if (
        trimmed.length > 160 ||
        !/^[^\s@,;<>()[\]\\]+@[^\s@,;<>()[\]\\]+\.[^\s@,;<>()[\]\\]{2,}$/.test(trimmed)
      ) {
        return { valid: false, error: 'Reply-To must be a valid single email address.' };
      }
      return { valid: true, normalized: trimmed };
    }
    case 'smtpHost': {
      if (!/^[a-zA-Z0-9.-]{3,120}$/.test(trimmed)) {
        return { valid: false, error: 'SMTP Host must be a valid hostname (e.g. smtp.gmail.com).' };
      }
      return { valid: true, normalized: trimmed.toLowerCase() };
    }
    case 'smtpPort': {
      const port = Number(trimmed);
      if (!Number.isInteger(port) || port < 1 || port > 65535) {
        return { valid: false, error: 'SMTP Port must be a number between 1 and 65535 (e.g. 465 or 587).' };
      }
      return { valid: true, normalized: String(port) };
    }
    case 'smtpUser': {
      const clean = stripHeaderControls(trimmed);
      if (clean.length > 160) {
        return { valid: false, error: 'SMTP username exceeds maximum length (160 chars).' };
      }
      return { valid: true, normalized: clean };
    }
  }
}

function toTimestampMillis(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (val && typeof val === 'object' && 'toMillis' in val && typeof (val as { toMillis: unknown }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  if (val && typeof val === 'object' && 'seconds' in val) {
    const secs = Number((val as { seconds?: unknown }).seconds);
    return Number.isFinite(secs) ? secs * 1000 : null;
  }
  return null;
}

export async function loadPortalIntegrationsFromFirestore(params?: {
  env?: Record<string, string | undefined>;
  forceRefresh?: boolean;
}): Promise<{
  values: Partial<IntegrationSecretsPlain>;
  decryptionErrors: Partial<Record<SecretIntegrationField, boolean>>;
  updatedAt: number | null;
  updatedByEmail: string;
}> {
  const env = params?.env ?? process.env;
  const isDefaultProcessEnv = !params?.env || params.env === process.env;

  if (!hasLikelyAdminWriteCredentials(env)) {
    return { values: {}, decryptionErrors: {}, updatedAt: null, updatedByEmail: '' };
  }

  const now = Date.now();
  if (isDefaultProcessEnv && !params?.forceRefresh && cachedPortalValues && now < cachedPortalValues.expiresAt) {
    return {
      values: { ...cachedPortalValues.values },
      decryptionErrors: { ...cachedPortalValues.decryptionErrors },
      updatedAt: cachedPortalValues.updatedAt,
      updatedByEmail: cachedPortalValues.updatedByEmail,
    };
  }

  try {
    const db = getAdminFirestoreDb(env);
    const snap = await db.collection(PRIVATE_CONFIG_COLLECTION).doc(INTEGRATIONS_DOC_ID).get();
    if (!snap.exists) {
      const empty = { values: {}, decryptionErrors: {}, updatedAt: null, updatedByEmail: '' };
      if (isDefaultProcessEnv) {
        cachedPortalValues = { ...empty, expiresAt: now + CACHE_TTL_MS };
      }
      return empty;
    }

    const docData = (snap.data() || {}) as StoredIntegrationsDoc;
    const values: Partial<IntegrationSecretsPlain> = {};
    const decryptionErrors: Partial<Record<SecretIntegrationField, boolean>> = {};

    for (const field of PLAIN_FIELDS) {
      const v = docData[field];
      if (typeof v === 'string' && v.trim()) {
        values[field] = v.trim();
      }
    }

    const rawSecrets = docData.secrets && typeof docData.secrets === 'object' ? docData.secrets : {};
    for (const field of SECRET_FIELDS) {
      const envItem = rawSecrets[field];
      if (!envItem) continue;
      const dec = decryptSecretEnvelope(envItem, env);
      if (dec.ok && dec.value) {
        values[field] = dec.value;
      } else if (!dec.ok) {
        decryptionErrors[field] = true;
      }
    }

    const result = {
      values,
      decryptionErrors,
      updatedAt: toTimestampMillis(docData.updatedAt),
      updatedByEmail: typeof docData.updatedByEmail === 'string' ? docData.updatedByEmail : '',
    };
    if (isDefaultProcessEnv) {
      cachedPortalValues = { ...result, expiresAt: now + CACHE_TTL_MS };
    }
    return result;
  } catch (err) {
    console.warn('Could not load privateConfig/integrations:', err instanceof Error ? err.message : err);
    return { values: {}, decryptionErrors: {}, updatedAt: null, updatedByEmail: '' };
  }
}

/**
 * Merges Owner Portal-managed integration secrets (from server-only Firestore `privateConfig/integrations`)
 * on top of `process.env`. When unit tests explicitly pass a custom `env` object (`env !== process.env`),
 * skips Firestore network calls unless `forcePortalLookup` is true.
 */
export async function resolveEffectiveServerEnv(
  baseEnv?: Record<string, string | undefined>,
  options?: { forcePortalLookup?: boolean }
): Promise<Record<string, string | undefined>> {
  const env = baseEnv ?? process.env;
  const shouldLookupPortal =
    options?.forcePortalLookup === true || (!baseEnv || baseEnv === process.env);

  if (!shouldLookupPortal || !hasLikelyAdminWriteCredentials(env)) {
    return env;
  }

  const portal = await loadPortalIntegrationsFromFirestore({ env });
  const merged: Record<string, string | undefined> = { ...env };
  for (const field of [...SECRET_FIELDS, ...PLAIN_FIELDS] as AnyIntegrationField[]) {
    const portalVal = portal.values[field];
    if (portalVal) {
      merged[ENV_KEY_MAP[field]] = portalVal;
    }
  }
  return merged;
}

export function buildMaskedIntegrationsSummary(params: {
  baseEnv: Record<string, string | undefined>;
  portalValues: Partial<IntegrationSecretsPlain>;
  decryptionErrors: Partial<Record<SecretIntegrationField, boolean>>;
  updatedAt: number | null;
  updatedByEmail: string;
}): OwnerIntegrationsSummary {
  const { baseEnv, portalValues, decryptionErrors } = params;
  const { mode: encryptionMode } = deriveIntegrationsEncryptionKey(baseEnv);

  const summarizeSecret = (field: SecretIntegrationField): MaskedSecretFieldSummary => {
    const envVal = (baseEnv[ENV_KEY_MAP[field]] || '').trim();
    const portalVal = (portalValues[field] || '').trim();
    const effective = portalVal || envVal;
    const source: IntegrationKeySource = portalVal ? 'portal' : envVal ? 'env' : 'none';
    return {
      configured: Boolean(effective),
      source,
      masked: maskSecretValue(effective, field),
      hasPortalOverride: Boolean(portalVal || decryptionErrors[field]),
      hasEnvFallback: Boolean(envVal),
      ...(decryptionErrors[field] ? { decryptionError: true } : {}),
    };
  };

  const resolvePlain = (
    field: PlainIntegrationField
  ): { value: string; source: IntegrationKeySource } => {
    const portalVal = (portalValues[field] || '').trim();
    const envVal = (baseEnv[ENV_KEY_MAP[field]] || '').trim();
    if (portalVal) return { value: portalVal, source: 'portal' };
    if (envVal) return { value: envVal, source: 'env' };
    return { value: '', source: 'none' };
  };

  const stripeSecretKey = summarizeSecret('stripeSecretKey');
  const stripeWebhookSecret = summarizeSecret('stripeWebhookSecret');
  const effectiveStripeKey = (
    portalValues.stripeSecretKey ||
    baseEnv.STRIPE_SECRET_KEY ||
    ''
  ).trim();
  const stripeKeyValid =
    effectiveStripeKey.startsWith('sk_live_') ||
    effectiveStripeKey.startsWith('sk_test_') ||
    effectiveStripeKey.startsWith('rk_');
  const stripeMode: 'live' | 'test' | 'unconfigured' = !stripeKeyValid
    ? 'unconfigured'
    : effectiveStripeKey.startsWith('sk_live_') || effectiveStripeKey.startsWith('rk_live_')
      ? 'live'
      : 'test';

  const resendApiKey = summarizeSecret('resendApiKey');
  const smtpPass = summarizeSecret('smtpPass');
  const emailFrom = resolvePlain('emailFrom');
  const emailReplyTo = resolvePlain('emailReplyTo');
  const smtpHost = resolvePlain('smtpHost');
  const smtpPort = resolvePlain('smtpPort');
  const smtpUser = resolvePlain('smtpUser');

  const inferredSmtpHost =
    smtpHost.value ||
    (smtpUser.value.toLowerCase().endsWith('@gmail.com') ? 'smtp.gmail.com' : '');
  const activeEmailProvider: 'resend' | 'smtp' | null = resendApiKey.configured
    ? 'resend'
    : inferredSmtpHost && smtpUser.value && smtpPass.configured
      ? 'smtp'
      : null;

  const geminiApiKey = summarizeSecret('geminiApiKey');

  return {
    adminWriteReady: hasLikelyAdminWriteCredentials(baseEnv),
    encryptionMode,
    updatedAt: params.updatedAt,
    updatedByEmail: params.updatedByEmail,
    stripe: {
      configured: stripeKeyValid,
      mode: stripeMode,
      secretKey: stripeSecretKey,
      webhookSecret: stripeWebhookSecret,
    },
    email: {
      configured: Boolean(activeEmailProvider),
      activeProvider: activeEmailProvider,
      resendApiKey,
      emailFrom: emailFrom.value,
      emailFromSource: emailFrom.source,
      emailReplyTo: emailReplyTo.value,
      emailReplyToSource: emailReplyTo.source,
      smtpHost: smtpHost.value,
      smtpHostSource: smtpHost.source,
      smtpPort: smtpPort.value,
      smtpPortSource: smtpPort.source,
      smtpUser: smtpUser.value,
      smtpUserSource: smtpUser.source,
      smtpPass,
    },
    gemini: {
      configured: geminiApiKey.configured,
      apiKey: geminiApiKey,
    },
  };
}

export async function savePortalIntegrationsToFirestore(params: {
  updates: Partial<Record<AnyIntegrationField, string>>;
  clearFields?: AnyIntegrationField[];
  updatedByEmail: string;
  env?: Record<string, string | undefined>;
}): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const env = params.env ?? process.env;
  if (!hasLikelyAdminWriteCredentials(env)) {
    return {
      ok: false,
      status: 503,
      error:
        'Server Firestore Admin credentials (FIREBASE_SERVICE_ACCOUNT_JSON) are required on this host before saving API keys from the Owner Portal.',
    };
  }

  const clearSet = new Set<AnyIntegrationField>(params.clearFields || []);
  const validatedSecrets: Partial<Record<SecretIntegrationField, StoredSecretEnvelope | null>> = {};
  const validatedPlains: Partial<Record<PlainIntegrationField, string>> = {};

  for (const field of SECRET_FIELDS) {
    if (clearSet.has(field)) {
      validatedSecrets[field] = null;
      continue;
    }
    const raw = params.updates[field];
    if (typeof raw !== 'string' || !raw.trim()) {
      continue; // Empty secret input keeps existing value
    }
    const check = validateIntegrationFieldUpdate(field, raw);
    if (!check.valid) {
      return { ok: false, status: 400, error: check.error };
    }
    validatedSecrets[field] = encryptSecretEnvelope(check.normalized, env);
  }

  for (const field of PLAIN_FIELDS) {
    if (clearSet.has(field)) {
      validatedPlains[field] = '';
      continue;
    }
    const raw = params.updates[field];
    if (typeof raw !== 'string') {
      continue;
    }
    const check = validateIntegrationFieldUpdate(field, raw);
    if (!check.valid) {
      return { ok: false, status: 400, error: check.error };
    }
    validatedPlains[field] = check.normalized;
  }

  const db = getAdminFirestoreDb(env);
  const docRef = db.collection(PRIVATE_CONFIG_COLLECTION).doc(INTEGRATIONS_DOC_ID);
  const existingSnap = await docRef.get();
  const existingData = (existingSnap.exists ? existingSnap.data() || {} : {}) as StoredIntegrationsDoc;
  const nextSecrets: Record<string, StoredSecretEnvelope> = {};

  const prevSecrets =
    existingData.secrets && typeof existingData.secrets === 'object' ? existingData.secrets : {};
  for (const field of SECRET_FIELDS) {
    const prev = prevSecrets[field];
    if (prev) {
      nextSecrets[field] = prev;
    }
  }
  for (const field of SECRET_FIELDS) {
    if (field in validatedSecrets) {
      const nextVal = validatedSecrets[field];
      if (nextVal === null) {
        delete nextSecrets[field];
      } else if (nextVal) {
        nextSecrets[field] = nextVal;
      }
    }
  }

  const nextDoc: Record<string, unknown> = {
    secrets: nextSecrets,
    emailFrom:
      'emailFrom' in validatedPlains ? validatedPlains.emailFrom : existingData.emailFrom || '',
    emailReplyTo:
      'emailReplyTo' in validatedPlains
        ? validatedPlains.emailReplyTo
        : existingData.emailReplyTo || '',
    smtpHost:
      'smtpHost' in validatedPlains ? validatedPlains.smtpHost : existingData.smtpHost || '',
    smtpPort:
      'smtpPort' in validatedPlains ? validatedPlains.smtpPort : existingData.smtpPort || '',
    smtpUser:
      'smtpUser' in validatedPlains ? validatedPlains.smtpUser : existingData.smtpUser || '',
    updatedByEmail: params.updatedByEmail.trim().toLowerCase().slice(0, 160),
    updatedAt: FieldValue.serverTimestamp(),
  };

  await docRef.set(nextDoc, { merge: false });
  invalidateIntegrationsCache();
  return { ok: true };
}
