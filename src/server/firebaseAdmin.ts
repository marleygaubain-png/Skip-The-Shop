import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { cert, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';

export const BOOTSTRAPPED_OWNER_EMAIL = 'marleygaubain@gmail.com';
const DEFAULT_PROJECT_ID = 'gen-lang-client-0671687759';
const DEFAULT_DATABASE_ID = 'ai-studio-0754b961-4307-4e94-ba76-07b21883c01a';

const FIREBASE_GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
const FIREBASE_ACCOUNTS_LOOKUP_URL =
  'https://identitytoolkit.googleapis.com/v1/accounts:lookup';

export interface RepoFirebaseConfig {
  projectId: string;
  firestoreDatabaseId: string;
  apiKey: string;
}

let cachedRepoConfig: RepoFirebaseConfig | null = null;
let cachedGoogleCerts: { certs: Record<string, string>; expiresAt: number } | null = null;

export function getRepoFirebaseConfig(
  env: Record<string, string | undefined> = process.env
): RepoFirebaseConfig {
  if (!cachedRepoConfig) {
    let parsed: Record<string, unknown> = {};
    const candidates = [
      path.resolve(process.cwd(), 'firebase-applet-config.json'),
      path.resolve(process.cwd(), '..', 'firebase-applet-config.json'),
    ];
    for (const candidate of candidates) {
      try {
        if (fs.existsSync(candidate)) {
          parsed = JSON.parse(fs.readFileSync(candidate, 'utf8')) as Record<string, unknown>;
          break;
        }
      } catch {
        // Try next candidate
      }
    }
    cachedRepoConfig = {
      projectId:
        typeof parsed.projectId === 'string' && parsed.projectId.trim()
          ? parsed.projectId.trim()
          : DEFAULT_PROJECT_ID,
      firestoreDatabaseId:
        typeof parsed.firestoreDatabaseId === 'string' && parsed.firestoreDatabaseId.trim()
          ? parsed.firestoreDatabaseId.trim()
          : DEFAULT_DATABASE_ID,
      apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey.trim() : '',
    };
  }

  return {
    projectId: (env.FIREBASE_PROJECT_ID || cachedRepoConfig.projectId).trim(),
    firestoreDatabaseId: (
      env.FIRESTORE_DATABASE_ID || cachedRepoConfig.firestoreDatabaseId
    ).trim(),
    apiKey: (env.FIREBASE_WEB_API_KEY || cachedRepoConfig.apiKey).trim(),
  };
}

export function getFirebaseAdminApp(
  env: Record<string, string | undefined> = process.env
): App {
  const existing = getApps();
  if (existing.length > 0) {
    return existing[0];
  }

  const cfg = getRepoFirebaseConfig(env);
  const serviceAccountJson = (env.FIREBASE_SERVICE_ACCOUNT_JSON || '').trim();
  if (serviceAccountJson) {
    try {
      const parsedSa = JSON.parse(serviceAccountJson);
      return initializeApp({
        credential: cert(parsedSa),
        projectId: cfg.projectId,
      });
    } catch (err) {
      console.error('Invalid FIREBASE_SERVICE_ACCOUNT_JSON format:', err);
    }
  }

  return initializeApp({
    projectId: cfg.projectId,
  });
}

export function hasLikelyAdminWriteCredentials(
  env: Record<string, string | undefined> = process.env
): boolean {
  return Boolean(
    (env.FIREBASE_SERVICE_ACCOUNT_JSON || '').trim() ||
      (env.GOOGLE_APPLICATION_CREDENTIALS || '').trim() ||
      (env.K_SERVICE || '').trim() ||
      (env.CLOUDSDK_AUTH_ACCESS_TOKEN || '').trim() ||
      (env.CLOUDSDK_AUTH_ACCESS_TOKEN_FILE || '').trim() ||
      (env.CLOUDSDK_AUTH_CREDENTIAL_FILE_OVERRIDE || '').trim()
  );
}

export function getAdminFirestoreDb(
  env: Record<string, string | undefined> = process.env
): Firestore {
  const app = getFirebaseAdminApp(env);
  const cfg = getRepoFirebaseConfig(env);
  return getFirestore(app, cfg.firestoreDatabaseId);
}

export interface VerifiedFirebaseCaller {
  valid: true;
  uid: string;
  email: string;
  emailVerified: boolean;
}

export type VerifyCallerResult =
  | VerifiedFirebaseCaller
  | { valid: false; reason: string };

export function extractBearerJwt(
  authorizationHeader?: string | string[],
  fallbackHeader?: string | string[],
  bodyToken?: unknown
): string | null {
  const pick = (raw?: string | string[]): string | null => {
    const val = Array.isArray(raw) ? raw[0] : raw;
    if (!val || typeof val !== 'string') return null;
    const trimmed = val.trim();
    const bearerMatch = trimmed.match(/^Bearer\s+([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/i);
    if (bearerMatch) return bearerMatch[1];
    if (/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(trimmed)) {
      return trimmed;
    }
    return null;
  };

  return (
    pick(authorizationHeader) ||
    pick(fallbackHeader) ||
    (typeof bodyToken === 'string' ? pick(bodyToken) : null)
  );
}

async function fetchGooglePublicCerts(
  now: number,
  forceRefresh = false
): Promise<Record<string, string>> {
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
    const maxAgeSec = maxAgeMatch
      ? Math.max(60, Math.min(86_400, Number(maxAgeMatch[1])))
      : 3600;
    cachedGoogleCerts = {
      certs,
      expiresAt: now + maxAgeSec * 1000,
    };
    return certs;
  } finally {
    clearTimeout(timer);
  }
}

export async function verifyCallerFirebaseIdToken(params: {
  idToken: string | null;
  env?: Record<string, string | undefined>;
  now?: number;
  fetchGoogleCerts?: () => Promise<Record<string, string>>;
  lookupFirebaseUser?: (
    idToken: string,
    apiKey: string
  ) => Promise<{ localId?: string; email?: string; emailVerified?: boolean } | null>;
}): Promise<VerifyCallerResult> {
  const { idToken } = params;
  if (!idToken) return { valid: false, reason: 'no_firebase_token' };

  const env = params.env ?? process.env;

  // When custom test stubs are not injected, try firebase-admin Auth verification first
  if (!params.fetchGoogleCerts && !params.lookupFirebaseUser && params.now === undefined) {
    try {
      const adminApp = getFirebaseAdminApp(env);
      const decoded = await getAuth(adminApp).verifyIdToken(idToken);
      return {
        valid: true,
        uid: decoded.uid,
        email: (decoded.email || '').trim().toLowerCase(),
        emailVerified: decoded.email_verified === true,
      };
    } catch {
      // Fall through to explicit X.509 / Identity Toolkit verification for detailed reason codes
    }
  }

  const parts = idToken.split('.');
  if (parts.length !== 3) return { valid: false, reason: 'malformed_jwt' };
  const [headerB64, payloadB64, sigB64] = parts;
  if (!headerB64 || !payloadB64 || !sigB64) return { valid: false, reason: 'malformed_jwt' };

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
    return { valid: false, reason: 'invalid_jwt_json' };
  }

  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid.trim()) {
    return { valid: false, reason: 'unsupported_alg' };
  }

  const now = params.now ?? Date.now();
  const nowSec = Math.floor(now / 1000);
  const cfg = getRepoFirebaseConfig(env);

  if (
    payload.aud !== cfg.projectId ||
    payload.iss !== `https://securetoken.google.com/${cfg.projectId}`
  ) {
    return { valid: false, reason: 'project_mismatch' };
  }
  if (typeof payload.sub !== 'string' || payload.sub.length === 0) {
    return { valid: false, reason: 'missing_sub' };
  }
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
    return { valid: false, reason: 'token_expired' };
  }
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 600) {
    return { valid: false, reason: 'token_iat_future' };
  }

  try {
    let certs = params.fetchGoogleCerts
      ? await params.fetchGoogleCerts()
      : await fetchGooglePublicCerts(now, false);
    let certPem = certs[header.kid];
    if (!certPem && !params.fetchGoogleCerts) {
      certs = await fetchGooglePublicCerts(now, true);
      certPem = certs[header.kid];
    }
    if (certPem && typeof certPem === 'string') {
      const publicKey = crypto.createPublicKey(certPem);
      const verifier = crypto.createVerify('RSA-SHA256');
      verifier.update(`${headerB64}.${payloadB64}`);
      verifier.end();
      const sigBuf = Buffer.from(sigB64, 'base64url');
      if (verifier.verify(publicKey, sigBuf)) {
        return {
          valid: true,
          uid: payload.sub,
          email: typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '',
          emailVerified: payload.email_verified === true,
        };
      }
      return { valid: false, reason: 'signature_invalid' };
    }
  } catch {
    // Fall through to Identity Toolkit lookup
  }

  if (cfg.apiKey) {
    const lookupFn =
      params.lookupFirebaseUser ??
      (async (token: string, key: string) => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 8_000);
        try {
          const res = await fetch(
            `${FIREBASE_ACCOUNTS_LOOKUP_URL}?key=${encodeURIComponent(key)}`,
            {
              method: 'POST',
              signal: controller.signal,
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ idToken: token }),
            }
          );
          if (!res.ok) return null;
          const data = (await res.json().catch(() => null)) as {
            users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
          } | null;
          return data?.users?.[0] ?? null;
        } catch {
          return null;
        } finally {
          clearTimeout(timer);
        }
      });

    const lookedUp = await lookupFn(idToken, cfg.apiKey);
    if (lookedUp) {
      return {
        valid: true,
        uid: lookedUp.localId || payload.sub,
        email: (lookedUp.email || '').trim().toLowerCase(),
        emailVerified: lookedUp.emailVerified === true,
      };
    }
  }

  return { valid: false, reason: 'cert_verification_failed' };
}

