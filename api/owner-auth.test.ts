import test from 'node:test';
import assert from 'node:assert/strict';
import {
  __resetOwnerAuthStateForTests,
  executeOwnerAuthPost,
  executeOwnerAuthStatus,
} from './owner-auth';

function withClearedOwnerEnv(fn: () => void) {
  const prevUser = process.env.OWNER_PORTAL_USERNAME;
  const prevPass = process.env.OWNER_PORTAL_PASSWORD;
  delete process.env.OWNER_PORTAL_USERNAME;
  delete process.env.OWNER_PORTAL_PASSWORD;
  __resetOwnerAuthStateForTests();
  try {
    fn();
  } finally {
    if (prevUser === undefined) delete process.env.OWNER_PORTAL_USERNAME;
    else process.env.OWNER_PORTAL_USERNAME = prevUser;
    if (prevPass === undefined) delete process.env.OWNER_PORTAL_PASSWORD;
    else process.env.OWNER_PORTAL_PASSWORD = prevPass;
    __resetOwnerAuthStateForTests();
  }
}

test('unconfigured state reports configured: false and blocks login until initialized', () => {
  withClearedOwnerEnv(() => {
    const status = executeOwnerAuthStatus({});
    assert.equal(status.status, 200);
    assert.equal(status.body.configured, false);
    assert.equal(status.body.authenticated, false);

    const loginAttempt = executeOwnerAuthPost({
      body: { action: 'login', username: 'owner-user', password: 'demo-password' },
      clientIp: '10.0.0.1',
    });
    assert.equal(loginAttempt.status, 412);
  });
});

test('first-run setup claims credentials once, issues valid Bearer token, and locks further setup', () => {
  withClearedOwnerEnv(() => {
    const setupRes = executeOwnerAuthPost({
      body: { action: 'setup', username: 'ShopAdmin', password: 'sample-pass-123' },
      clientIp: '10.0.0.2',
    });
    assert.equal(setupRes.status, 201);
    assert.equal(setupRes.body.authenticated, true);
    assert.equal(setupRes.body.username, 'ShopAdmin');
    const token = String(setupRes.body.token || '');
    assert.ok(token.includes('.'));

    // Second setup attempt must be locked with 409
    const secondSetup = executeOwnerAuthPost({
      body: { action: 'setup', username: 'Attacker', password: 'evil-password' },
      clientIp: '10.0.0.3',
    });
    assert.equal(secondSetup.status, 409);

    // Bearer token verifies cleanly on status check
    const statusOk = executeOwnerAuthStatus({
      authorizationHeader: `Bearer ${token}`,
    });
    assert.equal(statusOk.status, 200);
    assert.equal(statusOk.body.authenticated, true);
    assert.equal(statusOk.body.username, 'ShopAdmin');

    // Tampered token fails verification
    const statusTampered = executeOwnerAuthStatus({
      authorizationHeader: `Bearer ${token}tampered`,
    });
    assert.equal(statusTampered.body.authenticated, false);

    // Valid login succeeds (case-insensitive username, exact password)
    const loginOk = executeOwnerAuthPost({
      body: { action: 'login', username: 'shopadmin', password: 'sample-pass-123' },
      clientIp: '10.0.0.4',
    });
    assert.equal(loginOk.status, 200);
    assert.equal(loginOk.body.authenticated, true);

    // Wrong password fails with 401
    const loginBad = executeOwnerAuthPost({
      body: { action: 'login', username: 'ShopAdmin', password: 'wrong-password' },
      clientIp: '10.0.0.4',
    });
    assert.equal(loginBad.status, 401);

    // Logout revokes token
    const logoutRes = executeOwnerAuthPost({
      body: { action: 'logout' },
      authorizationHeader: `Bearer ${token}`,
      clientIp: '10.0.0.2',
    });
    assert.equal(logoutRes.status, 200);

    const statusAfterLogout = executeOwnerAuthStatus({
      authorizationHeader: `Bearer ${token}`,
    });
    assert.equal(statusAfterLogout.body.authenticated, false);
  });
});

test('process.env credentials override claimed fallback and enforce rate limiting on repeated failures', () => {
  withClearedOwnerEnv(() => {
    process.env.OWNER_PORTAL_USERNAME = 'EnvOwner';
    process.env.OWNER_PORTAL_PASSWORD = 'env-secret-value';

    const status = executeOwnerAuthStatus({});
    assert.equal(status.body.configured, true);
    assert.equal(status.body.configSource, 'env');

    // Setup is disabled when env vars are set
    const setupBlocked = executeOwnerAuthPost({
      body: { action: 'setup', username: 'Other', password: 'other-password' },
      clientIp: '10.0.0.5',
    });
    assert.equal(setupBlocked.status, 409);

    // Valid env login works
    const ok = executeOwnerAuthPost({
      body: { action: 'login', username: 'EnvOwner', password: 'env-secret-value' },
      clientIp: '10.0.0.6',
    });
    assert.equal(ok.status, 200);
    assert.equal(ok.body.authenticated, true);

    // 10 consecutive failed attempts trigger 429 on the 11th
    for (let i = 0; i < 10; i++) {
      const fail = executeOwnerAuthPost({
        body: { action: 'login', username: 'EnvOwner', password: `bad-${i}` },
        clientIp: '10.0.0.99',
      });
      assert.equal(fail.status, 401);
    }
    const throttled = executeOwnerAuthPost({
      body: { action: 'login', username: 'EnvOwner', password: 'env-secret-value' },
      clientIp: '10.0.0.99',
    });
    assert.equal(throttled.status, 429);
  });
});
