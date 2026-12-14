import type { ServiceRadiusResult } from '../types/booking';
import {
  estimateRoadMilesFromStraightLine,
  MAX_STANDARD_RADIUS_MILES,
  roundToOneDecimal,
} from './travelFeeLogic';

// Internal dispatch base coordinates only — never display a street address publicly.
export const HOME_BASE_LOCATION = {
  lat: 40.5349,
  lon: -112.0294,
  maxMiles: MAX_STANDARD_RADIUS_MILES,
};

export interface UtahZipEntry {
  city: string;
  lat: number;
  lon: number;
  /** Verified one-way road driving miles from the local Herriman dispatch hub (not straight-line circle). */
  drivingMiles: number;
  /** True when multiple distinct towns share this ZIP code (so an explicit city name should take priority). */
  sharedZip?: boolean;
}

export interface UtahCityEntry {
  names: string[];
  label: string;
  lat: number;
  lon: number;
  /** Verified one-way road driving miles from the local Herriman dispatch hub (not straight-line circle). */
  drivingMiles: number;
}

export const UTAH_ZIP_COORDS: Record<string, UtahZipEntry> = {
  // South & Southwest Salt Lake Valley (<= 10 mi drive)
  '84096': { city: 'Herriman', lat: 40.5141, lon: -112.033, drivingMiles: 2.2 },
  '84009': { city: 'South Jordan / Daybreak', lat: 40.5565, lon: -112.0052, drivingMiles: 2.8 },
  '84006': { city: 'Copperton', lat: 40.564, lon: -112.1, drivingMiles: 4.5 },
  '84065': { city: 'Riverton', lat: 40.5219, lon: -111.9391, drivingMiles: 4.8, sharedZip: true },
  '84081': { city: 'West Jordan', lat: 40.598, lon: -112.011, drivingMiles: 6.0 },
  '84095': { city: 'South Jordan', lat: 40.5622, lon: -111.9297, drivingMiles: 7.5 },
  '84088': { city: 'West Jordan', lat: 40.612, lon: -111.964, drivingMiles: 8.5 },
  '84084': { city: 'West Jordan', lat: 40.625, lon: -111.9391, drivingMiles: 9.8 },

  // East, Central & West Salt Lake Valley (11–19 mi drive)
  '84020': { city: 'Draper', lat: 40.5247, lon: -111.8638, drivingMiles: 11.4 },
  '84118': { city: 'Kearns', lat: 40.6599, lon: -112.0072, drivingMiles: 12.0 },
  '84047': { city: 'Midvale', lat: 40.6111, lon: -111.8999, drivingMiles: 13.0 },
  '84070': { city: 'Sandy', lat: 40.579, lon: -111.888, drivingMiles: 13.5 },
  '84128': { city: 'West Valley City', lat: 40.696, lon: -112.06, drivingMiles: 14.2 },
  '84094': { city: 'Sandy', lat: 40.575, lon: -111.859, drivingMiles: 14.5, sharedZip: true },
  '84129': { city: 'Taylorsville', lat: 40.656, lon: -111.968, drivingMiles: 14.5 },
  '84120': { city: 'West Valley City', lat: 40.695, lon: -112.0011, drivingMiles: 15.0 },
  '84092': { city: 'Sandy', lat: 40.555, lon: -111.823, drivingMiles: 16.0 },
  '84044': { city: 'Magna', lat: 40.7061, lon: -112.0955, drivingMiles: 16.2 },
  '84093': { city: 'Sandy', lat: 40.593, lon: -111.834, drivingMiles: 16.5 },
  '84119': { city: 'West Valley City', lat: 40.697, lon: -111.946, drivingMiles: 16.5 },
  '84123': { city: 'Taylorsville', lat: 40.654, lon: -111.9388, drivingMiles: 17.1 },
  '84107': { city: 'Murray', lat: 40.6669, lon: -111.888, drivingMiles: 17.3 },
  '84121': { city: 'Cottonwood Heights', lat: 40.6197, lon: -111.8102, drivingMiles: 19.0 },

  // North Utah County within <= 20-mile drive
  '84043': { city: 'Lehi', lat: 40.3916, lon: -111.8508, drivingMiles: 15.4 },
  '84045': { city: 'Saratoga Springs', lat: 40.3491, lon: -111.9047, drivingMiles: 16.0 },
  '84003': {
    city: 'American Fork / Highland',
    lat: 40.392,
    lon: -111.7958,
    drivingMiles: 18.4,
    sharedZip: true,
  },
  '84005': { city: 'Eagle Mountain', lat: 40.3141, lon: -112.0069, drivingMiles: 19.5 },

  // Outside Standard 20-Mile Driving Distance (> 20.0 road miles)
  '84104': { city: 'Salt Lake City', lat: 40.742, lon: -111.936, drivingMiles: 21.2 },
  '84004': { city: 'Alpine', lat: 40.4533, lon: -111.778, drivingMiles: 21.4 },
  '84115': { city: 'South Salt Lake', lat: 40.715, lon: -111.888, drivingMiles: 21.8 },
  '84106': { city: 'Millcreek / Sugar House', lat: 40.707, lon: -111.86, drivingMiles: 22.4 },
  '84117': { city: 'Holladay', lat: 40.6688, lon: -111.8246, drivingMiles: 22.5 },
  '84062': {
    city: 'Pleasant Grove',
    lat: 40.3641,
    lon: -111.7385,
    drivingMiles: 23.0,
    sharedZip: true,
  },
  '84109': { city: 'Millcreek', lat: 40.703, lon: -111.805, drivingMiles: 23.6 },
  '84124': { city: 'Holladay / Millcreek', lat: 40.684, lon: -111.815, drivingMiles: 23.8 },
  '84059': { city: 'Vineyard', lat: 40.313, lon: -111.761, drivingMiles: 24.0 },
  '84101': { city: 'Salt Lake City', lat: 40.7608, lon: -111.899, drivingMiles: 24.2 },
  '84111': { city: 'Salt Lake City', lat: 40.759, lon: -111.886, drivingMiles: 24.4 },
  '84042': { city: 'Lindon', lat: 40.3433, lon: -111.7208, drivingMiles: 24.5 },
  '84105': { city: 'Salt Lake City', lat: 40.738, lon: -111.856, drivingMiles: 24.6 },
  '84102': { city: 'Salt Lake City', lat: 40.759, lon: -111.866, drivingMiles: 25.2 },
  '84116': { city: 'Salt Lake City', lat: 40.788, lon: -111.946, drivingMiles: 25.5 },
  '84103': { city: 'Salt Lake City', lat: 40.783, lon: -111.88, drivingMiles: 26.0 },
  '84112': { city: 'Salt Lake City', lat: 40.765, lon: -111.842, drivingMiles: 26.2 },
  '84113': { city: 'Salt Lake City', lat: 40.758, lon: -111.832, drivingMiles: 26.4 },
  '84108': { city: 'Salt Lake City', lat: 40.746, lon: -111.808, drivingMiles: 26.8 },
  '84057': { city: 'Orem', lat: 40.314, lon: -111.705, drivingMiles: 26.8 },
  '84058': { city: 'Orem / Vineyard', lat: 40.289, lon: -111.712, drivingMiles: 27.5 },
  '84054': { city: 'North Salt Lake', lat: 40.8486, lon: -111.9069, drivingMiles: 29.2 },
  '84087': { city: 'Woods Cross', lat: 40.8719, lon: -111.9069, drivingMiles: 31.0 },
  '84604': { city: 'Provo', lat: 40.258, lon: -111.652, drivingMiles: 31.5 },
  '84010': { city: 'Bountiful', lat: 40.8894, lon: -111.8808, drivingMiles: 32.5 },
  '84601': { city: 'Provo', lat: 40.2338, lon: -111.6585, drivingMiles: 33.2 },
  '84014': { city: 'Centerville', lat: 40.918, lon: -111.8722, drivingMiles: 35.0 },
  '84606': { city: 'Provo', lat: 40.218, lon: -111.632, drivingMiles: 35.0 },
  // Tooele Valley requires highway routing around the Oquirrh Mountains (SR-111/SR-201/I-80/SR-36)
  '84074': {
    city: 'Tooele / Stansbury Park',
    lat: 40.562,
    lon: -112.2983,
    drivingMiles: 38.5,
    sharedZip: true,
  },
  '84025': { city: 'Farmington', lat: 40.9805, lon: -111.8874, drivingMiles: 39.5 },
  '84663': { city: 'Springville', lat: 40.1652, lon: -111.6108, drivingMiles: 40.0 },
  '84098': { city: 'Park City', lat: 40.722, lon: -111.541, drivingMiles: 41.5 },
  '84037': { city: 'Kaysville', lat: 41.0352, lon: -111.9385, drivingMiles: 43.0 },
  '84029': { city: 'Grantsville', lat: 40.5999, lon: -112.4644, drivingMiles: 44.0 },
  '84660': { city: 'Spanish Fork', lat: 40.115, lon: -111.6549, drivingMiles: 44.5 },
  '84060': { city: 'Park City', lat: 40.6461, lon: -111.498, drivingMiles: 45.5 },
  '84041': { city: 'Layton', lat: 41.0602, lon: -111.9711, drivingMiles: 46.0 },
  '84032': { city: 'Heber City', lat: 40.507, lon: -111.4133, drivingMiles: 50.5 },
  '84651': { city: 'Payson', lat: 40.0444, lon: -111.7321, drivingMiles: 51.5 },
  '84401': { city: 'Ogden', lat: 41.223, lon: -111.9738, drivingMiles: 57.5 },
  '84770': { city: 'St. George', lat: 37.0965, lon: -113.5684, drivingMiles: 288.0 },
};

