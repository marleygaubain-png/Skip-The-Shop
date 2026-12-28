import test from 'node:test';
import assert from 'node:assert/strict';
import handler, {
  executeVinPartsLookup,
  extractJsonObject,
  formatEngineFromNhtsa,
  sanitizeVin,
} from '../api/vin-parts-lookup.ts';

test('sanitizeVin strips invalid chars, uppercases, and clamps to 17 chars', () => {
  assert.equal(sanitizeVin(' 2hkrw2h58lh601234-extra '), '2HKRW2H58LH601234');
  assert.equal(sanitizeVin('IOQ12345'), '12345');
});

test('extractJsonObject parses fenced JSON blocks and raw JSON objects', () => {
  const fenced = '```json\n{"oil":{"viscosity":"0W-20"}}\n```';
  assert.deepEqual(extractJsonObject(fenced), { oil: { viscosity: '0W-20' } });
  const wrapped = 'Result:\n{"ok":true}\nDone.';
  assert.deepEqual(extractJsonObject(wrapped), { ok: true });
});

test('formatEngineFromNhtsa builds concise readable engine spec', () => {
  assert.equal(
    formatEngineFromNhtsa({
      DisplacementL: '1.5',
      EngineCylinders: '4',
      EngineConfiguration: 'In-Line',
      Turbo: 'Yes',
      FuelTypePrimary: 'Gasoline',
    }),
    '1.5L I4 Turbo Gasoline'
  );
});

test('executeVinPartsLookup validates VIN length, required vehicle fallback, and missing API key', async () => {
  const badVin = await executeVinPartsLookup({
    body: { vin: 'SHORT123' },
    clientIp: 'test-bad-vin',
    apiKey: 'dummy-key',
  });
  assert.equal(badVin.status, 400);

  const emptyReq = await executeVinPartsLookup({
    body: {},
    clientIp: 'test-empty',
    apiKey: 'dummy-key',
  });
  assert.equal(emptyReq.status, 400);

  const missingKey = await executeVinPartsLookup({
    body: { year: '2020', make: 'Honda', model: 'CR-V EX', engine: '1.5L I4 Turbo' },
    clientIp: 'test-missing-key',
    apiKey: '',
  });
  assert.equal(missingKey.status, 503);
  assert.match(String(missingKey.body.error), /GEMINI_API_KEY/);
});

test('Vercel serverless handler rejects non-POST with JSON 405 and handles OPTIONS cleanly', async () => {
  const headers: Record<string, string> = {};
  let statusCode = 0;
  let jsonBody: unknown = null;
  let ended = false;

  const mockRes = {
    setHeader(k: string, v: string) {
      headers[k] = v;
    },
    status(code: number) {
      statusCode = code;
      return mockRes;
    },
    json(payload: unknown) {
      jsonBody = payload;
    },
    end() {
      ended = true;
    },
  };

  await handler({ method: 'GET' }, mockRes);
  assert.equal(statusCode, 405);
  assert.equal(headers.Allow, 'POST, OPTIONS');
  assert.equal(typeof (jsonBody as { error?: string }).error, 'string');

  await handler({ method: 'OPTIONS' }, mockRes);
  assert.equal(statusCode, 204);
  assert.equal(ended, true);
});
