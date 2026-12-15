import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  __resetOwnerAuthStateForTests,
  executeOwnerAuthPost,
  verifySessionToken,
} from './owner-auth.ts';
import {
  __resetEmailRateLimitForTests,
  executeSendEmailPost,
  executeSendEmailStatus,
  isValidSingleEmail,
  resolveEmailProviderConfig,
} from './send-email.ts';

function getValidOwnerToken(): string {
  const login = executeOwnerAuthPost({
    body: { action: 'login', username: 'RyanG', password: 'TestPassword123!' },
    clientIp: '127.0.0.1',
  });
  assert.equal(login.status, 200);
  return String(login.body.token);
}

function createSignedTestFirebaseJwt(params: {
  privateKeyPem: string;
  kid?: string;
  alg?: string;
  payload: Record<string, unknown>;
}): string {
  const headerB64 = Buffer.from(
    JSON.stringify({
      alg: params.alg ?? 'RS256',
      kid: params.kid ?? 'test-kid-1',
      typ: 'JWT',
    }),
    'utf8'
  ).toString('base64url');
  const payloadB64 = Buffer.from(JSON.stringify(params.payload), 'utf8').toString('base64url');
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(`${headerB64}.${payloadB64}`);
  signer.end();
  const sigB64 = signer.sign(params.privateKeyPem).toString('base64url');
  return `${headerB64}.${payloadB64}.${sigB64}`;
}

