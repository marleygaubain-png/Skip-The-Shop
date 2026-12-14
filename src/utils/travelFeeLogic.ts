import type { Appointment } from '../types/booking';

export const FREE_TRAVEL_RADIUS_MILES = 5.0;
export const TRAVEL_RATE_PER_MILE = 3.0;
export const MAX_STANDARD_RADIUS_MILES = 20.0;
export const MAX_STANDARD_DRIVE_MILES = MAX_STANDARD_RADIUS_MILES;
export const ROAD_DISTANCE_MULTIPLIER = 1.25;

export const INITIAL_ESTIMATE_TRANSPARENCY_NOTE =
  'Mobile dispatch is free within 5 miles of our local hub ($3.00/mi beyond 5 miles). This is your initial estimate—your final itemized quote (including any vehicle-specific oil/filter or part specs) will be sent for your one-click confirmation before your appointment is locked in.';

export interface TravelFeeBreakdown {
  distanceMiles: number | null;
  freeRadiusMiles: number;
  travelRatePerMile: number;
  billableTravelMiles: number;
  calculatedTravelFee: number;
  finalTravelFee: number;
  travelFeeWaived: boolean;
  isOutsideStandardRadius: boolean;
}

export interface InitialEstimateTravelDisplay {
  tier: 'unknown' | 'local' | 'extended' | 'outside-standard';
  distanceMiles: number | null;
  billableTravelMiles: number;
  travelFee: number;
  amountText: string;
  badgeText?: string;
  subtext?: string;
  outsideNotice?: string;
}

export function roundToOneDecimal(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.round(value * 10) / 10;
}

export function roundToCents(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.round(value * 100) / 100;
}

export function estimateRoadMilesFromStraightLine(straightLineMiles: number): number {
  if (!Number.isFinite(straightLineMiles) || straightLineMiles <= 0) return 0;
  return roundToOneDecimal(straightLineMiles * ROAD_DISTANCE_MULTIPLIER);
}

export function calculateTravelFeeBreakdown(
  rawDistanceMiles: number | null | undefined,
  options?: {
    waived?: boolean;
    manualFinalFee?: number | null;
    freeRadiusMiles?: number;
    travelRatePerMile?: number;
  }
): TravelFeeBreakdown {
  const freeRadiusMiles =
    typeof options?.freeRadiusMiles === 'number' && Number.isFinite(options.freeRadiusMiles)
      ? Math.max(0, roundToOneDecimal(options.freeRadiusMiles))
      : FREE_TRAVEL_RADIUS_MILES;
  const travelRatePerMile =
    typeof options?.travelRatePerMile === 'number' && Number.isFinite(options.travelRatePerMile)
      ? Math.max(0, roundToCents(options.travelRatePerMile))
      : TRAVEL_RATE_PER_MILE;

  const hasDistance =
    typeof rawDistanceMiles === 'number' && Number.isFinite(rawDistanceMiles) && rawDistanceMiles >= 0;
  const distanceMiles = hasDistance ? Math.min(500, roundToOneDecimal(rawDistanceMiles)) : null;

  const billableTravelMiles =
    distanceMiles !== null && distanceMiles > freeRadiusMiles
      ? roundToOneDecimal(distanceMiles - freeRadiusMiles)
      : 0;

  const calculatedTravelFee =
    billableTravelMiles > 0 ? roundToCents(billableTravelMiles * travelRatePerMile) : 0;

  const travelFeeWaived = Boolean(options?.waived);
  const isOutsideStandardRadius =
    distanceMiles !== null && distanceMiles > MAX_STANDARD_RADIUS_MILES;

  let finalTravelFee: number;
  if (travelFeeWaived) {
    finalTravelFee = 0;
  } else if (
    typeof options?.manualFinalFee === 'number' &&
    Number.isFinite(options.manualFinalFee) &&
    options.manualFinalFee >= 0
  ) {
    finalTravelFee = Math.min(2000, roundToCents(options.manualFinalFee));
  } else {
    finalTravelFee = calculatedTravelFee;
  }

  return {
    distanceMiles,
    freeRadiusMiles,
    travelRatePerMile,
    billableTravelMiles,
    calculatedTravelFee,
    finalTravelFee,
    travelFeeWaived,
    isOutsideStandardRadius,
  };
}