export const UTAH_CITY_COORDS: UtahCityEntry[] = [
  // Within <= 20-mile driving distance
  { names: ['herriman'], label: 'Herriman, UT', lat: 40.5141, lon: -112.033, drivingMiles: 2.2 },
  { names: ['daybreak'], label: 'South Jordan / Daybreak, UT', lat: 40.5565, lon: -112.0052, drivingMiles: 2.8 },
  { names: ['copperton', 'bingham canyon'], label: 'Copperton, UT', lat: 40.564, lon: -112.1, drivingMiles: 4.5 },
  { names: ['riverton'], label: 'Riverton, UT', lat: 40.5219, lon: -111.9391, drivingMiles: 4.8 },
  { names: ['bluffdale'], label: 'Bluffdale, UT', lat: 40.4847, lon: -111.9388, drivingMiles: 6.4 },
  { names: ['south jordan'], label: 'South Jordan, UT', lat: 40.5622, lon: -111.9297, drivingMiles: 7.5 },
  { names: ['west jordan'], label: 'West Jordan, UT', lat: 40.6097, lon: -111.9391, drivingMiles: 8.5 },
  { names: ['draper'], label: 'Draper, UT', lat: 40.5247, lon: -111.8638, drivingMiles: 11.4 },
  { names: ['kearns'], label: 'Kearns, UT', lat: 40.6599, lon: -112.0072, drivingMiles: 12.0 },
  { names: ['midvale'], label: 'Midvale, UT', lat: 40.6111, lon: -111.8999, drivingMiles: 13.0 },
  { names: ['sandy'], label: 'Sandy, UT', lat: 40.575, lon: -111.859, drivingMiles: 14.5 },
  { names: ['white city'], label: 'White City, UT', lat: 40.5656, lon: -111.8639, drivingMiles: 14.8 },
  {
    names: ['west valley city', 'west valley', 'wvc'],
    label: 'West Valley City, UT',
    lat: 40.6916,
    lon: -112.0011,
    drivingMiles: 15.2,
  },
  { names: ['lehi', 'silicon slopes'], label: 'Lehi, UT', lat: 40.3916, lon: -111.8508, drivingMiles: 15.4 },
  { names: ['saratoga springs'], label: 'Saratoga Springs, UT', lat: 40.3491, lon: -111.9047, drivingMiles: 16.0 },
  { names: ['highland'], label: 'Highland, UT', lat: 40.4283, lon: -111.7958, drivingMiles: 16.0 },
  { names: ['taylorsville'], label: 'Taylorsville, UT', lat: 40.6677, lon: -111.9388, drivingMiles: 16.0 },
  { names: ['magna'], label: 'Magna, UT', lat: 40.7061, lon: -112.0955, drivingMiles: 16.2 },
  { names: ['murray'], label: 'Murray, UT', lat: 40.6669, lon: -111.888, drivingMiles: 17.3 },
  { names: ['american fork'], label: 'American Fork, UT', lat: 40.3769, lon: -111.7958, drivingMiles: 18.4 },
  { names: ['cedar hills'], label: 'Cedar Hills, UT', lat: 40.4144, lon: -111.7585, drivingMiles: 18.8 },
  { names: ['cottonwood heights'], label: 'Cottonwood Heights, UT', lat: 40.6197, lon: -111.8102, drivingMiles: 19.0 },
  { names: ['eagle mountain'], label: 'Eagle Mountain, UT', lat: 40.3141, lon: -112.0069, drivingMiles: 19.5 },

  // Outside > 20-mile driving distance (real highway/arterial road mileage)
  { names: ['alpine'], label: 'Alpine, UT', lat: 40.4533, lon: -111.778, drivingMiles: 21.4 },
  { names: ['south salt lake'], label: 'South Salt Lake, UT', lat: 40.715, lon: -111.888, drivingMiles: 21.8 },
  {
    names: ['millcreek', 'sugar house', 'sugarhouse'],
    label: 'Millcreek, UT',
    lat: 40.6869,
    lon: -111.8752,
    drivingMiles: 22.4,
  },
  { names: ['holladay'], label: 'Holladay, UT', lat: 40.6688, lon: -111.8246, drivingMiles: 22.5 },
  { names: ['pleasant grove'], label: 'Pleasant Grove, UT', lat: 40.3641, lon: -111.7385, drivingMiles: 23.0 },
  { names: ['vineyard'], label: 'Vineyard, UT', lat: 40.313, lon: -111.761, drivingMiles: 24.0 },
  { names: ['salt lake city', 'slc'], label: 'Salt Lake City, UT', lat: 40.7608, lon: -111.891, drivingMiles: 24.2 },
  { names: ['lindon'], label: 'Lindon, UT', lat: 40.3433, lon: -111.7208, drivingMiles: 24.5 },
  { names: ['orem'], label: 'Orem, UT', lat: 40.2969, lon: -111.6946, drivingMiles: 27.0 },
  { names: ['north salt lake'], label: 'North Salt Lake, UT', lat: 40.8486, lon: -111.9069, drivingMiles: 29.2 },
  { names: ['woods cross'], label: 'Woods Cross, UT', lat: 40.8719, lon: -111.9069, drivingMiles: 31.0 },
  { names: ['stansbury park', 'stansbury'], label: 'Stansbury Park, UT', lat: 40.6355, lon: -112.2994, drivingMiles: 31.5 },
  { names: ['erda'], label: 'Erda, UT', lat: 40.614, lon: -112.275, drivingMiles: 32.5 },
  { names: ['bountiful'], label: 'Bountiful, UT', lat: 40.8894, lon: -111.8808, drivingMiles: 32.5 },
  { names: ['provo'], label: 'Provo, UT', lat: 40.2338, lon: -111.6585, drivingMiles: 33.2 },
  { names: ['centerville'], label: 'Centerville, UT', lat: 40.918, lon: -111.8722, drivingMiles: 35.0 },
  { names: ['tooele'], label: 'Tooele, UT', lat: 40.5308, lon: -112.2983, drivingMiles: 38.5 },
  { names: ['farmington'], label: 'Farmington, UT', lat: 40.9805, lon: -111.8874, drivingMiles: 39.5 },
  { names: ['springville'], label: 'Springville, UT', lat: 40.1652, lon: -111.6108, drivingMiles: 40.0 },
  { names: ['kaysville'], label: 'Kaysville, UT', lat: 41.0352, lon: -111.9385, drivingMiles: 43.0 },
  { names: ['grantsville'], label: 'Grantsville, UT', lat: 40.5999, lon: -112.4644, drivingMiles: 44.0 },
  { names: ['spanish fork'], label: 'Spanish Fork, UT', lat: 40.115, lon: -111.6549, drivingMiles: 44.5 },
  {
    names: ['park city', 'snyderville', 'kimball junction'],
    label: 'Park City, UT',
    lat: 40.6461,
    lon: -111.498,
    drivingMiles: 45.5,
  },
  { names: ['layton'], label: 'Layton, UT', lat: 41.0602, lon: -111.9711, drivingMiles: 46.0 },
  { names: ['clearfield', 'syracuse'], label: 'Clearfield, UT', lat: 41.1108, lon: -112.0261, drivingMiles: 50.0 },
  { names: ['heber city', 'heber', 'midway'], label: 'Heber City, UT', lat: 40.507, lon: -111.4133, drivingMiles: 50.5 },
  { names: ['payson'], label: 'Payson, UT', lat: 40.0444, lon: -111.7321, drivingMiles: 51.5 },
  { names: ['santaquin'], label: 'Santaquin, UT', lat: 39.9755, lon: -111.7852, drivingMiles: 57.0 },
  { names: ['ogden', 'roy'], label: 'Ogden, UT', lat: 41.223, lon: -111.9738, drivingMiles: 57.5 },
  { names: ['logan'], label: 'Logan, UT', lat: 41.737, lon: -111.8338, drivingMiles: 101.0 },
  {
    names: ['st george', 'st. george', 'saint george'],
    label: 'St. George, UT',
    lat: 37.0965,
    lon: -113.5684,
    drivingMiles: 288.0,
  },
];

