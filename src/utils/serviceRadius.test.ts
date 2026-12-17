import test from 'node:test';
import assert from 'node:assert/strict';
import {
  composeServiceAddress,
  evaluateServiceZone,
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

test('composeServiceAddress formats clean address from street + Utah ZIP or city', () => {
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

test('verifyServiceAddress resolves Zone 1, Zone 2, and Zone 3 instantly without mileage math', async () => {
  // Zone 1: Herriman 84096 ($0 included)
  const z1 = await verifyServiceAddress({
    streetAddress: '13400 S 5600 W',
    zipCode: '84096',
  });
  assert.equal(z1.resolved, true);
  assert.equal(z1.zoneId, 'zone-1');
  assert.equal(z1.flatFee, 0);
  assert.equal(z1.isCustomQuote, false);
  assert.equal(z1.isOutsideStandardRadius, false);
  assert.equal(z1.estimateLineText, 'Mobile Travel: Included ($0)');

  // Zone 1: Lehi 84043 ($0 included)
  const lehi = await verifyServiceAddress({
    streetAddress: '1200 E Main St',
    zipCode: '84043',
  });
  assert.equal(lehi.resolved, true);
  assert.equal(lehi.zoneId, 'zone-1');
  assert.equal(lehi.flatFee, 0);

  // Zone 2: Salt Lake City 84101 (+$20 flat)
  const slc = await verifyServiceAddress({
    streetAddress: '200 S Main St',
    zipCode: '84101',
  });
  assert.equal(slc.resolved, true);
  assert.equal(slc.zoneId, 'zone-2');
  assert.equal(slc.flatFee, 20);
  assert.equal(slc.isCustomQuote, false);
  assert.equal(slc.isOutsideStandardRadius, false);
  assert.equal(slc.estimateLineText, 'Extended Area Flat Travel Fee: +$20');

  // Zone 3: Park City 84060 (Custom Flat Quote)
  const parkCity = await verifyServiceAddress({
    streetAddress: '500 Main St',
    zipCode: '84060',
  });
  assert.equal(parkCity.resolved, true);
  assert.equal(parkCity.zoneId, 'zone-3');
  assert.equal(parkCity.flatFee, null);
  assert.equal(parkCity.isCustomQuote, true);
  assert.equal(parkCity.isOutsideStandardRadius, true);
  assert.equal(
    parkCity.estimateLineText,
    'Out-of-Area Travel: Custom Flat Quote (Sent for your approval before locking slot)'
  );

  // Zone 3: Unlisted ZIP 90210 (Custom Flat Quote)
  const oos = await verifyServiceAddress({
    streetAddress: '123 Rodeo Dr',
    zipCode: '90210',
  });
  assert.equal(oos.resolved, true);
  assert.equal(oos.zoneId, 'zone-3');
  assert.equal(oos.isCustomQuote, true);
});

test('verifyServiceAddress respects explicit selectedZoneOption over ZIP fallback', async () => {
  const res = await verifyServiceAddress({
    streetAddress: '100 Main St',
    zipCode: '84096',
    city: 'Salt Lake City',
    selectedZoneOption: 'Salt Lake City',
  });
  assert.equal(res.resolved, true);
  assert.equal(res.zoneId, 'zone-2');
  assert.equal(res.flatFee, 20);
  assert.equal(res.matchedCity, 'Salt Lake City');
});

test('evaluateServiceZone resolves standalone city names directly', () => {
  const res = evaluateServiceZone('Cottonwood Heights');
  assert.equal(res.resolved, true);
  assert.equal(res.zoneId, 'zone-2');
  assert.equal(res.flatFee, 20);
});
