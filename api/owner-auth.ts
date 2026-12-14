import crypto from 'node:crypto';

/**
 * Server-side Owner Portal Authentication API (/api/owner-auth)
 *
 * Security design:
 * - Never hardcodes credentials in source code or client bundles.
 * - Reads OWNER_PORTAL_USERNAME and OWNER_PORTAL_PASSWORD from server-side process.env.
 * - When process.env.OWNER_PORTAL_PASSWORD is not yet set, supports a one-time first-run
 *   setup/claim action that atomically hashes the owner-chosen password using scrypt and
 *   locks itself immediately against re-claim. A configured process.env passcode always
 *   overrides any runtime claimed credential.
 * - Issues HMAC-SHA256 signed Bearer tokens (8-hour expiry) verified on the server and
 *   held strictly in client memory (never localStorage/sessionStorage).
 * - Enforces per-IP brute-force rate limiting on failed login attempts.
 */

export interface OwnerAuthExecutionResult {
  status: number;
  body: Record<string, unknown>;
}

interface StoredOwnerCredential {
  username: string;
  saltHex: string;
  hashHex: string;
  claimedAt: number;
}

interface LoginAttemptBucket {
  failures: number;
  resetAt: number;
}

interface OwnerAuthState {
  sessionSecret: Buffer;
  claimedCredential: StoredOwnerCredential | null;
  revokedJtis: Map<string, number>;
  loginAttempts: Map<string, LoginAttemptBucket>;
}

const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours
const LOGIN_RATE_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const LOGIN_MAX_FAILURES = 10;
const MIN_USERNAME_LEN = 2;
const MAX_USERNAME_LEN = 64;
const MIN_PASSWORD_LEN = 6;
const MAX_PASSWORD_LEN = 128;

function createFallbackRandomSecret(): Buffer {
  return crypto.randomBytes(32);
}

const state: OwnerAuthState = {
  sessionSecret: createFallbackRandomSecret(),
  claimedCredential: null,
  revokedJtis: new Map(),
  loginAttempts: new Map(),
};

/**
 * Resolves the HMAC signing key for Owner Portal Bearer tokens.
 * - Uses OWNER_SESSION_SECRET if configured (>= 16 chars).
 * - Otherwise, when OWNER_PORTAL_USERNAME + OWNER_PORTAL_PASSWORD are configured in server env,
 *   derives a deterministic 256-bit key so independent serverless functions (e.g. /api/owner-auth
 *   and /api/send-email on Vercel) verify tokens identically across cold starts.
 * - Falls back to the per-process random secret for local first-run claimed sessions.
 */
function getSessionSecret(): Buffer {
  const envSecret = (process.env.OWNER_SESSION_SECRET || '').trim();
  if (envSecret.length >= 16) {
    return crypto.createHash('sha256').update(envSecret).digest();
  }
  const envCreds = getEnvCredentials();
  if (envCreds) {
    return crypto
      .createHash('sha256')
      .update(`sts-owner-session-v1:${envCreds.username.toLowerCase()}:${envCreds.password}`)
      .digest();
  }
  return state.sessionSecret;
}

/** Exposed strictly for unit testing isolated auth states. */
export function __resetOwnerAuthStateForTests(): void {
  state.sessionSecret = createFallbackRandomSecret();
  state.claimedCredential = null;
  state.revokedJtis.clear();
  state.loginAttempts.clear();
}

function getEnvCredentials(): { username: string; password: string } | null {
  const envPassword = (process.env.OWNER_PORTAL_PASSWORD || '').trim();
  if (!envPassword) return null;
  const envUsername = (process.env.OWNER_PORTAL_USERNAME || '').trim();
  if (!envUsername) return null;
  return { username: envUsername, password: envPassword };
}

