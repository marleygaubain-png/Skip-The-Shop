import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMaskedIntegrationsSummary,
  decryptSecretEnvelope,
  deriveIntegrationsEncryptionKey,
  encryptSecretEnvelope,
  maskSecretValue,
  validateIntegrationFieldUpdate,
} from '../src/server/integrationsStore.ts';
import {
  executeOwnerIntegrationsGet,
  executeOwnerIntegrationsPost,
} from '../api/owner-integrations.ts';

describe('integrationsStore & /api/owner-integrations — Encrypted Portal API Keys', () => {
  it('encrypts and decrypts secrets cleanly with AES-256-GCM using INTEGRATIONS_ENCRYPTION_KEY or FIREBASE_SERVICE_ACCOUNT_JSON', () => {
    const envWithExplicitKey = {
      INTEGRATIONS_ENCRYPTION_KEY: 'super-strong-random-encryption-secret-32chars',
    };
    const keyInfo = deriveIntegrationsEncryptionKey(envWithExplicitKey);
    assert.equal(keyInfo.mode, 'aes-256-gcm');
    assert.equal(keyInfo.key?.length, 32);

    const fakeStripeLive = ['sk', 'live', 'unitTestExample99887766'].join('_');
    const envelope = encryptSecretEnvelope(fakeStripeLive, envWithExplicitKey);
    assert.equal(envelope.alg, 'aes-256-gcm');
    assert.ok(!JSON.stringify(envelope).includes(fakeStripeLive));

    const dec = decryptSecretEnvelope(envelope, envWithExplicitKey);
    assert.equal(dec.ok, true);
    if (dec.ok) {
      assert.equal(dec.value, fakeStripeLive);
    }

    // Wrong key MUST fail authenticated GCM decryption
    const wrongKeyDec = decryptSecretEnvelope(envelope, {
      INTEGRATIONS_ENCRYPTION_KEY: 'different-wrong-key-value-32chars-long',
    });
    assert.equal(wrongKeyDec.ok, false);

    // Service Account JSON private_key also derives a valid AES-256-GCM key automatically (Vercel default)
    const saEnv = {
      FIREBASE_SERVICE_ACCOUNT_JSON: JSON.stringify({
        private_key: ['synthetic-private-key-material-for-unit-test', '0123456789abcdef'].join('-'),
      }),
    };
    const fakeWebhook = ['whsec', 'unitTest1234567890abcdef'].join('_');
    const saEnvelope = encryptSecretEnvelope(fakeWebhook, saEnv);
    assert.equal(saEnvelope.alg, 'aes-256-gcm');
    const saDec = decryptSecretEnvelope(saEnvelope, saEnv);
    assert.equal(saDec.ok, true);
    if (saDec.ok) {
      assert.equal(saDec.value, fakeWebhook);
    }
  });

  it('masks raw secrets safely without exposing sensitive middle characters', () => {
    assert.equal(
      maskSecretValue(['sk', 'live', 'AbCdEfGh1234'].join('_'), 'stripeSecretKey'),
      'sk_live_••••1234'
    );
    assert.equal(
      maskSecretValue(['whsec', 'abcdef1234569876'].join('_'), 'stripeWebhookSecret'),
      'whsec_••••9876'
    );
    assert.equal(
      maskSecretValue(['re', '9988776655443322abcd'].join('_'), 'resendApiKey'),
      're_••••abcd'
    );
    assert.equal(
      maskSecretValue(['AIza', 'UnitTest1234567890wxyz'].join(''), 'geminiApiKey'),
      'AIza••••wxyz'
    );
    assert.equal(maskSecretValue('abcd efgh ijkl mnop', 'smtpPass'), '••••••••mnop');
  });

  it('validates key prefixes, rejects whitespace/CR/LF injection, and checks SMTP port bounds', () => {
    assert.equal(
      validateIntegrationFieldUpdate('stripeSecretKey', ['sk', 'live', 'abc1234567890'].join('_'))
        .valid,
      true
    );
    assert.equal(
      validateIntegrationFieldUpdate('stripeSecretKey', ['pk', 'live', 'publishable_not_secret'].join('_'))
        .valid,
      false
    );
    assert.equal(
      validateIntegrationFieldUpdate('stripeWebhookSecret', ['whsec', 'abc1234567890'].join('_'))
        .valid,
      true
    );
    assert.equal(
      validateIntegrationFieldUpdate('stripeWebhookSecret', 'not_a_webhook_secret').valid,
      false
    );
    assert.equal(
      validateIntegrationFieldUpdate('resendApiKey', ['re', 'abc1234567890'].join('_')).valid,
      true
    );
    assert.equal(
      validateIntegrationFieldUpdate('emailFrom', 'Skip The Shop <quotes@skiptheshop.site>\r\nBcc: evil@bad.com')
        .valid,
      false
    );
    assert.equal(validateIntegrationFieldUpdate('smtpPort', '465').valid, true);
    assert.equal(validateIntegrationFieldUpdate('smtpPort', '99999').valid, false);
  });

  it('builds masked summary with portal precedence over env and never includes raw secret values', () => {
    const rawPortalStripe = ['sk', 'live', 'PORTAL_SECRET_9911'].join('_');
    const rawEnvStripe = ['sk', 'test', 'ENV_FALLBACK_2233'].join('_');
    const rawEnvResend = ['re', 'env_secret_776655'].join('_');
    const rawPortalGemini = ['AIza', 'UnitPortalKey1234567890ABCD'].join('');
    const summary = buildMaskedIntegrationsSummary({
      baseEnv: {
        STRIPE_SECRET_KEY: rawEnvStripe,
        RESEND_API_KEY: rawEnvResend,
        EMAIL_FROM: 'Skip The Shop <quotes@skiptheshop.site>',
        INTEGRATIONS_ENCRYPTION_KEY: 'encryption-key-with-sufficient-length',
      },
      portalValues: {
        stripeSecretKey: rawPortalStripe,
        geminiApiKey: rawPortalGemini,
      },
      decryptionErrors: {},
      updatedAt: 1_780_000_000_000,
      updatedByEmail: 'marleygaubain@gmail.com',
    });

    assert.equal(summary.encryptionMode, 'aes-256-gcm');
    assert.equal(summary.stripe.configured, true);
    assert.equal(summary.stripe.mode, 'live');
    assert.equal(summary.stripe.secretKey.source, 'portal');
    assert.equal(summary.stripe.secretKey.masked, 'sk_live_••••9911');
    assert.equal(summary.email.activeProvider, 'resend');
    assert.equal(summary.email.resendApiKey.source, 'env');
    assert.equal(summary.gemini.configured, true);
    assert.equal(summary.gemini.apiKey.source, 'portal');

    // Serialized JSON response must NEVER contain any raw secret string
    const serialized = JSON.stringify(summary);
    assert.ok(!serialized.includes(rawPortalStripe));
    assert.ok(!serialized.includes(rawEnvStripe));
    assert.ok(!serialized.includes(rawEnvResend));
    assert.ok(!serialized.includes(rawPortalGemini));
  });

  it('rejects unauthenticated GET and POST requests to /api/owner-integrations with 401', async () => {
    const getRes = await executeOwnerIntegrationsGet({
      authorizationHeader: undefined,
      env: {},
    });
    assert.equal(getRes.status, 401);

    const postRes = await executeOwnerIntegrationsPost({
      body: {
        action: 'save',
        updates: { stripeSecretKey: ['sk', 'test', '123456789012345'].join('_') },
      },
      authorizationHeader: 'Bearer forged.invalid.jwt',
      env: {},
    });
    assert.equal(postRes.status, 401);
  });
});
