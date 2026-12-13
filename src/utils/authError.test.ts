import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { extractAuthErrorCode, formatGoogleAuthError } from './authError';

describe('authError — Firebase Google Sign-In diagnostics', () => {
  it('extracts Firebase auth error codes from objects and message strings', () => {
    assert.equal(
      extractAuthErrorCode({ code: 'auth/unauthorized-domain' }),
      'auth/unauthorized-domain'
    );
    assert.equal(
      extractAuthErrorCode(new Error('Firebase: Error (auth/popup-blocked).')),
      'auth/popup-blocked'
    );
    assert.equal(extractAuthErrorCode('unexpected'), 'auth/unknown');
  });

  it('produces actionable unauthorized-domain guidance with the current host', () => {
    const formatted = formatGoogleAuthError(
      { code: 'auth/unauthorized-domain' },
      'skip-the-shop.vercel.app'
    );
    assert.equal(formatted.tone, 'error');
    assert.equal(formatted.unauthorizedHost, 'skip-the-shop.vercel.app');
    assert.ok(formatted.message.includes('skip-the-shop.vercel.app'));
    assert.ok(formatted.message.includes('Authorized domains'));
    assert.ok(formatted.durationMs >= 10000);
  });

  it('distinguishes user-closed popup (info) from popup-blocked and network errors (error)', () => {
    const closed = formatGoogleAuthError({ code: 'auth/popup-closed-by-user' });
    assert.equal(closed.tone, 'info');

    const blocked = formatGoogleAuthError({ code: 'auth/popup-blocked' });
    assert.equal(blocked.tone, 'error');
    assert.ok(blocked.message.toLowerCase().includes('popup'));

    const net = formatGoogleAuthError({ code: 'auth/network-request-failed' });
    assert.equal(net.tone, 'error');
    assert.ok(net.message.toLowerCase().includes('network'));
  });
});
