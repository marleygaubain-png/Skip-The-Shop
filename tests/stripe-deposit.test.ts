import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  createStripeDepositCheckoutSession,
  getStripeConfig,
  parseRemovedServicesList,
  resolveSafePublicOrigin,
  retrieveStripeCheckoutSession,
  verifyStripeWebhookSignature,
} from '../src/server/stripeApi.ts';

describe('stripeApi — Stripe Checkout Session Creation & Raw-Body Webhook HMAC Security', () => {
  it('detects live, test, and unconfigured Stripe secret keys cleanly', () => {
    assert.equal(getStripeConfig({}).mode, 'unconfigured');
    assert.equal(getStripeConfig({ STRIPE_SECRET_KEY: 'invalid_key' }).configured, false);

    const testCfg = getStripeConfig({ STRIPE_SECRET_KEY: 'sk_test_12345' });
    assert.equal(testCfg.configured, true);
    assert.equal(testCfg.mode, 'test');

    const liveCfg = getStripeConfig({ STRIPE_SECRET_KEY: 'sk_live_98765' });
    assert.equal(liveCfg.configured, true);
    assert.equal(liveCfg.mode, 'live');
  });

  it('resolves safe public origin and ignores placeholder MY_APP_URL values', () => {
    assert.equal(
      resolveSafePublicOrigin('https://www.skiptheshop.site/book', {}),
      'https://www.skiptheshop.site'
    );
    assert.equal(
      resolveSafePublicOrigin('', { APP_URL: 'MY_APP_URL' }),
      'https://www.skiptheshop.site'
    );
  });

  it('creates Stripe Checkout deposit session with exact cents, metadata, and return URLs', async () => {
    let capturedUrl = '';
    let capturedBody = '';

    const session = await createStripeDepositCheckoutSession({
      secretKey: 'sk_test_mock_secret',
      appointmentId: 'appt_123',
      appointmentCode: 'STS-4821',
      customerUid: 'uid_abc',
      customerEmail: 'customer@example.com',
      customerName: 'Jordan Taylor',
      vehicleTitle: '2022 Toyota Tacoma',
      date: '2026-05-14',
      timeFrame: '10:00 AM',
      depositDollars: 25,
      effectiveTotalDollars: 104.5,
      removedServices: ['airFilter'],
      origin: 'https://www.skiptheshop.site',
      fetchFn: (async (url: string | URL | Request, init?: RequestInit) => {
        capturedUrl = String(url);
        capturedBody = String(init?.body || '');
        return new Response(
          JSON.stringify({
            id: 'cs_test_a1B2c3D4e5',
            url: 'https://checkout.stripe.com/c/pay/cs_test_a1B2c3D4e5',
            payment_status: 'unpaid',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }) as unknown as typeof fetch,
    });

    assert.equal(capturedUrl, 'https://api.stripe.com/v1/checkout/sessions');
    assert.equal(session.id, 'cs_test_a1B2c3D4e5');

    const parsed = new URLSearchParams(capturedBody);
    assert.equal(parsed.get('mode'), 'payment');
    assert.equal(parsed.get('line_items[0][price_data][unit_amount]'), '2500');
    assert.equal(parsed.get('metadata[appointmentId]'), 'appt_123');
    assert.equal(parsed.get('metadata[appointmentCode]'), 'STS-4821');
    assert.equal(parsed.get('metadata[removedServices]'), 'airFilter');
    assert.match(String(parsed.get('success_url')), /payment=success/);
    assert.match(String(parsed.get('cancel_url')), /payment=cancelled/);
  });

  it('validates Checkout Session ID format before calling Stripe REST API', async () => {
    await assert.rejects(
      () =>
        retrieveStripeCheckoutSession({
          secretKey: 'sk_test_mock',
          sessionId: '../../malicious_path',
        }),
      /Invalid Stripe Checkout session ID/
    );
  });

  it('filters parseRemovedServicesList strictly to allowed optional service keys', () => {
    assert.deepEqual(
      parseRemovedServicesList('airFilter, invalidKey, wiperLeft'),
      ['airFilter', 'wiperLeft']
    );
    assert.deepEqual(
      parseRemovedServicesList(['wipersAll', 'oilFilter', 42]),
      ['wipersAll']
    );
  });

  it('verifies raw-body Stripe webhook HMAC-SHA256 signatures and blocks tampering or replay attacks', () => {
    const webhookSecret = 'whsec_test_secret_key_123456';
    const nowSec = 1_780_000_000;
    const rawPayload = JSON.stringify({
      id: 'evt_test_1',
      type: 'checkout.session.completed',
      data: {
        object: {
          id: 'cs_test_abc123',
          payment_status: 'paid',
          amount_total: 2500,
          metadata: { appointmentId: 'appt_123' },
        },
      },
    });

    const validSig = crypto
      .createHmac('sha256', webhookSecret)
      .update(`${nowSec}.${rawPayload}`, 'utf8')
      .digest('hex');

    // 1. Valid Buffer body + valid signature within tolerance -> passes
    const verified = verifyStripeWebhookSignature({
      rawBody: Buffer.from(rawPayload, 'utf8'),
      signatureHeader: `t=${nowSec},v1=${validSig}`,
      webhookSecret,
      nowSec: nowSec + 30,
    });
    assert.equal(verified.valid, true);
    if (verified.valid) {
      assert.equal(verified.event.type, 'checkout.session.completed');
    }

    // 2. Tampered body (e.g. modified amount_total) -> rejected
    const tamperedBody = rawPayload.replace('2500', '50');
    const tamperedRes = verifyStripeWebhookSignature({
      rawBody: tamperedBody,
      signatureHeader: `t=${nowSec},v1=${validSig}`,
      webhookSecret,
      nowSec,
    });
    assert.equal(tamperedRes.valid, false);

    // 3. Replay outside 300-second tolerance window -> rejected
    const replayRes = verifyStripeWebhookSignature({
      rawBody: rawPayload,
      signatureHeader: `t=${nowSec},v1=${validSig}`,
      webhookSecret,
      nowSec: nowSec + 601,
    });
    assert.equal(replayRes.valid, false);

    // 4. Wrong webhook secret -> rejected
    const wrongSecretRes = verifyStripeWebhookSignature({
      rawBody: rawPayload,
      signatureHeader: `t=${nowSec},v1=${validSig}`,
      webhookSecret: 'whsec_wrong_secret',
      nowSec,
    });
    assert.equal(wrongSecretRes.valid, false);
  });
});
