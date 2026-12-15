import crypto from 'node:crypto';

/**
 * Server-side Owner Portal Authentication API (/api/owner-auth)
 *
 * Security design:
 * - Restricts Owner Portal access strictly to the two authorized accounts:
 *     1. MarleyA — Website Maintenance
 *     2. RyanG   — Owner & Operator
 * - Public self-signup / first-time account creation is permanently disabled.
 * - Passwords are verified strictly on the server against salted scrypt hashes
 *   (or optional server-side process.env overrides: OWNER_MAINTENANCE_PASSWORD /
 *   OWNER_OPERATOR_PASSWORD). No plaintext passwords are stored in source code
 *   or shipped to client bundles.
 * - Issues HMAC-SHA256 signed Bearer tokens (8-hour expiry) verified on the server
 *   and held strictly in client memory (never localStorage/sessionStorage).
 * - Enforces per-IP brute-force rate limiting on failed login attempts.
 */

export type OwnerRoleTitle = 'Website Maintenance' | 'Owner & Operator';

export interface OwnerAuthExecutionResult {
  status: number;
  body: Record<string, unknown>;
}

interface AuthorizedOwnerAccount {
  username: string;
  roleTitle: OwnerRoleTitle;
  envPasswordKey: 'OWNER_MAINTENANCE_PASSWORD' | 'OWNER_OPERATOR_PASSWORD';
  saltHex: string;
  hashHex: string;
}

interface LoginAttemptBucket {
  failures: number;
  resetAt: number;
}

interface OwnerAuthState {
  sessionSecret: Buffer;
  revokedJtis: Map<string, number>;
  loginAttempts: Map<string, LoginAttemptBucket>;
}

const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours
const LOGIN_RATE_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const LOGIN_MAX_FAILURES = 10;

const AUTHORIZED_OWNER_ACCOUNTS: readonly AuthorizedOwnerAccount[] = [
  {
    username: 'MarleyA',
    roleTitle: 'Website Maintenance',
    envPasswordKey: 'OWNER_MAINTENANCE_PASSWORD',
    saltHex: '27ec62a42d803075774e93f33a7be511',
    hashHex:
      'ff4af26131af07018530b89ee7fdb26aae47b523c8155dec8c24147cd1ffaf6d034e400fc1343b60e85b1a2e37493e00943ff04ba1d6491609dfd2d8a6d84676',
  },
  {
    username: 'RyanG',
    roleTitle: 'Owner & Operator',
    envPasswordKey: 'OWNER_OPERATOR_PASSWORD',
    saltHex: '17e96f03484b96287b99eaebf40b8cb6',
    hashHex:
      '18d7d4d136bde84ac1c4a7d70ec2da71fa74a73ed589fc6bbb7875d6d1052b12d36a7727e94470314aa6920f12581be4f49d9fcbfe065cab90f14ed48f0a6a06',
  },
];

function createFallbackRandomSecret(): Buffer {
  return crypto.randomBytes(32);
}

const state: OwnerAuthState = {
  sessionSecret: createFallbackRandomSecret(),
  revokedJtis: new Map(),
  loginAttempts: new Map(),
};

function hasEnvPasswordOverride(
  env: Record<string, string | undefined> = process.env
): boolean {
  return AUTHORIZED_OWNER_ACCOUNTS.some((acc) => Boolean((env[acc.envPasswordKey] || '').trim()));
}

/**
 * Resolves the HMAC signing key for Owner Portal Bearer tokens.
 * - Uses OWNER_SESSION_SECRET if configured (>= 16 chars).
 * - Otherwise, when OWNER_MAINTENANCE_PASSWORD or OWNER_OPERATOR_PASSWORD is configured
 *   in server env, derives a deterministic 256-bit key so independent serverless functions
 *   (e.g. /api/owner-auth and /api/send-email on Vercel) verify tokens identically across cold starts.
 * - Falls back to the per-process random 256-bit secret (never a hardcoded constant).
 */
function getSessionSecret(env: Record<string, string | undefined> = process.env): Buffer {
  const envSecret = (env.OWNER_SESSION_SECRET || '').trim();
  if (envSecret.length >= 16) {
    return crypto.createHash('sha256').update(envSecret).digest();
  }
  const maintPass = (env.OWNER_MAINTENANCE_PASSWORD || '').trim();
  const opPass = (env.OWNER_OPERATOR_PASSWORD || '').trim();
  if (maintPass || opPass) {
    return crypto
      .createHash('sha256')
      .update(`sts-owner-session-v2:${maintPass}:${opPass}`)
      .digest();
  }
  return state.sessionSecret;
}