export async function isAuthorizedAdminCaller(params: {
  caller: VerifiedFirebaseCaller;
  idToken?: string | null;
  env?: Record<string, string | undefined>;
  checkFirestoreAdmin?: boolean;
}): Promise<boolean> {
  const { caller } = params;
  if (!caller.emailVerified || !caller.email) {
    return false;
  }

  const env = params.env ?? process.env;
  const allowedStatic = new Set<string>([BOOTSTRAPPED_OWNER_EMAIL]);
  const envOwner = (env.OWNER_EMAIL || '').trim().toLowerCase();
  if (envOwner) {
    allowedStatic.add(envOwner);
  }

  if (allowedStatic.has(caller.email)) {
    return true;
  }

  if (params.checkFirestoreAdmin === false) {
    return false;
  }

  // Check /adminEmails/{emailLower} via Admin SDK first, falling back to authenticated Firestore REST read
  try {
    if (hasLikelyAdminWriteCredentials(env)) {
      const db = getAdminFirestoreDb(env);
      const snap = await db.collection('adminEmails').doc(caller.email).get();
      if (snap.exists) return true;
    } else if (params.idToken) {
      const doc = await readFirestoreDocumentWithUserToken({
        collectionPath: 'adminEmails',
        docId: caller.email,
        idToken: params.idToken,
        env,
      });
      if (doc) return true;
    }
  } catch {
    // Deny on lookup failure
  }

  return false;
}

