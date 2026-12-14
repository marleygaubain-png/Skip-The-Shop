import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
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
  const setup = executeOwnerAuthPost({
    body: { action: 'setup', username: 'RyanG', password: 'TestPassword123!' },
    clientIp: '127.0.0.1',
  });
  assert.equal(setup.status, 201);
  return String(setup.body.token);
}

describe('/api/send-email — Authenticated Automatic Customer Email Delivery', () => {
  beforeEach(() => {
    __resetOwnerAuthStateForTests();
    __resetEmailRateLimitForTests();
  });

  it('rejects unauthenticated GET and POST requests with 401', async () => {
    const statusRes = executeSendEmailStatus({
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

    const statusRes = executeSendEmailStatus({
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

  it('verifies owner Bearer tokens statelessly across independent Vercel serverless instances when OWNER_PORTAL env vars are set', () => {
    const prevUser = process.env.OWNER_PORTAL_USERNAME;
    const prevPass = process.env.OWNER_PORTAL_PASSWORD;
    const prevSecret = process.env.OWNER_SESSION_SECRET;
    try {
      process.env.OWNER_PORTAL_USERNAME = 'OwnerTest';
      process.env.OWNER_PORTAL_PASSWORD = 'StrongTestPassword1!';
      delete process.env.OWNER_SESSION_SECRET;

      const login = executeOwnerAuthPost({
        body: { action: 'login', username: 'OwnerTest', password: 'StrongTestPassword1!' },
        clientIp: '10.0.0.7',
      });
      assert.equal(login.status, 200);
      const token = String(login.body.token);

      // Pure stateless verification (no verifyToken override — exact Vercel /api/send-email path)
      const statusRes = executeSendEmailStatus({
        authorizationHeader: `Bearer ${token}`,
        env: {
          OWNER_PORTAL_USERNAME: 'OwnerTest',
          OWNER_PORTAL_PASSWORD: 'StrongTestPassword1!',
          RESEND_API_KEY: 're_mock',
          EMAIL_FROM: 'Test <quotes@example.com>',
        },
      });
      assert.equal(statusRes.status, 200);
      assert.equal(statusRes.body.configured, true);
      assert.equal(statusRes.body.provider, 'resend');
    } finally {
      if (prevUser === undefined) delete process.env.OWNER_PORTAL_USERNAME;
      else process.env.OWNER_PORTAL_USERNAME = prevUser;
      if (prevPass === undefined) delete process.env.OWNER_PORTAL_PASSWORD;
      else process.env.OWNER_PORTAL_PASSWORD = prevPass;
      if (prevSecret === undefined) delete process.env.OWNER_SESSION_SECRET;
      else process.env.OWNER_SESSION_SECRET = prevSecret;
    }
  });
});


