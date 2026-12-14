import test from 'node:test';
import assert from 'node:assert/strict';
import {
  composeServiceAddress,
  splitServiceAddress,
  verifyServiceAddress,
} from './serviceRadius';

test('splitServiceAddress splits full address into streetAddress, zipCode, city, and state', () => {
  const res = splitServiceAddress('13400 S 5600 W, Herriman, UT 84096');
  assert.equal(res.streetAddress, '13400 S 5600 W');
  assert.equal(res.city, 'Herriman');
  assert.equal(res.state, 'UT');
  assert.equal(res.zipCode, '84096');
});

test('splitServiceAddress does NOT confuse 5-digit Utah street numbers with ZIP codes', () => {
  const res = splitServiceAddress('13400 S 5600 W');
  assert.equal(res.streetAddress, '13400 S 5600 W');
  assert.equal(res.zipCode, '');
});

test('splitServiceAddress handles street + ZIP only (no city/state)', () => {
  const res = splitServiceAddress('13400 S 5600 W, 84096');
  assert.equal(res.streetAddress, '13400 S 5600 W');
  assert.equal(res.zipCode, '84096');
});

test('splitServiceAddress handles standalone 5-digit ZIP code', () => {
  const res = splitServiceAddress('84095');
  assert.equal(res.streetAddress, '');
  assert.equal(res.zipCode, '84095');
  assert.equal(res.city, 'South Jordan');
  assert.equal(res.state, 'UT');
});

test('composeServiceAddress formats clean address from street + Utah ZIP without city/state', () => {
  assert.equal(
    composeServiceAddress({ streetAddress: '13400 S 5600 W', zipCode: '84096' }),
    '13400 S 5600 W, Herriman, UT 84096'
  );
  assert.equal(
    composeServiceAddress({ streetAddress: '10400 S Redwood Rd', zipCode: '84095' }),
    '10400 S Redwood Rd, South Jordan, UT 84095'
  );
});

test('composeServiceAddress handles non-listed ZIP cleanly without city/state', () => {
  assert.equal(
    composeServiceAddress({ streetAddress: '123 Main St', zipCode: '90210' }),
    '123 Main St, 90210'
  );
});

test('verifyServiceAddress resolves instantly from street + 5-digit Utah ZIP with NO city or state', async () => {
  // Local 5-mile free zone (Herriman 84096)
  const local = await verifyServiceAddress({
    streetAddress: '13400 S 5600 W',
    zipCode: '84096',
  });
  assert.equal(local.resolved, true);
  assert.equal(local.withinRadius, true);
  assert.equal(local.isOutsideStandardRadius, false);
  assert.equal(local.distanceMiles, 2.2);

  // Extended travel within 20-mile driving distance (Lehi 84043)
  const lehi = await verifyServiceAddress({
    streetAddress: '1200 E Main St',
    zipCode: '84043',
  });
  assert.equal(lehi.resolved, true);
  assert.equal(lehi.withinRadius, true);
  assert.equal(lehi.isOutsideStandardRadius, false);
  assert.equal(lehi.distanceMiles, 15.4);

  // Outside standard 20-mile driving distance (Salt Lake City 84101)
  const slc = await verifyServiceAddress({
    streetAddress: '200 S Main St',
    zipCode: '84101',
  });
  assert.equal(slc.resolved, true);
  assert.equal(slc.withinRadius, false);
  assert.equal(slc.isOutsideStandardRadius, true);
  assert.equal(slc.distanceMiles, 24.2);

  // Outside Utah territory
  const oos = await verifyServiceAddress({
    streetAddress: '123 Rodeo Dr',
    zipCode: '90210',
  });
  assert.equal(oos.resolved, true);
  assert.equal(oos.withinRadius, false);
  assert.equal(oos.distanceMiles, null);
});

test('verifyServiceAddress uses exact autocomplete coordinates via OSRM with road-adjusted fallback', async () => {
  const mockFetch = (async () =>
    new Response(
      JSON.stringify({
        code: 'Ok',
        routes: [{ distance: 12070.08 }], // 7.5 miles
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    )) as unknown as typeof fetch;

  const res = await verifyServiceAddress(
    {
      streetAddress: '10400 S Redwood Rd',
      zipCode: '84095',
      city: 'South Jordan',
      state: 'UT',
      coords: { lat: 40.5622, lon: -111.9297 },
    },
    mockFetch
  );

  assert.equal(res.resolved, true);
  assert.equal(res.withinRadius, true);
  assert.equal(res.distanceMiles, 7.5);
  assert.equal(res.matchedLabel, 'South Jordan, UT 84095');
});