export function getInitialEstimateTravelDisplay(
  rawDistanceMiles: number | null | undefined
): InitialEstimateTravelDisplay {
  const breakdown = calculateTravelFeeBreakdown(rawDistanceMiles);

  if (breakdown.distanceMiles === null) {
    return {
      tier: 'unknown',
      distanceMiles: null,
      billableTravelMiles: 0,
      travelFee: 0,
      amountText: '$0.00',
      subtext: 'Enter your service address below to calculate distance & travel',
    };
  }

  if (breakdown.distanceMiles <= FREE_TRAVEL_RADIUS_MILES) {
    return {
      tier: 'local',
      distanceMiles: breakdown.distanceMiles,
      billableTravelMiles: 0,
      travelFee: 0,
      amountText: '$0.00',
      badgeText: 'Included — Within 5-Mile Local Zone',
    };
  }

  const amountText = `$${breakdown.calculatedTravelFee.toFixed(2)}`;
  const subtext = `${breakdown.billableTravelMiles.toFixed(1)} mi past 5-mile free local zone @ $${TRAVEL_RATE_PER_MILE.toFixed(2)}/mi`;

  if (breakdown.isOutsideStandardRadius) {
    return {
      tier: 'outside-standard',
      distanceMiles: breakdown.distanceMiles,
      billableTravelMiles: breakdown.billableTravelMiles,
      travelFee: breakdown.calculatedTravelFee,
      amountText,
      subtext,
      outsideNotice:
        "Outside our standard 20-mile driving distance — submit your request and we'll confirm extended availability with your final quote.",
    };
  }

  return {
    tier: 'extended',
    distanceMiles: breakdown.distanceMiles,
    billableTravelMiles: breakdown.billableTravelMiles,
    travelFee: breakdown.calculatedTravelFee,
    amountText,
    subtext,
  };
}

export function formatCustomerTravelLine(params: {
  finalTravelFee: number;
  travelFeeWaived?: boolean;
  billableTravelMiles?: number;
  travelRatePerMile?: number;
}): string {
  const fee = roundToCents(params.finalTravelFee);
  const rate =
    typeof params.travelRatePerMile === 'number' && Number.isFinite(params.travelRatePerMile)
      ? params.travelRatePerMile
      : TRAVEL_RATE_PER_MILE;
  const billable = roundToOneDecimal(params.billableTravelMiles ?? 0);

  if (fee === 0 && params.travelFeeWaived) {
    return 'Mobile Travel Fee: $0.00 (Waived)';
  }
  if (fee === 0) {
    return 'Mobile Dispatch & Travel: $0.00 (Included — 5-Mile Local Zone)';
  }
  if (billable > 0) {
    return `Extended Mobile Travel: $${fee.toFixed(2)} (${billable.toFixed(1)} mi beyond 5-mi free zone @ $${rate.toFixed(2)}/mi)`;
  }
  return `Extended Mobile Travel: $${fee.toFixed(2)} (Custom extended travel rate)`;
}

export function getTravelInvoiceRowParts(params: {
  finalTravelFee: number;
  travelFeeWaived?: boolean;
  billableTravelMiles?: number;
  travelRatePerMile?: number;
}): { label: string; detail: string; amount: number; badge?: string } {
  const fee = roundToCents(params.finalTravelFee);
  const rate =
    typeof params.travelRatePerMile === 'number' && Number.isFinite(params.travelRatePerMile)
      ? params.travelRatePerMile
      : TRAVEL_RATE_PER_MILE;
  const billable = roundToOneDecimal(params.billableTravelMiles ?? 0);

  if (fee === 0 && params.travelFeeWaived) {
    return {
      label: 'Mobile Travel Fee',
      detail: 'Waived',
      amount: 0,
      badge: 'Waived',
    };
  }
  if (fee === 0) {
    return {
      label: 'Mobile Dispatch & Travel',
      detail: 'Included — 5-Mile Local Zone',
      amount: 0,
      badge: 'Included — 5-Mile Local Zone',
    };
  }
  if (billable > 0) {
    return {
      label: 'Extended Mobile Travel',
      detail: `${billable.toFixed(1)} mi beyond 5-mi free zone @ $${rate.toFixed(2)}/mi`,
      amount: fee,
    };
  }
  return {
    label: 'Extended Mobile Travel',
    detail: 'Custom extended travel fee',
    amount: fee,
  };
}

export function resolveAppointmentTravelFields(
  appt: Partial<Appointment>
): TravelFeeBreakdown {
  const rawDistance =
    typeof appt.distanceMiles === 'number' && Number.isFinite(appt.distanceMiles)
      ? appt.distanceMiles
      : typeof appt.distanceFromBaseMiles === 'number' && Number.isFinite(appt.distanceFromBaseMiles)
        ? appt.distanceFromBaseMiles
        : null;

  const waived = Boolean(appt.travelFeeWaived);
  const manualFinalFee =
    !waived && typeof appt.finalTravelFee === 'number' && Number.isFinite(appt.finalTravelFee)
      ? appt.finalTravelFee
      : null;

  return calculateTravelFeeBreakdown(rawDistance, {
    waived,
    manualFinalFee,
    freeRadiusMiles:
      typeof appt.freeRadiusMiles === 'number' ? appt.freeRadiusMiles : FREE_TRAVEL_RADIUS_MILES,
    travelRatePerMile:
      typeof appt.travelRatePerMile === 'number' ? appt.travelRatePerMile : TRAVEL_RATE_PER_MILE,
  });
}
