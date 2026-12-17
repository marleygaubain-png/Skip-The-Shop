import type { Appointment } from '../types/booking';
import {
  getTravelZoneById,
  matchTravelZone,
  type TravelZoneId,
  type TravelZoneMatch,
} from '../config/siteConfig';

export const INITIAL_ESTIMATE_TRANSPARENCY_NOTE =
  'Zone 1 Core Valley mobile travel is included ($0), Zone 2 Extended Valley is a flat +$20 fee, and Zone 3 Out-of-Area locations receive a custom flat quote for your one-click approval before your appointment is locked in.';

export interface TravelFeeBreakdown {
  zoneId: TravelZoneId | null;
  zoneName: string;
  matchedCity: string;
  calculatedTravelFee: number;
  finalTravelFee: number;
  travelFeeWaived: boolean;
  isCustomQuote: boolean;
  /** Kept for Firestore schema compatibility — true for Zone 3 Out-of-Area dispatch. */
  isOutsideStandardRadius: boolean;
}

export interface InitialEstimateTravelDisplay {
  tier: 'unknown' | 'zone-1' | 'zone-2' | 'zone-3';
  zoneId: TravelZoneId | null;
  zoneName: string;
  matchedCity: string;
  travelFee: number;
  isCustomQuote: boolean;
  /** Exact flat zone travel line item text shown on the booking estimate. */
  lineItemText: string;
  amountText: string;
  badgeText?: string;
  subtext?: string;
  outsideNotice?: string;
}

export function roundToCents(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.round(value * 100) / 100;
}

export function calculateZoneTravelFee(params: {
  zoneId?: TravelZoneId | null;
  matchedCity?: string;
  waived?: boolean;
  manualFinalFee?: number | null;
}): TravelFeeBreakdown {
  const zone = getTravelZoneById(params.zoneId);
  const zoneId = zone ? zone.id : null;
  const zoneName = zone ? zone.name : 'Service Zone Pending';
  const matchedCity = String(params.matchedCity || '').trim();

  const calculatedTravelFee =
    zone && typeof zone.flatFee === 'number' ? roundToCents(zone.flatFee) : 0;

  const travelFeeWaived = Boolean(params.waived);
  const hasManualFee =
    !travelFeeWaived &&
    typeof params.manualFinalFee === 'number' &&
    Number.isFinite(params.manualFinalFee) &&
    params.manualFinalFee >= 0;

  let finalTravelFee: number;
  if (travelFeeWaived) {
    finalTravelFee = 0;
  } else if (hasManualFee) {
    finalTravelFee = Math.min(2000, roundToCents(params.manualFinalFee as number));
  } else {
    finalTravelFee = calculatedTravelFee;
  }

  const isZone3 = zoneId === 'zone-3';
  const isCustomQuote = isZone3 && !travelFeeWaived && !hasManualFee;

  return {
    zoneId,
    zoneName,
    matchedCity,
    calculatedTravelFee,
    finalTravelFee,
    travelFeeWaived,
    isCustomQuote,
    isOutsideStandardRadius: isZone3,
  };
}

export function getInitialEstimateTravelDisplay(
  input: TravelZoneMatch | TravelZoneId | null | undefined
): InitialEstimateTravelDisplay {
  if (!input) {
    return {
      tier: 'unknown',
      zoneId: null,
      zoneName: 'Service Zone Pending',
      matchedCity: '',
      travelFee: 0,
      isCustomQuote: false,
      lineItemText: 'Select your city or enter your ZIP to see flat mobile travel pricing',
      amountText: 'TBD',
      subtext: 'Zone 1 Core Valley ($0 included) · Zone 2 Extended Valley (+$20 flat) · Zone 3 Custom Flat Quote',
    };
  }

  const zoneId = typeof input === 'string' ? input : input.zoneId;
  const matchedCity = typeof input === 'string' ? '' : input.matchedCity;
  const zone = getTravelZoneById(zoneId);

  if (!zone) {
    return getInitialEstimateTravelDisplay(null);
  }

  if (zone.id === 'zone-1') {
    return {
      tier: 'zone-1',
      zoneId: 'zone-1',
      zoneName: zone.name,
      matchedCity,
      travelFee: 0,
      isCustomQuote: false,
      lineItemText: zone.estimateLineText,
      amountText: '$0.00',
      badgeText: 'Included ($0)',
      subtext: matchedCity ? `${matchedCity} — ${zone.name}` : zone.name,
    };
  }

  if (zone.id === 'zone-2') {
    const flatFee = zone.flatFee ?? 20;
    return {
      tier: 'zone-2',
      zoneId: 'zone-2',
      zoneName: zone.name,
      matchedCity,
      travelFee: flatFee,
      isCustomQuote: false,
      lineItemText: zone.estimateLineText,
      amountText: `+$${flatFee.toFixed(2)}`,
      badgeText: `+$${flatFee} Flat`,
      subtext: matchedCity ? `${matchedCity} — ${zone.name}` : zone.name,
    };
  }

  return {
    tier: 'zone-3',
    zoneId: 'zone-3',
    zoneName: zone.name,
    matchedCity,
    travelFee: 0,
    isCustomQuote: true,
    lineItemText: zone.estimateLineText,
    amountText: 'Custom Flat Quote',
    badgeText: 'Custom Flat Quote',
    subtext: matchedCity ? `${matchedCity} — ${zone.name}` : zone.name,
    outsideNotice: zone.estimateLineText,
  };
}