/** Exposed strictly for unit testing isolated auth states. */
export function __resetOwnerAuthStateForTests(): void {
  state.sessionSecret = createFallbackRandomSecret();
  state.revokedJtis.clear();
  state.loginAttempts.clear();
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

function findAuthorizedAccountByUsername(username: string): AuthorizedOwnerAccount | null {
  const lowered = username.toLowerCase();
  for (const account of AUTHORIZED_OWNER_ACCOUNTS) {
    if (account.username.toLowerCase() === lowered) {
      return account;
    }
  }
  return null;
}

function verifyAuthorizedCredentials(
  username: string,
  password: string,
  env: Record<string, string | undefined> = process.env
): AuthorizedOwnerAccount | null {
  const loweredUser = username.toLowerCase();
  let matched: AuthorizedOwnerAccount | null = null;

  // Always check all authorized accounts without short-circuiting to avoid username timing leaks
  for (const account of AUTHORIZED_OWNER_ACCOUNTS) {
    const userOk = timingSafeStringEqual(loweredUser, account.username.toLowerCase());
    const envOverride = (env[account.envPasswordKey] || '').trim();
    let passOk = false;

    if (envOverride) {
      passOk = timingSafeStringEqual(password, envOverride);
    } else {
      const candidateHash = hashPasswordScrypt(password, account.saltHex);
      const storedHash = Buffer.from(account.hashHex, 'hex');
      passOk =
        candidateHash.length === storedHash.length &&
        crypto.timingSafeEqual(candidateHash, storedHash);
    }

    if (userOk && passOk) {
      matched = account;
    }
  }

  return matched;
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

function signSessionToken(
  account: AuthorizedOwnerAccount,
  now: number
): { token: string; expiresAt: number } {
  const expiresAt = now + SESSION_TTL_MS;
  const payload = {
    sub: account.username,
    role: 'owner',
    roleTitle: account.roleTitle,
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
):
  | { valid: true; username: string; roleTitle: OwnerRoleTitle; jti: string; exp: number }
  | { valid: false } {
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
    const account = findAuthorizedAccountByUsername(parsed.sub);
    if (!account) {
      return { valid: false };
    }
    if (parsed.exp <= now) {
      return { valid: false };
    }
    pruneExpiredRevocations(now);
    if (state.revokedJtis.has(parsed.jti)) {
      return { valid: false };
    }
    return {
      valid: true,
      username: account.username,
      roleTitle: account.roleTitle,
      jti: parsed.jti,
      exp: parsed.exp,
    };
  } catch {
    return { valid: false };
  }
}

export function isOwnerAuthConfigured(): boolean {
  return true;
}

export function executeOwnerAuthStatus(params: {
  authorizationHeader?: string | string[];
  now?: number;
}): OwnerAuthExecutionResult {
  const now = params.now ?? Date.now();
  const configSource = hasEnvPasswordOverride() ? 'env' : 'authorized';

  const token = extractBearerToken(params.authorizationHeader);
  const verified = verifySessionToken(token, now);

  if (verified.valid) {
    return {
      status: 200,
      body: {
        configured: true,
        configSource,
        authenticated: true,
        username: verified.username,
        roleTitle: verified.roleTitle,
        expiresAt: verified.exp,
      },
    };
  }

  return {
    status: 200,
    body: {
      configured: true,
      configSource,
      authenticated: false,
      username: null,
      roleTitle: null,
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

  if (action === 'setup' || action === 'signup' || action === 'register') {
    return {
      status: 403,
      body: {
        error: 'Owner Portal sign-up is disabled. Only authorized accounts may sign in.',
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

    const username = normalizeUsername(bodyObj.username);
    const password = normalizePassword(bodyObj.password);

    if (!username || !password) {
      return {
        status: 400,
        body: { error: 'Enter both your Owner Login and Password.' },
      };
    }

    const matchedAccount = verifyAuthorizedCredentials(username, password);
    if (!matchedAccount) {
      recordLoginFailure(params.clientIp, now);
      return {
        status: 401,
        body: { error: 'Invalid Owner Login or Password.' },
      };
    }

    clearLoginFailures(params.clientIp);
    const { token, expiresAt } = signSessionToken(matchedAccount, now);

    return {
      status: 200,
      body: {
        authenticated: true,
        configured: true,
        configSource: hasEnvPasswordOverride() ? 'env' : 'authorized',
        username: matchedAccount.username,
        roleTitle: matchedAccount.roleTitle,
        token,
        expiresAt,
      },
    };
  }

  return {
    status: 400,
    body: { error: 'Unsupported auth action. Expected login or logout.' },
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