function hashPasswordScrypt(password: string, saltHex: string): Buffer {
  return crypto.scryptSync(password, saltHex, 64);
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    // Compare equal-length hashes so timing does not leak length
    const hashA = crypto.createHash('sha256').update(bufA).digest();
    const hashB = crypto.createHash('sha256').update(bufB).digest();
    crypto.timingSafeEqual(hashA, hashB);
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

function normalizeUsername(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.trim();
}

function normalizePassword(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.trim();
}

function pruneExpiredRevocations(now: number): void {
  for (const [jti, exp] of state.revokedJtis.entries()) {
    if (exp <= now) {
      state.revokedJtis.delete(jti);
    }
  }
}

function isIpRateLimited(clientIp: string, now: number): boolean {
  const bucket = state.loginAttempts.get(clientIp);
  if (!bucket) return false;
  if (now > bucket.resetAt) {
    state.loginAttempts.delete(clientIp);
    return false;
  }
  return bucket.failures >= LOGIN_MAX_FAILURES;
}

function recordLoginFailure(clientIp: string, now: number): void {
  const bucket = state.loginAttempts.get(clientIp);
  if (!bucket || now > bucket.resetAt) {
    state.loginAttempts.set(clientIp, {
      failures: 1,
      resetAt: now + LOGIN_RATE_WINDOW_MS,
    });
    return;
  }
  bucket.failures += 1;
}

function clearLoginFailures(clientIp: string): void {
  state.loginAttempts.delete(clientIp);
}

function signSessionToken(username: string, now: number): { token: string; expiresAt: number } {
  const expiresAt = now + SESSION_TTL_MS;
  const payload = {
    sub: username,
    role: 'owner',
    jti: crypto.randomBytes(16).toString('hex'),
    iat: now,
    exp: expiresAt,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(payloadB64)
    .digest('base64url');
  return {
    token: `${payloadB64}.${sig}`,
    expiresAt,
  };
}

export function extractBearerToken(authorizationHeader?: string | string[]): string | null {
  const headerVal = Array.isArray(authorizationHeader)
    ? authorizationHeader[0]
    : authorizationHeader;
  if (!headerVal || typeof headerVal !== 'string') return null;
  const match = headerVal.match(/^Bearer\s+([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/);
  return match ? match[1] : null;
}

export function verifySessionToken(
  token: string | null,
  now = Date.now()
): { valid: true; username: string; jti: string; exp: number } | { valid: false } {
  if (!token) return { valid: false };
  const parts = token.split('.');
  if (parts.length !== 2) return { valid: false };
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return { valid: false };

  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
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
    if (parsed.exp <= now) {
      return { valid: false };
    }
    pruneExpiredRevocations(now);
    if (state.revokedJtis.has(parsed.jti)) {
      return { valid: false };
    }
    return { valid: true, username: parsed.sub, jti: parsed.jti, exp: parsed.exp };
  } catch {
    return { valid: false };
  }
}

export function isOwnerAuthConfigured(): boolean {
  return Boolean(getEnvCredentials() || state.claimedCredential);
}

export function executeOwnerAuthStatus(params: {
  authorizationHeader?: string | string[];
  now?: number;
}): OwnerAuthExecutionResult {
  const now = params.now ?? Date.now();
  const envCreds = getEnvCredentials();
  const configured = Boolean(envCreds || state.claimedCredential);
  const configSource = envCreds ? 'env' : state.claimedCredential ? 'claimed' : 'unconfigured';

  const token = extractBearerToken(params.authorizationHeader);
  const verified = verifySessionToken(token, now);

  if (verified.valid && configured) {
    return {
      status: 200,
      body: {
        configured: true,
        configSource,
        authenticated: true,
        username: verified.username,
        expiresAt: verified.exp,
      },
    };
  }

  return {
    status: 200,
    body: {
      configured,
      configSource,
      authenticated: false,
      username: null,
    },
  };
}

export function executeOwnerAuthPost(params: {
  body: unknown;
  authorizationHeader?: string | string[];
  clientIp: string;
  now?: number;
}): OwnerAuthExecutionResult {
  const now = params.now ?? Date.now();
  const bodyObj =
    params.body && typeof params.body === 'object' && !Array.isArray(params.body)
      ? (params.body as Record<string, unknown>)
      : {};
  const action = typeof bodyObj.action === 'string' ? bodyObj.action.trim().toLowerCase() : '';

  if (action === 'logout') {
    const token = extractBearerToken(params.authorizationHeader);
    const verified = verifySessionToken(token, now);
    if (verified.valid) {
      state.revokedJtis.set(verified.jti, verified.exp);
    }
    return {
      status: 200,
      body: { ok: true, authenticated: false },
    };
  }

  if (action === 'setup') {
    if (getEnvCredentials() || state.claimedCredential) {
      return {
        status: 409,
        body: {
          error: 'Owner credentials are already configured. Please sign in with your Owner Login.',
        },
      };
    }

    const username = normalizeUsername(bodyObj.username);
    const password = normalizePassword(bodyObj.password);

    if (username.length < MIN_USERNAME_LEN || username.length > MAX_USERNAME_LEN) {
      return {
        status: 400,
        body: { error: `Owner Login must be between ${MIN_USERNAME_LEN} and ${MAX_USERNAME_LEN} characters.` },
      };
    }
    if (password.length < MIN_PASSWORD_LEN || password.length > MAX_PASSWORD_LEN) {
      return {
        status: 400,
        body: { error: `Password must be at least ${MIN_PASSWORD_LEN} characters.` },
      };
    }

    const saltHex = crypto.randomBytes(16).toString('hex');
    const hashHex = hashPasswordScrypt(password, saltHex).toString('hex');

    state.claimedCredential = {
      username,
      saltHex,
      hashHex,
      claimedAt: now,
    };

    const { token, expiresAt } = signSessionToken(username, now);
    return {
      status: 201,
      body: {
        authenticated: true,
        configured: true,
        configSource: 'claimed',
        username,
        token,
        expiresAt,
      },
    };
  }

  if (action === 'login') {
    if (isIpRateLimited(params.clientIp, now)) {
      return {
        status: 429,
        body: {
          error: 'Too many failed sign-in attempts. Please wait 15 minutes and try again.',
        },
      };
    }

    const envCreds = getEnvCredentials();
    const claimed = state.claimedCredential;

    if (!envCreds && !claimed) {
      return {
        status: 412,
        body: {
          configured: false,
          error: 'Owner credentials have not been initialized yet. Complete first-time setup first.',
        },
      };
    }

    const username = normalizeUsername(bodyObj.username);
    const password = normalizePassword(bodyObj.password);

    if (!username || !password) {
      return {
        status: 400,
        body: { error: 'Enter both your Owner Login and Password.' },
      };
    }

    let isMatch = false;
    let matchedUsername = username;

    if (envCreds) {
      const userOk = timingSafeStringEqual(
        username.toLowerCase(),
        envCreds.username.toLowerCase()
      );
      const passOk = timingSafeStringEqual(password, envCreds.password);
      isMatch = userOk && passOk;
      matchedUsername = envCreds.username;
    } else if (claimed) {
      const userOk = timingSafeStringEqual(
        username.toLowerCase(),
        claimed.username.toLowerCase()
      );
      const candidateHash = hashPasswordScrypt(password, claimed.saltHex);
      const storedHash = Buffer.from(claimed.hashHex, 'hex');
      const passOk =
        candidateHash.length === storedHash.length &&
        crypto.timingSafeEqual(candidateHash, storedHash);
      isMatch = userOk && passOk;
      matchedUsername = claimed.username;
    }

    if (!isMatch) {
      recordLoginFailure(params.clientIp, now);
      return {
        status: 401,
        body: { error: 'Invalid Owner Login or Password.' },
      };
    }

    clearLoginFailures(params.clientIp);
    const { token, expiresAt } = signSessionToken(matchedUsername, now);

    return {
      status: 200,
      body: {
        authenticated: true,
        configured: true,
        configSource: envCreds ? 'env' : 'claimed',
        username: matchedUsername,
        token,
        expiresAt,
      },
    };
  }

  return {
    status: 400,
    body: { error: 'Unsupported auth action. Expected login, setup, or logout.' },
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

/**
 * Vercel Serverless Function entrypoint for GET/POST /api/owner-auth
 */
export default async function handler(req: ServerlessRequest, res: ServerlessResponse) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'OPTIONS') {
    res.setHeader('Allow', 'GET, POST, OPTIONS');
    res.status(204).end();
    return;
  }

  const authHeader = req.headers?.authorization || req.headers?.Authorization;

  if (req.method === 'GET') {
    const result = executeOwnerAuthStatus({ authorizationHeader: authHeader });
    res.status(result.status).json(result.body);
    return;
  }

  if (req.method === 'POST') {
    const forwarded = req.headers?.['x-forwarded-for'];
    const clientIp =
      (Array.isArray(forwarded) ? forwarded[0] : forwarded)?.split(',')[0]?.trim() ||
      req.socket?.remoteAddress ||
      'unknown';

    const result = executeOwnerAuthPost({
      body: req.body,
      authorizationHeader: authHeader,
      clientIp,
    });
    res.status(result.status).json(result.body);
    return;
  }

  res.setHeader('Allow', 'GET, POST, OPTIONS');
  res.status(405).json({ error: 'Method Not Allowed. Use GET or POST /api/owner-auth.' });
}