export function formatCustomerTravelLine(params: {
  finalTravelFee: number;
  travelFeeWaived?: boolean;
  zoneId?: TravelZoneId | null;
  isCustomQuote?: boolean;
}): string {
  const fee = roundToCents(params.finalTravelFee);

  if (fee === 0 && params.travelFeeWaived) {
    return 'Mobile Travel Fee: $0.00 (Waived)';
  }
  if (params.zoneId === 'zone-3' && params.isCustomQuote && fee === 0) {
    return 'Out-of-Area Travel: Custom Flat Quote (Sent for your approval before locking slot)';
  }
  if (fee === 0) {
    return 'Mobile Travel: Included ($0)';
  }
  if (params.zoneId === 'zone-2' && fee === 20) {
    return 'Extended Area Flat Travel Fee: +$20';
  }
  if (params.zoneId === 'zone-3') {
    return `Out-of-Area Flat Travel Fee: $${fee.toFixed(2)}`;
  }
  return `Extended Area Flat Travel Fee: $${fee.toFixed(2)}`;
}

export function getTravelInvoiceRowParts(params: {
  finalTravelFee: number;
  travelFeeWaived?: boolean;
  zoneId?: TravelZoneId | null;
  isCustomQuote?: boolean;
}): { label: string; detail: string; amount: number; badge?: string } {
  const fee = roundToCents(params.finalTravelFee);

  if (fee === 0 && params.travelFeeWaived) {
    return {
      label: 'Mobile Travel Fee',
      detail: 'Waived',
      amount: 0,
      badge: 'Waived',
    };
  }
  if (params.zoneId === 'zone-3' && params.isCustomQuote && fee === 0) {
    return {
      label: 'Out-of-Area Travel',
      detail: 'Custom Flat Quote (Sent for your approval before locking slot)',
      amount: 0,
      badge: 'Custom Flat Quote',
    };
  }
  if (fee === 0) {
    return {
      label: 'Mobile Travel',
      detail: 'Zone 1 — Core Valley Service Area',
      amount: 0,
      badge: 'Included ($0)',
    };
  }
  if (params.zoneId === 'zone-2' && fee === 20) {
    return {
      label: 'Extended Area Flat Travel Fee',
      detail: 'Zone 2 — Extended Valley Area',
      amount: fee,
    };
  }
  if (params.zoneId === 'zone-3') {
    return {
      label: 'Out-of-Area Flat Travel Fee',
      detail: 'Zone 3 — Custom Flat Dispatch Fee',
      amount: fee,
    };
  }
  return {
    label: 'Extended Area Flat Travel Fee',
    detail: 'Flat mobile travel fee',
    amount: fee,
  };
}

export function resolveAppointmentTravelFields(
  appt: Partial<Appointment>
): TravelFeeBreakdown {
  const inferredMatch = matchTravelZone({
    address: appt.address,
  });

  const zoneId: TravelZoneId | null =
    appt.travelZoneId ||
    inferredMatch?.zoneId ||
    (appt.isOutsideStandardRadius ? 'zone-3' : null);

  const matchedCity = inferredMatch?.matchedCity || '';
  const waived = Boolean(appt.travelFeeWaived);

  // If the owner or booking explicitly stored a flat finalTravelFee, honor it.
  // For Zone 3 requests that have not been quoted yet (partsQuote === null && totalQuote === null && finalTravelFee === 0),
  // keep isCustomQuote=true so the owner sees it needs a custom flat fee before confirming.
  const hasExplicitFinalFee =
    !waived &&
    typeof appt.finalTravelFee === 'number' &&
    Number.isFinite(appt.finalTravelFee) &&
    appt.finalTravelFee >= 0;

  const isUnquotedZone3 =
    zoneId === 'zone-3' &&
    !waived &&
    (appt.finalTravelFee === undefined ||
      appt.finalTravelFee === null ||
      (appt.finalTravelFee === 0 &&
        appt.partsQuote === null &&
        appt.totalQuote === null &&
        appt.status === 'Estimate Requested'));

  return calculateZoneTravelFee({
    zoneId,
    matchedCity,
    waived,
    manualFinalFee: hasExplicitFinalFee && !isUnquotedZone3 ? appt.finalTravelFee : null,
  });
}
