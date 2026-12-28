import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  __resetEmailRateLimitForTests,
  executeSendEmailPost,
  executeSendEmailStatus,
  isValidSingleEmail,
  resolveEmailProviderConfig,
  type EmailTransportPayload,
  type EmailProviderConfig,
} from '../api/send-email.ts';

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

const TEST_RSA_KEYS = crypto.generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
});

const PROJECT_ID = 'gen-lang-client-0671687759';

function buildValidOwnerJwt(nowMs = Date.now(), email = 'marleygaubain@gmail.com'): {
  jwt: string;
  fetchGoogleCerts: () => Promise<Record<string, string>>;
  nowMs: number;
} {
  const nowSec = Math.floor(nowMs / 1000);
  const jwt = createSignedTestFirebaseJwt({
    privateKeyPem: TEST_RSA_KEYS.privateKey,
    payload: {
      aud: PROJECT_ID,
      iss: `https://securetoken.google.com/${PROJECT_ID}`,
      sub: 'owner-uid-1',
      iat: nowSec - 60,
      exp: nowSec + 3600,
      email,
      email_verified: true,
    },
  });
  return {
    jwt,
    fetchGoogleCerts: async () => ({ 'test-kid-1': TEST_RSA_KEYS.publicKey }),
    nowMs,
  };
}

describe('/api/send-email — Verified Firebase Owner Google Auth Email Delivery', () => {
  beforeEach(() => {
    __resetEmailRateLimitForTests();
  });

  it('rejects unauthenticated GET and POST requests with 401', async () => {
    const statusRes = await executeSendEmailStatus({
      authorizationHeader: undefined,
    });
    assert.equal(statusRes.status, 401);

    const postRes = await executeSendEmailPost({
      body: {
        to: 'customer@example.com',
        subject: 'Quote Ready',
        html: '<p>Hello</p>',
      },
      authorizationHeader: 'Bearer not-a-jwt',
      clientIp: '10.0.0.1',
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
    const { jwt, fetchGoogleCerts, nowMs } = buildValidOwnerJwt();
    const emptyEnv: Record<string, string | undefined> = {};

    const statusRes = await executeSendEmailStatus({
      authorizationHeader: `Bearer ${jwt}`,
      env: emptyEnv,
      now: nowMs,
      fetchGoogleCerts,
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
      authorizationHeader: `Bearer ${jwt}`,
      clientIp: '10.0.0.2',
      env: emptyEnv,
      now: nowMs,
      fetchGoogleCerts,
    });
    assert.equal(postRes.status, 503);
    assert.equal(postRes.body.configured, false);
    assert.equal(postRes.body.sent, false);
  });

  it('resolves Resend and Gmail SMTP configs cleanly from server env vars', () => {
    const resendCfg = resolveEmailProviderConfig({
      RESEND_API_KEY: 're_test_123',
      EMAIL_FROM: 'Skip The Shop <quotes@skiptheshop.site>',
    });
    assert.equal(resendCfg.configured, true);
    assert.equal(resendCfg.provider, 'resend');
    assert.equal(resendCfg.from, 'Skip The Shop <quotes@skiptheshop.site>');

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
    const { jwt, fetchGoogleCerts, nowMs } = buildValidOwnerJwt();
    const sentPayloads: Array<{ provider: string; subject: string; to: string }> = [];

    const resendRes = await executeSendEmailPost({
      body: {
        to: 'jordan@example.com',
        subject: 'Your Quote\r\nBcc: bad@evil.com',
        html: '<p>Hi Jordan</p>',
        plainText: 'Hi Jordan',
      },
      authorizationHeader: `Bearer ${jwt}`,
      clientIp: '10.0.0.3',
      env: {
        RESEND_API_KEY: 're_live_mock',
        EMAIL_FROM: 'Skip The Shop <quotes@skiptheshop.site>',
      },
      now: nowMs,
      fetchGoogleCerts,
      transports: {
        sendViaResend: async (_apiKey: string, payload: EmailTransportPayload) => {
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
      authorizationHeader: `Bearer ${jwt}`,
      clientIp: '10.0.0.4',
      env: {
        SMTP_USER: 'owner@gmail.com',
        SMTP_PASS: 'app-password-here',
      },
      now: nowMs,
      fetchGoogleCerts,
      transports: {
        sendViaSmtp: async (
          _smtp: NonNullable<EmailProviderConfig['smtp']>,
          payload: EmailTransportPayload
        ) => {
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
    const { jwt, fetchGoogleCerts, nowMs } = buildValidOwnerJwt();

    const badEmail = await executeSendEmailPost({
      body: {
        to: 'bad-email, second@example.com',
        subject: 'Quote',
        html: '<p>Hello</p>',
      },
      authorizationHeader: `Bearer ${jwt}`,
      clientIp: '10.0.0.5',
      env: { RESEND_API_KEY: 're_mock' },
      now: nowMs,
      fetchGoogleCerts,
    });
    assert.equal(badEmail.status, 400);

    const emptyHtml = await executeSendEmailPost({
      body: {
        to: 'good@example.com',
        subject: 'Quote',
        html: '',
      },
      authorizationHeader: `Bearer ${jwt}`,
      clientIp: '10.0.0.6',
      env: { RESEND_API_KEY: 're_mock' },
      now: nowMs,
      fetchGoogleCerts,
    });
    assert.equal(emptyHtml.status, 400);
  });

  it('verifies cryptographic RS256 Firebase Owner ID tokens and rejects non-owner, unverified, expired, or alg:none tokens', async () => {
    const { jwt: validOwnerJwt, fetchGoogleCerts, nowMs } = buildValidOwnerJwt();
    const nowSec = Math.floor(nowMs / 1000);

    // Non-owner email MUST be rejected with 401
    const nonOwnerJwt = createSignedTestFirebaseJwt({
      privateKeyPem: TEST_RSA_KEYS.privateKey,
      payload: {
        aud: PROJECT_ID,
        iss: `https://securetoken.google.com/${PROJECT_ID}`,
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
        privateKeyPem: TEST_RSA_KEYS.privateKey,
        payload: {
          aud: PROJECT_ID,
          iss: `https://securetoken.google.com/${PROJECT_ID}`,
          sub: 'owner-uid-1',
          iat: nowSec - 60,
          exp: nowSec + 3600,
          email: 'marleygaubain@gmail.com',
          email_verified: false,
        },
      }),
      createSignedTestFirebaseJwt({
        privateKeyPem: TEST_RSA_KEYS.privateKey,
        payload: {
          aud: PROJECT_ID,
          iss: `https://securetoken.google.com/${PROJECT_ID}`,
          sub: 'owner-uid-1',
          iat: nowSec - 7200,
          exp: nowSec - 10,
          email: 'marleygaubain@gmail.com',
          email_verified: true,
        },
      }),
      createSignedTestFirebaseJwt({
        privateKeyPem: TEST_RSA_KEYS.privateKey,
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
        privateKeyPem: TEST_RSA_KEYS.privateKey,
        alg: 'none',
        payload: {
          aud: PROJECT_ID,
          iss: `https://securetoken.google.com/${PROJECT_ID}`,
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
        localId: 'owner-uid-1',
        email: 'marleygaubain@gmail.com',
        emailVerified: true,
      }),
    });
    assert.equal(lookupFallbackRes.status, 200);
    assert.equal(lookupFallbackRes.body.configured, true);
  });
});