function decodeFirestoreRestValue(val: Record<string, unknown> | undefined): unknown {
  if (!val || typeof val !== 'object') return null;
  if ('nullValue' in val) return null;
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('stringValue' in val) return String(val.stringValue);
  if ('timestampValue' in val) {
    const ms = Date.parse(String(val.timestampValue));
    return Number.isFinite(ms) ? ms : null;
  }
  if ('arrayValue' in val) {
    const arrObj = val.arrayValue as { values?: Array<Record<string, unknown>> } | undefined;
    return Array.isArray(arrObj?.values)
      ? arrObj!.values.map((item) => decodeFirestoreRestValue(item))
      : [];
  }
  if ('mapValue' in val) {
    const mapObj = val.mapValue as { fields?: Record<string, Record<string, unknown>> } | undefined;
    const out: Record<string, unknown> = {};
    if (mapObj?.fields) {
      for (const [k, v] of Object.entries(mapObj.fields)) {
        out[k] = decodeFirestoreRestValue(v);
      }
    }
    return out;
  }
  return null;
}

/**
 * Reads a single Firestore document using the caller's verified Firebase ID token via Firestore REST API.
 * Enforces the project's exact `firestore.rules` even on serverless hosts without a service account JSON key.
 */
export async function readFirestoreDocumentWithUserToken(params: {
  collectionPath: string;
  docId: string;
  idToken: string;
  env?: Record<string, string | undefined>;
}): Promise<Record<string, unknown> | null> {
  const cfg = getRepoFirebaseConfig(params.env);
  const encodedPath = params.collectionPath
    .split('/')
    .filter(Boolean)
    .map((seg) => encodeURIComponent(seg))
    .join('/');
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    cfg.projectId
  )}/databases/${encodeURIComponent(cfg.firestoreDatabaseId)}/documents/${encodedPath}/${encodeURIComponent(
    params.docId
  )}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8_000);
  try {
    const res = await fetch(url, {
      method: 'GET',
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${params.idToken}`,
        Accept: 'application/json',
      },
    });
    if (!res.ok) return null;
    const raw = (await res.json()) as {
      fields?: Record<string, Record<string, unknown>>;
    };
    if (!raw?.fields) return null;
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(raw.fields)) {
      out[k] = decodeFirestoreRestValue(v);
    }
    return out;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function getOwnerAlertRecipientEmails(
  env: Record<string, string | undefined> = process.env
): Promise<string[]> {
  const recipients = new Set<string>([BOOTSTRAPPED_OWNER_EMAIL]);
  const envOwner = (env.OWNER_EMAIL || '').trim().toLowerCase();
  if (envOwner && envOwner.includes('@')) {
    recipients.add(envOwner);
  }

  if (hasLikelyAdminWriteCredentials(env)) {
    try {
      const db = getAdminFirestoreDb(env);
      const snap = await db.collection('adminEmails').limit(25).get();
      for (const docSnap of snap.docs) {
        const data = docSnap.data();
        const email = typeof data.email === 'string' ? data.email.trim().toLowerCase() : '';
        if (email && email.includes('@') && data.receiveAlerts !== false) {
          recipients.add(email);
        }
      }
    } catch {
      // Fall back to primary owner email
    }
  }

  return Array.from(recipients);
}
