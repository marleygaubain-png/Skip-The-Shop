import type { ServiceRadiusResult } from '../types/booking';
import {
  matchTravelZone,
  UTAH_ZIP_TO_CITY,
} from '../config/siteConfig';

export interface SplitServiceAddress {
  streetAddress: string;
  zipCode: string;
  city: string;
  state: string;
}

/**
 * Splits a combined address string into separate streetAddress + 5-digit zipCode
 * (and optional city/state), taking care NEVER to mistake 5-digit Utah street numbers
 * like "13400 S 5600 W" for a ZIP code.
 */
export function splitServiceAddress(rawAddress: string): SplitServiceAddress {
  const cleaned = String(rawAddress || '').trim();
  if (!cleaned) {
    return { streetAddress: '', zipCode: '', city: '', state: '' };
  }

  // Standalone 5-digit ZIP (or ZIP+4)
  const standaloneZip = cleaned.match(/^(\d{5})(?:-\d{4})?$/);
  if (standaloneZip) {
    const zip = standaloneZip[1];
    const info = UTAH_ZIP_TO_CITY[zip];
    return {
      streetAddress: '',
      zipCode: zip,
      city: info ? info.city : '',
      state: info ? 'UT' : '',
    };
  }

  let working = cleaned;
  let zipCode = '';

  // Trailing ZIP code at end of string (after space, comma, or state)
  const trailingZip = working.match(/(?:^|[,\s]+)(\d{5})(?:-\d{4})?\s*$/);
  if (trailingZip && trailingZip.index !== undefined) {
    const beforeZip = working.slice(0, trailingZip.index).trim().replace(/,\s*$/, '').trim();
    if (beforeZip.length > 0) {
      zipCode = trailingZip[1];
      working = beforeZip;
    }
  }

  let city = '';
  let state = '';

  const parts = working
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);

  if (parts.length >= 3) {
    const streetAddress = parts.slice(0, -2).join(', ');
    city = parts[parts.length - 2];
    const rawState = parts[parts.length - 1];
    state = /^(ut|utah|[a-z]{2})$/i.test(rawState)
      ? rawState.toUpperCase() === 'UTAH'
        ? 'UT'
        : rawState.toUpperCase()
      : rawState;
    return { streetAddress, zipCode, city, state };
  }

  if (parts.length === 2) {
    const [first, second] = parts;
    const stateMatch = second.match(/^(.+?)\s+(UT|Utah|[A-Z]{2})$/i);
    if (stateMatch) {
      city = stateMatch[1].trim();
      const rawSt = stateMatch[2].trim();
      state = rawSt.toUpperCase() === 'UTAH' ? 'UT' : rawSt.toUpperCase();
      return { streetAddress: first, zipCode, city, state };
    }
    if (/^(ut|utah|[a-z]{2})$/i.test(second)) {
      const looksLikeStreet = /^\d+\s+/.test(first);
      state = second.toUpperCase() === 'UTAH' ? 'UT' : second.toUpperCase();
      if (!looksLikeStreet) {
        return { streetAddress: '', zipCode, city: first, state };
      }
      return { streetAddress: first, zipCode, city: '', state };
    }
    return { streetAddress: first, zipCode, city: second, state: '' };
  }

  return { streetAddress: working, zipCode, city, state };
}

/**
 * Composes a clean service address string from separate streetAddress + city + zipCode.
 */
export function composeServiceAddress(params: {
  streetAddress: string;
  zipCode: string;
  city?: string;
  state?: string;
}): string {
  const street = String(params.streetAddress || '').trim();
  const zip = String(params.zipCode || '')
    .replace(/\D/g, '')
    .slice(0, 5);

  const zipEntry = zip.length === 5 ? UTAH_ZIP_TO_CITY[zip] : undefined;
  const city = String(params.city || '').trim() || (zipEntry ? zipEntry.city : '');
  const state = String(params.state || '').trim() || (zipEntry || city ? 'UT' : '');

  const tailParts: string[] = [];
  const cityState = [city, state].filter(Boolean).join(', ');
  if (cityState) tailParts.push(cityState);
  if (zip) tailParts.push(zip);
  const tail = tailParts.join(' ').trim();

  if (street && tail) return `${street}, ${tail}`;
  if (street) return street;
  return tail;
}

/**
 * Evaluates a free-text city, ZIP code, or address string strictly against
 * the Flat Service Zones defined in `src/config/siteConfig.ts`.
 */
export function evaluateServiceZone(rawInput: string): ServiceRadiusResult {
  const cleaned = String(rawInput || '').trim();
  if (!cleaned) {
    return {
      resolved: false,
      error: 'Please enter a city, street address, or 5-digit ZIP code.',
    };
  }

  const matched = matchTravelZone({ address: cleaned });
  if (!matched) {
    return {
      resolved: false,
      error: 'Enter your city name or 5-digit ZIP code to see your flat travel zone.',
    };
  }

  const isZone3 = matched.zoneId === 'zone-3';
  return {
    resolved: true,
    withinRadius: !isZone3,
    isOutsideStandardRadius: isZone3,
    zoneId: matched.zoneId,
    zoneName: matched.zone.name,
    matchedCity: matched.matchedCity,
    flatFee: matched.zone.flatFee,
    isCustomQuote: matched.zone.isCustomQuote,
    estimateLineText: matched.zone.estimateLineText,
    matchedLabel: matched.matchedLabel,
  };
}

/**
 * Async wrapper for checking a city, ZIP, or address string against Flat Service Zones.
 */
export async function verifyServiceRadius(rawAddress: string): Promise<ServiceRadiusResult> {
  return evaluateServiceZone(rawAddress);
}

/**
 * Matches separate streetAddress + city/zone selector + zipCode strictly to one of the
 * three Flat Service Zones in `src/config/siteConfig.ts` (zero mileage or radius math).
 */
export async function verifyServiceAddress(params: {
  streetAddress: string;
  zipCode: string;
  city?: string;
  state?: string;
  selectedZoneOption?: string;
}): Promise<ServiceRadiusResult> {
  const street = String(params.streetAddress || '').trim();
  const zip = String(params.zipCode || '')
    .replace(/\D/g, '')
    .slice(0, 5);
  const city = String(params.city || '').trim();
  const selectedZoneOption = String(params.selectedZoneOption || '').trim();

  const matched = matchTravelZone({
    address: street,
    city,
    zipCode: zip,
    selectedZoneOption,
  });

  if (!matched) {
    return {
      resolved: false,
      error: 'Enter your city/ZIP or pick your city below to see your flat mobile travel zone.',
    };
  }

  const isZone3 = matched.zoneId === 'zone-3';
  return {
    resolved: true,
    withinRadius: !isZone3,
    isOutsideStandardRadius: isZone3,
    zoneId: matched.zoneId,
    zoneName: matched.zone.name,
    matchedCity: matched.matchedCity,
    flatFee: matched.zone.flatFee,
    isCustomQuote: matched.zone.isCustomQuote,
    estimateLineText: matched.zone.estimateLineText,
    matchedLabel: matched.matchedLabel,
  };
}
