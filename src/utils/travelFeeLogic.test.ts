import assert from 'node:assert/strict';
import test from 'node:test';
import {
  matchTravelZone,
  OTHER_ZONE_3_OPTION,
  siteConfig,
  TRAVEL_ZONES,
  ZONE_1_CITIES,
  ZONE_2_CITIES,
  ZONE_3_EXAMPLE_CITIES,
} from '../config/siteConfig';
import {
  calculateZoneTravelFee,
  formatCustomerTravelLine,
  getInitialEstimateTravelDisplay,
  getTravelInvoiceRowParts,
  resolveAppointmentTravelFields,
  roundToCents,
} from './travelFeeLogic';

test('siteConfig defines exactly 3 Flat Service Zones with all required cities and rates', () => {
  assert.equal(siteConfig.travelZones.length, 3);
  assert.equal(TRAVEL_ZONES[0].id, 'zone-1');
  assert.equal(TRAVEL_ZONES[0].flatFee, 0);
  assert.equal(TRAVEL_ZONES[0].estimateLineText, 'Mobile Travel: Included ($0)');
  assert.deepEqual(ZONE_1_CITIES, [
    'Herriman',
    'Riverton',
    'Bluffdale',
    'South Jordan',
    'Draper',
    'West Jordan',
    'Sandy',
    'Midvale',
    'Copperton',
    'Lehi',
  ]);

  assert.equal(TRAVEL_ZONES[1].id, 'zone-2');
  assert.equal(TRAVEL_ZONES[1].flatFee, 20);
  assert.equal(TRAVEL_ZONES[1].estimateLineText, 'Extended Area Flat Travel Fee: +$20');
  assert.deepEqual(ZONE_2_CITIES, [
    'West Valley City',
    'Taylorsville',
    'Murray',
    'Millcreek',
    'Cottonwood Heights',
    'Holladay',
    'Salt Lake City',
    'Saratoga Springs',
    'Eagle Mountain',
    'Highland',
    'Alpine',
    'American Fork',
  ]);

  assert.equal(TRAVEL_ZONES[2].id, 'zone-3');
  assert.equal(TRAVEL_ZONES[2].flatFee, null);
  assert.equal(TRAVEL_ZONES[2].isCustomQuote, true);
  assert.equal(
    TRAVEL_ZONES[2].estimateLineText,
    'Out-of-Area Travel: Custom Flat Quote (Sent for your approval before locking slot)'
  );
  assert.deepEqual(ZONE_3_EXAMPLE_CITIES, [
    'Park City',
    'Tooele',
    'Pleasant Grove',
    'Orem',
    'Provo',
    'Ogden',
  ]);
});

test('roundToCents rounds monetary values to nearest cent and clamps negatives to 0', () => {
  assert.equal(roundToCents(20.004), 20);
  assert.equal(roundToCents(20.006), 20.01);
  assert.equal(roundToCents(-5), 0);
});

test('all Zone 1 cities resolve to $0 Included and exact estimate line text', () => {
  for (const city of ZONE_1_CITIES) {
    const match = matchTravelZone({ city });
    assert.ok(match, `Expected ${city} to match`);
    assert.equal(match.zoneId, 'zone-1', `Expected ${city} to be Zone 1`);

    const breakdown = calculateZoneTravelFee({
      zoneId: match.zoneId,
      matchedCity: match.matchedCity,
    });
    assert.equal(breakdown.calculatedTravelFee, 0);
    assert.equal(breakdown.finalTravelFee, 0);
    assert.equal(breakdown.isCustomQuote, false);
    assert.equal(breakdown.isOutsideStandardRadius, false);

    const display = getInitialEstimateTravelDisplay(match);
    assert.equal(display.tier, 'zone-1');
    assert.equal(display.travelFee, 0);
    assert.equal(display.lineItemText, 'Mobile Travel: Included ($0)');
    assert.equal(display.amountText, '$0.00');
  }
});

test('all Zone 2 cities resolve to +$20 flat fee and exact estimate line text', () => {
  for (const city of ZONE_2_CITIES) {
    const match = matchTravelZone({ city });
    assert.ok(match, `Expected ${city} to match`);
    assert.equal(match.zoneId, 'zone-2', `Expected ${city} to be Zone 2`);

    const breakdown = calculateZoneTravelFee({
      zoneId: match.zoneId,
      matchedCity: match.matchedCity,
    });
    assert.equal(breakdown.calculatedTravelFee, 20);
    assert.equal(breakdown.finalTravelFee, 20);
    assert.equal(breakdown.isCustomQuote, false);
    assert.equal(breakdown.isOutsideStandardRadius, false);

    const display = getInitialEstimateTravelDisplay(match);
    assert.equal(display.tier, 'zone-2');
    assert.equal(display.travelFee, 20);
    assert.equal(display.lineItemText, 'Extended Area Flat Travel Fee: +$20');
    assert.equal(display.amountText, '+$20.00');
  }
});