describe('/api/send-email — Authenticated Automatic Customer Email Delivery', () => {
  let prevOperatorPass: string | undefined;

  beforeEach(() => {
    prevOperatorPass = process.env.OWNER_OPERATOR_PASSWORD;
    process.env.OWNER_OPERATOR_PASSWORD = 'TestPassword123!';
    __resetOwnerAuthStateForTests();
    __resetEmailRateLimitForTests();
  });

  afterEach(() => {
    if (prevOperatorPass === undefined) delete process.env.OWNER_OPERATOR_PASSWORD;
    else process.env.OWNER_OPERATOR_PASSWORD = prevOperatorPass;
  });

  it('rejects unauthenticated GET and POST requests with 401', async () => {
    const statusRes = await executeSendEmailStatus({
      authorizationHeader: undefined,
      verifyToken: verifySessionToken,
    });
    assert.equal(statusRes.status, 401);

    const postRes = await executeSendEmailPost({
      body: {
        to: 'customer@example.com',
        subject: 'Quote Ready',
        html: '<p>Hello</p>',
      },
      authorizationHeader: 'Bearer invalid.token',
      clientIp: '10.0.0.1',
      verifyToken: verifySessionToken,
    });
    assert.equal(postRes.status, 401);
  });

  it('validates single email addresses and rejects header injection / multi-recipients', () => {
    assert.equal(isValidSingleEmail('customer@example.com'), true);
    assert.equal(isValidSingleEmail('a@b.com, c@d.com'), false);
    assert.equal(isValidSingleEmail('victim@example.com\r\nBcc: spam@evil.com'), false);
    assert.equal(isValidSingleEmail('not-an-email'), false);
  });

  it('reports unconfigured status gracefully when no provider env vars are set', async () => {
    const token = getValidOwnerToken();
    const emptyEnv: Record<string, string | undefined> = {};

    const statusRes = await executeSendEmailStatus({
      authorizationHeader: `Bearer ${token}`,
      env: emptyEnv,
      verifyToken: verifySessionToken,
    });
    assert.equal(statusRes.status, 200);
    assert.equal(statusRes.body.configured, false);
    assert.equal(statusRes.body.provider, null);

    const postRes = await executeSendEmailPost({
      body: {
        to: 'customer@example.com',
        subject: 'Your Quote Ready',
        html: '<p>Quote ready</p>',
        plainText: 'Quote ready',
      },
      authorizationHeader: `Bearer ${token}`,
      clientIp: '10.0.0.2',
      env: emptyEnv,
      verifyToken: verifySessionToken,
    });
    assert.equal(postRes.status, 503);
    assert.equal(postRes.body.configured, false);
    assert.equal(postRes.body.sent, false);
  });

  it('resolves Resend and Gmail SMTP configs cleanly from server env vars', () => {
    const resendCfg = resolveEmailProviderConfig({
      RESEND_API_KEY: 're_test_123',
      EMAIL_FROM: 'Skip The Shop <quotes@skiptheshop.example>',
    });
    assert.equal(resendCfg.configured, true);
    assert.equal(resendCfg.provider, 'resend');
    assert.equal(resendCfg.from, 'Skip The Shop <quotes@skiptheshop.example>');

    const gmailCfg = resolveEmailProviderConfig({
      SMTP_USER: 'owner@gmail.com',
      SMTP_PASS: 'app-password-here',
    });
    assert.equal(gmailCfg.configured, true);
    assert.equal(gmailCfg.provider, 'smtp');
    assert.equal(gmailCfg.smtp?.host, 'smtp.gmail.com');
    assert.equal(gmailCfg.smtp?.port, 465);
    assert.equal(gmailCfg.smtp?.secure, true);
  });

  it('sends authenticated emails via Resend and SMTP transports and strips CR/LF from subjects', async () => {
    const token = getValidOwnerToken();
    const sentPayloads: Array<{ provider: string; subject: string; to: string }> = [];

    const resendRes = await executeSendEmailPost({
      body: {
        to: 'jordan@example.com',
        subject: 'Your Quote\r\nBcc: bad@evil.com',
        html: '<p>Hi Jordan</p>',
        plainText: 'Hi Jordan',
      },
      authorizationHeader: `Bearer ${token}`,
      clientIp: '10.0.0.3',
      env: {
        RESEND_API_KEY: 're_live_mock',
        EMAIL_FROM: 'Skip The Shop <quotes@skiptheshop.example>',
      },
      verifyToken: verifySessionToken,
      transports: {
        sendViaResend: async (_apiKey, payload) => {
          sentPayloads.push({ provider: 'resend', subject: payload.subject, to: payload.to });
          return { id: 're_msg_1' };
        },
      },
    });

    assert.equal(resendRes.status, 200);
    assert.equal(resendRes.body.sent, true);
    assert.equal(resendRes.body.provider, 'resend');
    assert.equal(sentPayloads.length, 1);
    assert.ok(!sentPayloads[0].subject.includes('\r'));
    assert.ok(!sentPayloads[0].subject.includes('\n'));

    const smtpRes = await executeSendEmailPost({
      body: {
        to: 'alex@example.com',
        subject: 'Mechanic En Route (STS-1002)',
        html: '<p>On the way!</p>',
        plainText: 'On the way!',
      },
      authorizationHeader: `Bearer ${token}`,
      clientIp: '10.0.0.4',
      env: {
        SMTP_USER: 'owner@gmail.com',
        SMTP_PASS: 'app-password-here',
      },
      verifyToken: verifySessionToken,
      transports: {
        sendViaSmtp: async (_smtp, payload) => {
          sentPayloads.push({ provider: 'smtp', subject: payload.subject, to: payload.to });
          return { id: '<smtp-msg-2@gmail.com>' };
        },
      },
    });

    assert.equal(smtpRes.status, 200);
    assert.equal(smtpRes.body.sent, true);
    assert.equal(smtpRes.body.provider, 'smtp');
    assert.equal(sentPayloads.length, 2);
  });

  it('rejects malformed recipient emails or empty HTML with 400', async () => {
    const token = getValidOwnerToken();
    const badEmail = await executeSendEmailPost({
      body: {
        to: 'bad-email, second@example.com',
        subject: 'Quote',
        html: '<p>Hello</p>',
      },
      authorizationHeader: `Bearer ${token}`,
      clientIp: '10.0.0.5',
      env: { RESEND_API_KEY: 're_mock' },
      verifyToken: verifySessionToken,
    });
    assert.equal(badEmail.status, 400);

    const emptyHtml = await executeSendEmailPost({
      body: {
        to: 'good@example.com',
        subject: 'Quote',
        html: '',
      },
      authorizationHeader: `Bearer ${token}`,
      clientIp: '10.0.0.6',
      env: { RESEND_API_KEY: 're_mock' },
      verifyToken: verifySessionToken,
    });
    assert.equal(emptyHtml.status, 400);
  });

  it('verifies owner Bearer tokens statelessly across independent Vercel serverless instances when OWNER_OPERATOR_PASSWORD env var is set', async () => {
    const prevMaint = process.env.OWNER_MAINTENANCE_PASSWORD;
    const prevOp = process.env.OWNER_OPERATOR_PASSWORD;
    const prevSecret = process.env.OWNER_SESSION_SECRET;
    try {
      delete process.env.OWNER_MAINTENANCE_PASSWORD;
      process.env.OWNER_OPERATOR_PASSWORD = 'StrongTestPassword1!';
      delete process.env.OWNER_SESSION_SECRET;

      const login = executeOwnerAuthPost({
        body: { action: 'login', username: 'RyanG', password: 'StrongTestPassword1!' },
        clientIp: '10.0.0.7',
      });
      assert.equal(login.status, 200);
      const token = String(login.body.token);

      // Pure stateless verification (no verifyToken override — exact Vercel /api/send-email path)
      const statusRes = await executeSendEmailStatus({
        authorizationHeader: `Bearer ${token}`,
        env: {
          OWNER_OPERATOR_PASSWORD: 'StrongTestPassword1!',
          RESEND_API_KEY: 're_mock',
          EMAIL_FROM: 'Test <quotes@example.com>',
        },
      });
      assert.equal(statusRes.status, 200);
      assert.equal(statusRes.body.configured, true);
      assert.equal(statusRes.body.provider, 'resend');
    } finally {
      if (prevMaint === undefined) delete process.env.OWNER_MAINTENANCE_PASSWORD;
      else process.env.OWNER_MAINTENANCE_PASSWORD = prevMaint;
      if (prevOp === undefined) delete process.env.OWNER_OPERATOR_PASSWORD;
      else process.env.OWNER_OPERATOR_PASSWORD = prevOp;
      if (prevSecret === undefined) delete process.env.OWNER_SESSION_SECRET;
      else process.env.OWNER_SESSION_SECRET = prevSecret;
    }
  });

  it('verifies cryptographic RS256 Firebase Owner ID tokens across Vercel Lambdas even without OWNER_SESSION_SECRET and rejects forged/non-owner tokens', async () => {
    const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
      modulusLength: 2048,
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    });
    const fetchGoogleCerts = async () => ({ 'test-kid-1': publicKey });
    const nowMs = Date.now();
    const nowSec = Math.floor(nowMs / 1000);
    const projectId = 'gen-lang-client-0671687759';

    const validOwnerJwt = createSignedTestFirebaseJwt({
      privateKeyPem: privateKey,
      payload: {
        aud: projectId,
        iss: `https://securetoken.google.com/${projectId}`,
        sub: 'owner-uid-1',
        iat: nowSec - 60,
        exp: nowSec + 3600,
        email: 'marleygaubain@gmail.com',
        email_verified: true,
      },
    });

    // Even when Authorization carries an unverifiable cross-Lambda HMAC token (no env secret),
    // the verified Firebase Owner ID Token authorizes both GET status and POST send!
    const statusRes = await executeSendEmailStatus({
      authorizationHeader: 'Bearer unverifiable.hmac',
      firebaseIdTokenHeader: validOwnerJwt,
      env: {
        RESEND_API_KEY: 're_mock',
        EMAIL_FROM: 'Skip The Shop L.L.C. <quotes@skiptheshop.site>',
      },
      now: nowMs,
      fetchGoogleCerts,
    });
    assert.equal(statusRes.status, 200);
    assert.equal(statusRes.body.configured, true);
    assert.equal(statusRes.body.provider, 'resend');

    const postRes = await executeSendEmailPost({
      body: {
        to: 'customer@example.com',
        subject: 'Your Quote is Ready',
        html: '<p>Ready!</p>',
        plainText: 'Ready!',
      },
      authorizationHeader: 'Bearer unverifiable.hmac',
      firebaseIdTokenHeader: validOwnerJwt,
      clientIp: '10.0.0.8',
      env: {
        RESEND_API_KEY: 're_mock',
        EMAIL_FROM: 'Skip The Shop L.L.C. <quotes@skiptheshop.site>',
      },
      now: nowMs,
      fetchGoogleCerts,
      transports: {
        sendViaResend: async () => ({ id: 're_firebase_ok' }),
      },
    });
    assert.equal(postRes.status, 200);
    assert.equal(postRes.body.sent, true);

    // Non-owner email MUST be rejected with 401
    const nonOwnerJwt = createSignedTestFirebaseJwt({
      privateKeyPem: privateKey,
      payload: {
        aud: projectId,
        iss: `https://securetoken.google.com/${projectId}`,
        sub: 'attacker-uid',
        iat: nowSec - 60,
        exp: nowSec + 3600,
        email: 'random-customer@gmail.com',
        email_verified: true,
      },
    });
    const rejectedNonOwner = await executeSendEmailStatus({
      firebaseIdTokenHeader: nonOwnerJwt,
      env: { RESEND_API_KEY: 're_mock' },
      now: nowMs,
      fetchGoogleCerts,
    });
    assert.equal(rejectedNonOwner.status, 401);

    // Unverified email, expired token, wrong audience, and alg:none MUST all be rejected with 401
    for (const badToken of [
      createSignedTestFirebaseJwt({
        privateKeyPem: privateKey,
        payload: {
          aud: projectId,
          iss: `https://securetoken.google.com/${projectId}`,
          sub: 'owner-uid-1',
          iat: nowSec - 60,
          exp: nowSec + 3600,
          email: 'marleygaubain@gmail.com',
          email_verified: false,
        },
      }),
      createSignedTestFirebaseJwt({
        privateKeyPem: privateKey,
        payload: {
          aud: projectId,
          iss: `https://securetoken.google.com/${projectId}`,
          sub: 'owner-uid-1',
          iat: nowSec - 7200,
          exp: nowSec - 10,
          email: 'marleygaubain@gmail.com',
          email_verified: true,
        },
      }),
      createSignedTestFirebaseJwt({
        privateKeyPem: privateKey,
        payload: {
          aud: 'wrong-project-id',
          iss: 'https://securetoken.google.com/wrong-project-id',
          sub: 'owner-uid-1',
          iat: nowSec - 60,
          exp: nowSec + 3600,
          email: 'marleygaubain@gmail.com',
          email_verified: true,
        },
      }),
      createSignedTestFirebaseJwt({
        privateKeyPem: privateKey,
        alg: 'none',
        payload: {
          aud: projectId,
          iss: `https://securetoken.google.com/${projectId}`,
          sub: 'owner-uid-1',
          iat: nowSec - 60,
          exp: nowSec + 3600,
          email: 'marleygaubain@gmail.com',
          email_verified: true,
        },
      }),
    ]) {
      const res = await executeSendEmailStatus({
        firebaseIdTokenHeader: badToken,
        env: { RESEND_API_KEY: 're_mock' },
        now: nowMs,
        fetchGoogleCerts,
      });
      assert.equal(res.status, 401);
    }

    // Body firebaseIdToken fallback works even when X-Firebase-Id-Token header is omitted
    const bodyFallbackRes = await executeSendEmailPost({
      body: {
        to: 'customer@example.com',
        subject: 'Status Confirmed',
        html: '<p>Confirmed</p>',
        plainText: 'Confirmed',
        firebaseIdToken: validOwnerJwt,
      },
      authorizationHeader: 'Bearer unverifiable.hmac',
      clientIp: '10.0.0.9',
      env: {
        RESEND_API_KEY: 're_mock',
        EMAIL_FROM: 'Skip The Shop L.L.C. <quotes@skiptheshop.site>',
      },
      now: nowMs,
      fetchGoogleCerts,
      transports: {
        sendViaResend: async () => ({ id: 're_body_fallback_ok' }),
      },
    });
    assert.equal(bodyFallbackRes.status, 200);
    assert.equal(bodyFallbackRes.body.sent, true);

    // Fallback to Firebase Identity Toolkit lookup when X.509 cert fetch fails transiently
    const lookupFallbackRes = await executeSendEmailStatus({
      firebaseIdTokenHeader: validOwnerJwt,
      env: {
        RESEND_API_KEY: 're_mock',
        FIREBASE_WEB_API_KEY: 'test-web-key',
      },
      now: nowMs,
      fetchGoogleCerts: async () => {
        throw new Error('transient cert fetch timeout');
      },
      lookupFirebaseUser: async () => ({
        email: 'marleygaubain@gmail.com',
        emailVerified: true,
      }),
    });
    assert.equal(lookupFallbackRes.status, 200);
    assert.equal(lookupFallbackRes.body.configured, true);

    // Missing Firebase token + unverifiable HMAC returns clear no_firebase_token reason
    const staleTabRes = await executeSendEmailPost({
      body: {
        to: 'customer@example.com',
        subject: 'Quote',
        html: '<p>Hi</p>',
      },
      authorizationHeader: 'Bearer unverifiable.hmac',
      clientIp: '10.0.0.10',
      env: { RESEND_API_KEY: 're_mock' },
      now: nowMs,
    });
    assert.equal(staleTabRes.status, 401);
    assert.equal(staleTabRes.body.reason, 'no_firebase_token');
  });
});


