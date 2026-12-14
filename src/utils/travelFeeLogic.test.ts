import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calculateTravelFeeBreakdown,
  estimateRoadMilesFromStraightLine,
  formatCustomerTravelLine,
  FREE_TRAVEL_RADIUS_MILES,
  getInitialEstimateTravelDisplay,
  MAX_STANDARD_RADIUS_MILES,
  resolveAppointmentTravelFields,
  ROAD_DISTANCE_MULTIPLIER,
  roundToCents,
  roundToOneDecimal,
  TRAVEL_RATE_PER_MILE,
} from './travelFeeLogic';

test('travel fee constants match specification exactly', () => {
  assert.equal(FREE_TRAVEL_RADIUS_MILES, 5.0);
  assert.equal(TRAVEL_RATE_PER_MILE, 3.0);
  assert.equal(MAX_STANDARD_RADIUS_MILES, 20.0);
  assert.equal(ROAD_DISTANCE_MULTIPLIER, 1.25);
});

test('rounding helpers round distances to 0.1 mi and fees to nearest cent', () => {
  assert.equal(roundToOneDecimal(8.54), 8.5);
  assert.equal(roundToOneDecimal(8.56), 8.6);
  assert.equal(roundToCents(10.504), 10.5);
  assert.equal(roundToCents(10.506), 10.51);
  assert.equal(estimateRoadMilesFromStraightLine(4.0), 5.0);
  assert.equal(estimateRoadMilesFromStraightLine(6.8), 8.5);
});

test('within 5.0-mile free local zone charges $0.00 with zero billable miles', () => {
  for (const dist of [0, 1.8, 4.9, 5.0]) {
    const res = calculateTravelFeeBreakdown(dist);
    assert.equal(res.distanceMiles, dist);
    assert.equal(res.freeRadiusMiles, 5.0);
    assert.equal(res.travelRatePerMile, 3.0);
    assert.equal(res.billableTravelMiles, 0);
    assert.equal(res.calculatedTravelFee, 0);
    assert.equal(res.finalTravelFee, 0);
    assert.equal(res.travelFeeWaived, false);
    assert.equal(res.isOutsideStandardRadius, false);

    const display = getInitialEstimateTravelDisplay(dist);
    assert.equal(display.tier, 'local');
    assert.equal(display.amountText, '$0.00');
    assert.equal(display.badgeText, 'Included — Within 5-Mile Local Zone');
  }
});

test('5.1 to 20.0 driving miles charges $3.00 per billable mile past 5.0 miles', () => {
  const edge = calculateTravelFeeBreakdown(5.1);
  assert.equal(edge.billableTravelMiles, 0.1);
  assert.equal(edge.calculatedTravelFee, 0.3);
  assert.equal(edge.finalTravelFee, 0.3);
  assert.equal(edge.isOutsideStandardRadius, false);

  const mid = calculateTravelFeeBreakdown(8.5);
  assert.equal(mid.billableTravelMiles, 3.5);
  assert.equal(mid.calculatedTravelFee, 10.5);
  assert.equal(mid.finalTravelFee, 10.5);
  assert.equal(mid.isOutsideStandardRadius, false);

  const midDisplay = getInitialEstimateTravelDisplay(8.5);
  assert.equal(midDisplay.tier, 'extended');
  assert.equal(midDisplay.amountText, '$10.50');
  assert.equal(midDisplay.subtext, '3.5 mi past 5-mile free local zone @ $3.00/mi');

  const maxStd = calculateTravelFeeBreakdown(20.0);
  assert.equal(maxStd.billableTravelMiles, 15.0);
  assert.equal(maxStd.calculatedTravelFee, 45.0);
  assert.equal(maxStd.isOutsideStandardRadius, false);
});

test('over 20.0 driving miles calculates extended travel fee and flags isOutsideStandardRadius = true', () => {
  const outside = calculateTravelFeeBreakdown(20.1);
  assert.equal(outside.billableTravelMiles, 15.1);
  assert.equal(outside.calculatedTravelFee, 45.3);
  assert.equal(outside.finalTravelFee, 45.3);
  assert.equal(outside.isOutsideStandardRadius, true);

  const farDisplay = getInitialEstimateTravelDisplay(32.0);
  assert.equal(farDisplay.tier, 'outside-standard');
  assert.equal(farDisplay.amountText, '$81.00');
  assert.equal(farDisplay.subtext, '27.0 mi past 5-mile free local zone @ $3.00/mi');
  assert.equal(
    farDisplay.outsideNotice,
    "Outside our standard 20-mile driving distance — submit your request and we'll confirm extended availability with your final quote."
  );
});

test('owner manual override and Waive Travel Fee toggle behave accurately', () => {
  const overridden = calculateTravelFeeBreakdown(11.5, { manualFinalFee: 15.0 });
  assert.equal(overridden.billableTravelMiles, 6.5);
  assert.equal(overridden.calculatedTravelFee, 19.5);
  assert.equal(overridden.finalTravelFee, 15.0);
  assert.equal(overridden.travelFeeWaived, false);

  const waived = calculateTravelFeeBreakdown(11.5, { waived: true, manualFinalFee: 15.0 });
  assert.equal(waived.calculatedTravelFee, 19.5);
  assert.equal(waived.finalTravelFee, 0);
  assert.equal(waived.travelFeeWaived, true);
});

test('formatCustomerTravelLine produces exact required phrasing for all 3 quote states', () => {
  assert.equal(
    formatCustomerTravelLine({ finalTravelFee: 0, travelFeeWaived: true, billableTravelMiles: 6.5 }),
    'Mobile Travel Fee: $0.00 (Waived)'
  );
  assert.equal(
    formatCustomerTravelLine({ finalTravelFee: 0, travelFeeWaived: false, billableTravelMiles: 0 }),
    'Mobile Dispatch & Travel: $0.00 (Included — 5-Mile Local Zone)'
  );
  assert.equal(
    formatCustomerTravelLine({
      finalTravelFee: 10.5,
      travelFeeWaived: false,
      billableTravelMiles: 3.5,
    }),
    'Extended Mobile Travel: $10.50 (3.5 mi beyond 5-mi free zone @ $3.00/mi)'
  );
});

test('resolveAppointmentTravelFields handles legacy appointments gracefully', () => {
  const legacy = resolveAppointmentTravelFields({ distanceFromBaseMiles: 9.0 });
  assert.equal(legacy.distanceMiles, 9.0);
  assert.equal(legacy.billableTravelMiles, 4.0);
  assert.equal(legacy.calculatedTravelFee, 12.0);
  assert.equal(legacy.finalTravelFee, 12.0);
  assert.equal(legacy.travelFeeWaived, false);
  assert.equal(legacy.isOutsideStandardRadius, false);

  const unknown = resolveAppointmentTravelFields({ distanceFromBaseMiles: null });
  assert.equal(unknown.distanceMiles, null);
  assert.equal(unknown.calculatedTravelFee, 0);
  assert.equal(unknown.finalTravelFee, 0);
});