test('Zone 3 cities, unlisted cities, and Other selector resolve to Custom Flat Quote', () => {
  for (const city of [...ZONE_3_EXAMPLE_CITIES, 'Bountiful', 'Logan', 'Heber City']) {
    const match = matchTravelZone({ city });
    assert.ok(match, `Expected ${city} to match Zone 3`);
    assert.equal(match.zoneId, 'zone-3', `Expected ${city} to be Zone 3`);

    const breakdown = calculateZoneTravelFee({
      zoneId: match.zoneId,
      matchedCity: match.matchedCity,
    });
    assert.equal(breakdown.calculatedTravelFee, 0);
    assert.equal(breakdown.finalTravelFee, 0);
    assert.equal(breakdown.isCustomQuote, true);
    assert.equal(breakdown.isOutsideStandardRadius, true);

    const display = getInitialEstimateTravelDisplay(match);
    assert.equal(display.tier, 'zone-3');
    assert.equal(display.isCustomQuote, true);
    assert.equal(
      display.lineItemText,
      'Out-of-Area Travel: Custom Flat Quote (Sent for your approval before locking slot)'
    );
  }

  const otherMatch = matchTravelZone({ selectedZoneOption: OTHER_ZONE_3_OPTION });
  assert.equal(otherMatch?.zoneId, 'zone-3');
});

test('owner flat travel fee override and Waive Travel Fee toggle work cleanly', () => {
  const customZone3 = calculateZoneTravelFee({
    zoneId: 'zone-3',
    matchedCity: 'Park City',
    manualFinalFee: 35,
  });
  assert.equal(customZone3.finalTravelFee, 35);
  assert.equal(customZone3.isCustomQuote, false);
  assert.equal(customZone3.travelFeeWaived, false);

  const overriddenZone2 = calculateZoneTravelFee({
    zoneId: 'zone-2',
    matchedCity: 'Salt Lake City',
    manualFinalFee: 15,
  });
  assert.equal(overriddenZone2.calculatedTravelFee, 20);
  assert.equal(overriddenZone2.finalTravelFee, 15);

  const waived = calculateZoneTravelFee({
    zoneId: 'zone-2',
    matchedCity: 'Salt Lake City',
    waived: true,
    manualFinalFee: 20,
  });
  assert.equal(waived.finalTravelFee, 0);
  assert.equal(waived.travelFeeWaived, true);
  assert.equal(waived.isCustomQuote, false);
});

test('formatCustomerTravelLine and getTravelInvoiceRowParts emit exact flat-zone copy', () => {
  assert.equal(
    formatCustomerTravelLine({ finalTravelFee: 0, travelFeeWaived: true, zoneId: 'zone-2' }),
    'Mobile Travel Fee: $0.00 (Waived)'
  );
  assert.equal(
    formatCustomerTravelLine({ finalTravelFee: 0, travelFeeWaived: false, zoneId: 'zone-1' }),
    'Mobile Travel: Included ($0)'
  );
  assert.equal(
    formatCustomerTravelLine({ finalTravelFee: 20, travelFeeWaived: false, zoneId: 'zone-2' }),
    'Extended Area Flat Travel Fee: +$20'
  );
  assert.equal(
    formatCustomerTravelLine({
      finalTravelFee: 0,
      travelFeeWaived: false,
      zoneId: 'zone-3',
      isCustomQuote: true,
    }),
    'Out-of-Area Travel: Custom Flat Quote (Sent for your approval before locking slot)'
  );
  assert.equal(
    formatCustomerTravelLine({
      finalTravelFee: 35,
      travelFeeWaived: false,
      zoneId: 'zone-3',
      isCustomQuote: false,
    }),
    'Out-of-Area Flat Travel Fee: $35.00'
  );

  const z2Row = getTravelInvoiceRowParts({ finalTravelFee: 20, zoneId: 'zone-2' });
  assert.equal(z2Row.label, 'Extended Area Flat Travel Fee');
  assert.equal(z2Row.amount, 20);
});

test('resolveAppointmentTravelFields infers zone from address and honors stored flat fees', () => {
  const z1 = resolveAppointmentTravelFields({
    address: '13400 S 5600 W, Herriman, UT 84096',
  });
  assert.equal(z1.zoneId, 'zone-1');
  assert.equal(z1.finalTravelFee, 0);

  const z2 = resolveAppointmentTravelFields({
    address: '200 S Main St, Salt Lake City, UT 84101',
  });
  assert.equal(z2.zoneId, 'zone-2');
  assert.equal(z2.finalTravelFee, 20);

  const z3Pending = resolveAppointmentTravelFields({
    address: '100 Main St, Park City, UT 84060',
    status: 'Estimate Requested',
    partsQuote: null,
    totalQuote: null,
    finalTravelFee: 0,
  });
  assert.equal(z3Pending.zoneId, 'zone-3');
  assert.equal(z3Pending.isCustomQuote, true);

  const z3Quoted = resolveAppointmentTravelFields({
    address: '100 Main St, Park City, UT 84060',
    status: 'Quoted',
    finalTravelFee: 40,
  });
  assert.equal(z3Quoted.zoneId, 'zone-3');
  assert.equal(z3Quoted.isCustomQuote, false);
  assert.equal(z3Quoted.finalTravelFee, 40);
});