const radiusCache = new Map<string, ServiceRadiusResult>();

export function calculateHaversineMiles(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 3958.8;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function matchExplicitUtahCity(lowerText: string): UtahCityEntry | null {
  const sortedCities = [...UTAH_CITY_COORDS].sort((a, b) => {
    const maxA = Math.max(...a.names.map((n) => n.length));
    const maxB = Math.max(...b.names.map((n) => n.length));
    return maxB - maxA;
  });

  for (const entry of sortedCities) {
    for (const name of entry.names) {
      const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(`\\b${escaped}\\b`, 'i');
      if (regex.test(lowerText)) {
        return entry;
      }
    }
  }
  return null;
}

export function evaluateLocalFallbackRadius(rawAddress: string): ServiceRadiusResult {
  const text = String(rawAddress || '').trim();
  const lower = text.toLowerCase();

  const cityMatch = matchExplicitUtahCity(lower);

  const zipRegex = /\b(\d{5})(?:-\d{4})?\b/g;
  let match: RegExpExecArray | null;
  const zipMatches: Array<{ zip: string; index: number }> = [];
  while ((match = zipRegex.exec(text)) !== null) {
    zipMatches.push({ zip: match[1], index: match.index });
  }

  if (zipMatches.length > 0) {
    const lastMatch = zipMatches[zipMatches.length - 1];
    const isOnlyZip = /^\d{5}(?:-\d{4})?$/.test(text);
    const isTrailingZip = lastMatch.index > 0 || isOnlyZip;
    if (isTrailingZip) {
      const zip = lastMatch.zip;
      if (UTAH_ZIP_COORDS[zip]) {
        const info = UTAH_ZIP_COORDS[zip];
        // For multi-town ZIP codes (e.g. Bluffdale/Riverton 84065, Cedar Hills/Pleasant Grove 84062,
        // Highland/American Fork 84003, Stansbury Park/Tooele 84074), prefer the explicit city's real drive distance.
        if (info.sharedZip && cityMatch) {
          const roadMiles = roundToOneDecimal(cityMatch.drivingMiles);
          const withinRadius = roadMiles <= HOME_BASE_LOCATION.maxMiles;
          return {
            resolved: true,
            withinRadius,
            isOutsideStandardRadius: !withinRadius,
            distanceMiles: roadMiles,
            matchedLabel: `${cityMatch.label} ${zip}`,
          };
        }
        const roadMiles = roundToOneDecimal(info.drivingMiles);
        const withinRadius = roadMiles <= HOME_BASE_LOCATION.maxMiles;
        return {
          resolved: true,
          withinRadius,
          isOutsideStandardRadius: !withinRadius,
          distanceMiles: roadMiles,
          matchedLabel: `${info.city}, UT ${zip}`,
        };
      }
      if (!zip.startsWith('84')) {
        return {
          resolved: true,
          withinRadius: false,
          isOutsideStandardRadius: true,
          distanceMiles: null,
          matchedLabel: `ZIP ${zip} (Outside Utah Service Area)`,
        };
      }
    }
  }

  if (cityMatch) {
    const roadMiles = roundToOneDecimal(cityMatch.drivingMiles);
    const withinRadius = roadMiles <= HOME_BASE_LOCATION.maxMiles;
    return {
      resolved: true,
      withinRadius,
      isOutsideStandardRadius: !withinRadius,
      distanceMiles: roadMiles,
      matchedLabel: cityMatch.label,
    };
  }

  return { resolved: false };
}

async function fetchOsrmDrivingMiles(
  lat: number,
  lon: number,
  fetchFn: typeof fetch
): Promise<number | null> {
  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${HOME_BASE_LOCATION.lon},${HOME_BASE_LOCATION.lat};${lon},${lat}?overview=false`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    const resp = await fetchFn(url, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      code?: string;
      routes?: Array<{ distance?: number }>;
    };
    const meters = data?.routes?.[0]?.distance;
    if (typeof meters === 'number' && Number.isFinite(meters) && meters >= 0) {
      return roundToOneDecimal(meters / 1609.344);
    }
  } catch {
    // OSRM unavailable or timed out; caller falls back gracefully
  }
  return null;
}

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
    const info = UTAH_ZIP_COORDS[zip];
    return {
      streetAddress: '',
      zipCode: zip,
      city: info ? info.city.split('/')[0].trim() : '',
      state: info ? 'UT' : '',
    };
  }

  let working = cleaned;
  let zipCode = '';

  // Trailing ZIP code at end of string (after space, comma, or state)
  const trailingZip = working.match(/(?:^|[,\s]+)(\d{5})(?:-\d{4})?\s*$/);
  if (trailingZip && trailingZip.index !== undefined) {
    const beforeZip = working.slice(0, trailingZip.index).trim().replace(/,\s*$/, '').trim();
    // Guard against Utah grid addresses ending in a directionless 5-digit block if there is no street prefix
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
      // e.g. "South Jordan, UT" (city + state hint, no street number)
      const looksLikeStreet = /^\d+\s+/.test(first);
      state = second.toUpperCase() === 'UTAH' ? 'UT' : second.toUpperCase();
      if (!looksLikeStreet) {
        return { streetAddress: '', zipCode, city: first, state };
      }
      return { streetAddress: first, zipCode, city: '', state };
    }
    // e.g. "123 Main St, Herriman"
    return { streetAddress: first, zipCode, city: second, state: '' };
  }

  return { streetAddress: working, zipCode, city, state };
}

/**
 * Composes a clean service address string from separate streetAddress + zipCode
 * without requiring the customer to type city or state.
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

  const zipEntry = zip.length === 5 ? UTAH_ZIP_COORDS[zip] : undefined;
  const city = String(params.city || '').trim() || (zipEntry ? zipEntry.city.split('/')[0].trim() : '');
  const state = String(params.state || '').trim() || (zipEntry ? 'UT' : '');

  const tailParts: string[] = [];
  const cityState = [city, state].filter(Boolean).join(', ');
  if (cityState) tailParts.push(cityState);
  if (zip) tailParts.push(zip);
  const tail = tailParts.join(' ').trim();

  if (street && tail) return `${street}, ${tail}`;
  if (street) return street;
  return tail;
}

export async function verifyServiceRadius(
  rawAddress: string,
  fetchFn: typeof fetch = fetch
): Promise<ServiceRadiusResult> {
  const cleaned = String(rawAddress || '').trim();
  if (!cleaned) {
    return {
      resolved: false,
      error: 'Please enter a street address and 5-digit ZIP code.',
    };
  }

  const cacheKey = cleaned.toLowerCase();
  const cached = radiusCache.get(cacheKey);
  if (cached) return cached;

  const localCheck = evaluateLocalFallbackRadius(cleaned);
  if (localCheck.resolved) {
    radiusCache.set(cacheKey, localCheck);
    return localCheck;
  }

  try {
    const hasStateOrZip = /\b(ut|utah|\d{5})\b/i.test(cleaned) || /,\s*[A-Z]{2}\b/.test(cleaned);
    const queryStr = hasStateOrZip ? cleaned : `${cleaned}, UT`;
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=us&q=${encodeURIComponent(queryStr)}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const resp = await fetchFn(url, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (resp.ok) {
      const results = (await resp.json()) as Array<{
        lat: string;
        lon: string;
        display_name?: string;
      }>;
      if (Array.isArray(results) && results.length > 0) {
        const hit = results[0];
        const lat = parseFloat(hit.lat);
        const lon = parseFloat(hit.lon);
        if (!Number.isNaN(lat) && !Number.isNaN(lon)) {
          // Prefer true one-way road driving distance via OSRM; fall back to road-adjusted estimate if offline.
          const osrmMiles = await fetchOsrmDrivingMiles(lat, lon, fetchFn);
          const roadMiles =
            osrmMiles !== null
              ? osrmMiles
              : estimateRoadMilesFromStraightLine(
                  calculateHaversineMiles(HOME_BASE_LOCATION.lat, HOME_BASE_LOCATION.lon, lat, lon)
                );
          const withinRadius = roadMiles <= HOME_BASE_LOCATION.maxMiles;
          const result: ServiceRadiusResult = {
            resolved: true,
            withinRadius,
            isOutsideStandardRadius: !withinRadius,
            distanceMiles: roadMiles,
            matchedLabel: (hit.display_name || cleaned).split(',').slice(0, 3).join(',').trim(),
          };
          radiusCache.set(cacheKey, result);
          return result;
        }
      }
    }
  } catch {
    // Offline or network blocked; fall through to friendly message
  }

  return {
    resolved: false,
    error: 'Could not verify driving distance—please double-check your 5-digit ZIP code.',
  };
}

/**
 * Automatically verifies driving distance & serviceable area using separate streetAddress +
 * 5-digit zipCode (and optional coordinates from live address autocomplete). Never requires
 * the user to enter city or state.
 */
export async function verifyServiceAddress(
  params: {
    streetAddress: string;
    zipCode: string;
    city?: string;
    state?: string;
    coords?: { lat: number; lon: number } | null;
  },
  fetchFn: typeof fetch = fetch
): Promise<ServiceRadiusResult> {
  const street = String(params.streetAddress || '').trim();
  const zip = String(params.zipCode || '')
    .replace(/\D/g, '')
    .slice(0, 5);
  const city = String(params.city || '').trim();
  const state = String(params.state || '').trim();

  // 1. If live autocomplete supplied exact coordinates, calculate true one-way road driving miles directly
  if (
    params.coords &&
    Number.isFinite(params.coords.lat) &&
    Number.isFinite(params.coords.lon)
  ) {
    const { lat, lon } = params.coords;
    const coordCacheKey = `coords:${lat.toFixed(5)},${lon.toFixed(5)}:${zip}`;
    const cached = radiusCache.get(coordCacheKey);
    if (cached) return cached;

    if (zip.length === 5 && !zip.startsWith('84') && state && state.toUpperCase() !== 'UT') {
      const outsideRes: ServiceRadiusResult = {
        resolved: true,
        withinRadius: false,
        isOutsideStandardRadius: true,
        distanceMiles: null,
        matchedLabel: `${[city, state].filter(Boolean).join(', ')} ${zip} (Outside Utah Service Area)`.trim(),
      };
      radiusCache.set(coordCacheKey, outsideRes);
      return outsideRes;
    }

    const osrmMiles = await fetchOsrmDrivingMiles(lat, lon, fetchFn);
    let roadMiles =
      osrmMiles !== null
        ? osrmMiles
        : estimateRoadMilesFromStraightLine(
            calculateHaversineMiles(HOME_BASE_LOCATION.lat, HOME_BASE_LOCATION.lon, lat, lon)
          );

    // West of the Oquirrh Mountains (Tooele Valley) requires highway routing around the mountains if OSRM is offline
    if (osrmMiles === null && lon < -112.18 && zip && UTAH_ZIP_COORDS[zip]) {
      roadMiles = Math.max(roadMiles, roundToOneDecimal(UTAH_ZIP_COORDS[zip].drivingMiles));
    }

    const withinRadius = roadMiles <= HOME_BASE_LOCATION.maxMiles;
    const labelParts = [
      city || (zip && UTAH_ZIP_COORDS[zip] ? UTAH_ZIP_COORDS[zip].city : ''),
      state || (zip && UTAH_ZIP_COORDS[zip] ? 'UT' : ''),
    ].filter(Boolean);
    const matchedLabel =
      [labelParts.join(', '), zip].filter(Boolean).join(' ').trim() || street;

    const result: ServiceRadiusResult = {
      resolved: true,
      withinRadius,
      isOutsideStandardRadius: !withinRadius,
      distanceMiles: roadMiles,
      matchedLabel,
    };
    radiusCache.set(coordCacheKey, result);
    return result;
  }

  // 2. If a 5-digit ZIP code is entered, verify instantly without requiring city or state
  if (zip.length === 5) {
    const zipEntry = UTAH_ZIP_COORDS[zip];
    if (zipEntry) {
      const cityMatch = city ? matchExplicitUtahCity(city.toLowerCase()) : null;
      const roadMiles = roundToOneDecimal(
        zipEntry.sharedZip && cityMatch ? cityMatch.drivingMiles : zipEntry.drivingMiles
      );
      const withinRadius = roadMiles <= HOME_BASE_LOCATION.maxMiles;
      const label =
        zipEntry.sharedZip && cityMatch
          ? `${cityMatch.label} ${zip}`
          : `${zipEntry.city}, UT ${zip}`;
      return {
        resolved: true,
        withinRadius,
        isOutsideStandardRadius: !withinRadius,
        distanceMiles: roadMiles,
        matchedLabel: label,
      };
    }

    if (!zip.startsWith('84')) {
      return {
        resolved: true,
        withinRadius: false,
        isOutsideStandardRadius: true,
        distanceMiles: null,
        matchedLabel: `ZIP ${zip} (Outside Utah Service Area)`,
      };
    }

    // Less-common Utah 84xxx ZIP: geocode with street + ZIP
    const query = street ? `${street}, UT ${zip}` : `UT ${zip}`;
    return verifyServiceRadius(query, fetchFn);
  }

  // 3. Fallback if user only typed a street/city without ZIP yet
  if (city) {
    const cityRes = evaluateLocalFallbackRadius(city);
    if (cityRes.resolved) return cityRes;
  }

  return {
    resolved: false,
    error: 'Enter your 5-digit ZIP code to automatically verify serviceable area & travel fee.',
  };
}
