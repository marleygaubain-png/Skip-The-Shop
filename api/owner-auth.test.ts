import test from 'node:test';
import assert from 'node:assert/strict';
import {
  __resetOwnerAuthStateForTests,
  executeOwnerAuthPost,
  executeOwnerAuthStatus,
} from './owner-auth';

function withTestOwnerEnv(
  overrides: Partial<
    Record<'OWNER_MAINTENANCE_PASSWORD' | 'OWNER_OPERATOR_PASSWORD' | 'OWNER_SESSION_SECRET', string>
  >,
  fn: () => void
) {
  const prevMaint = process.env.OWNER_MAINTENANCE_PASSWORD;
  const prevOp = process.env.OWNER_OPERATOR_PASSWORD;
  const prevSecret = process.env.OWNER_SESSION_SECRET;

  delete process.env.OWNER_MAINTENANCE_PASSWORD;
  delete process.env.OWNER_OPERATOR_PASSWORD;
  delete process.env.OWNER_SESSION_SECRET;

  if (overrides.OWNER_MAINTENANCE_PASSWORD !== undefined) {
    process.env.OWNER_MAINTENANCE_PASSWORD = overrides.OWNER_MAINTENANCE_PASSWORD;
  }
  if (overrides.OWNER_OPERATOR_PASSWORD !== undefined) {
    process.env.OWNER_OPERATOR_PASSWORD = overrides.OWNER_OPERATOR_PASSWORD;
  }
  if (overrides.OWNER_SESSION_SECRET !== undefined) {
    process.env.OWNER_SESSION_SECRET = overrides.OWNER_SESSION_SECRET;
  }

  __resetOwnerAuthStateForTests();
  try {
    fn();
  } finally {
    if (prevMaint === undefined) delete process.env.OWNER_MAINTENANCE_PASSWORD;
    else process.env.OWNER_MAINTENANCE_PASSWORD = prevMaint;
    if (prevOp === undefined) delete process.env.OWNER_OPERATOR_PASSWORD;
    else process.env.OWNER_OPERATOR_PASSWORD = prevOp;
    if (prevSecret === undefined) delete process.env.OWNER_SESSION_SECRET;
    else process.env.OWNER_SESSION_SECRET = prevSecret;
    __resetOwnerAuthStateForTests();
  }
}

test('always reports configured: true and permanently blocks self-signup actions with 403', () => {
  withTestOwnerEnv({}, () => {
    const status = executeOwnerAuthStatus({});
    assert.equal(status.status, 200);
    assert.equal(status.body.configured, true);
    assert.equal(status.body.authenticated, false);
    assert.equal(status.body.username, null);
    assert.equal(status.body.roleTitle, null);

    for (const blockedAction of ['setup', 'signup', 'register']) {
      const res = executeOwnerAuthPost({
        body: { action: blockedAction, username: 'NewUser', password: 'demo-password-123' },
        clientIp: '10.0.0.1',
      });
      assert.equal(res.status, 403);
    }
  });
});

test('allows only MarleyA (Website Maintenance) and RyanG (Owner & Operator), rejects any other username, and verifies/revokes tokens', () => {
  withTestOwnerEnv(
    {
      OWNER_MAINTENANCE_PASSWORD: 'test-maint-password-1',
      OWNER_OPERATOR_PASSWORD: 'test-operator-password-2',
    },
    () => {
      // Arbitrary username is strictly rejected
      const stranger = executeOwnerAuthPost({
        body: { action: 'login', username: 'RandomAdmin', password: 'test-maint-password-1' },
        clientIp: '10.0.0.2',
      });
      assert.equal(stranger.status, 401);

      // MarleyA logs in (case-insensitive username, exact password) -> Website Maintenance
      const marleyRes = executeOwnerAuthPost({
        body: { action: 'login', username: 'marleya', password: 'test-maint-password-1' },
        clientIp: '10.0.0.3',
      });
      assert.equal(marleyRes.status, 200);
      assert.equal(marleyRes.body.authenticated, true);
      assert.equal(marleyRes.body.username, 'MarleyA');
      assert.equal(marleyRes.body.roleTitle, 'Website Maintenance');
      const marleyToken = String(marleyRes.body.token || '');
      assert.ok(marleyToken.includes('.'));

      // Status verifies Bearer token and returns canonical username + roleTitle
      const statusOk = executeOwnerAuthStatus({
        authorizationHeader: `Bearer ${marleyToken}`,
      });
      assert.equal(statusOk.status, 200);
      assert.equal(statusOk.body.authenticated, true);
      assert.equal(statusOk.body.username, 'MarleyA');
      assert.equal(statusOk.body.roleTitle, 'Website Maintenance');

      // Tampered token fails verification
      const statusTampered = executeOwnerAuthStatus({
        authorizationHeader: `Bearer ${marleyToken}tampered`,
      });
      assert.equal(statusTampered.body.authenticated, false);

      // RyanG logs in -> Owner & Operator
      const ryanRes = executeOwnerAuthPost({
        body: { action: 'login', username: 'RyanG', password: 'test-operator-password-2' },
        clientIp: '10.0.0.4',
      });
      assert.equal(ryanRes.status, 200);
      assert.equal(ryanRes.body.authenticated, true);
      assert.equal(ryanRes.body.username, 'RyanG');
      assert.equal(ryanRes.body.roleTitle, 'Owner & Operator');

      // Cross-account password does NOT work
      const wrongPassForRyan = executeOwnerAuthPost({
        body: { action: 'login', username: 'RyanG', password: 'test-maint-password-1' },
        clientIp: '10.0.0.4',
      });
      assert.equal(wrongPassForRyan.status, 401);

      // Logout revokes token
      const logoutRes = executeOwnerAuthPost({
        body: { action: 'logout' },
        authorizationHeader: `Bearer ${marleyToken}`,
        clientIp: '10.0.0.3',
      });
      assert.equal(logoutRes.status, 200);

      const statusAfterLogout = executeOwnerAuthStatus({
        authorizationHeader: `Bearer ${marleyToken}`,
      });
      assert.equal(statusAfterLogout.body.authenticated, false);
    }
  );
});

test('enforces per-IP brute-force rate limiting after 10 consecutive failed sign-ins', () => {
  withTestOwnerEnv(
    {
      OWNER_OPERATOR_PASSWORD: 'test-operator-password-2',
    },
    () => {
      for (let i = 0; i < 10; i++) {
        const fail = executeOwnerAuthPost({
          body: { action: 'login', username: 'RyanG', password: `bad-guess-${i}` },
          clientIp: '10.0.0.99',
        });
        assert.equal(fail.status, 401);
      }

      const throttled = executeOwnerAuthPost({
        body: { action: 'login', username: 'RyanG', password: 'test-operator-password-2' },
        clientIp: '10.0.0.99',
      });
      assert.equal(throttled.status, 429);
    }
  );
});
