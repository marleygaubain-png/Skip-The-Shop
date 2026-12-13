import type { ServiceRadiusResult } from '../types/booking';
import {
  estimateRoadMilesFromStraightLine,
  MAX_STANDARD_RADIUS_MILES,
} from './travelFeeLogic';

// Internal dispatch base coordinates only — never display a street address publicly.
export const HOME_BASE_LOCATION = {
  lat: 40.5349,
  lon: -112.0294,
  maxMiles: MAX_STANDARD_RADIUS_MILES,
};

export const UTAH_ZIP_COORDS: Record<string, { city: string; lat: number; lon: number }> = {
  '84096': { city: 'Herriman', lat: 40.5141, lon: -112.033 },
  '84065': { city: 'Riverton', lat: 40.5219, lon: -111.9391 },
  '84009': { city: 'South Jordan / Daybreak', lat: 40.5565, lon: -112.0052 },
  '84095': { city: 'South Jordan', lat: 40.5622, lon: -111.9297 },
  '84081': { city: 'West Jordan', lat: 40.598, lon: -112.011 },
  '84088': { city: 'West Jordan', lat: 40.612, lon: -111.964 },
  '84084': { city: 'West Jordan', lat: 40.625, lon: -111.9391 },
  '84020': { city: 'Draper', lat: 40.5247, lon: -111.8638 },
  '84070': { city: 'Sandy', lat: 40.579, lon: -111.888 },
  '84092': { city: 'Sandy', lat: 40.555, lon: -111.823 },
  '84093': { city: 'Sandy', lat: 40.593, lon: -111.834 },
  '84094': { city: 'Sandy', lat: 40.575, lon: -111.859 },
  '84047': { city: 'Midvale', lat: 40.6111, lon: -111.8999 },
  '84006': { city: 'Copperton', lat: 40.564, lon: -112.1 },
  '84107': { city: 'Murray', lat: 40.6669, lon: -111.888 },
  '84123': { city: 'Taylorsville', lat: 40.654, lon: -111.9388 },
  '84129': { city: 'Taylorsville', lat: 40.656, lon: -111.968 },
  '84118': { city: 'Kearns', lat: 40.6599, lon: -112.0072 },
  '84119': { city: 'West Valley City', lat: 40.697, lon: -111.946 },
  '84120': { city: 'West Valley City', lat: 40.695, lon: -112.0011 },
  '84128': { city: 'West Valley City', lat: 40.696, lon: -112.06 },
  '84044': { city: 'Magna', lat: 40.7061, lon: -112.0955 },
  '84121': { city: 'Cottonwood Heights', lat: 40.6197, lon: -111.8102 },
  '84117': { city: 'Holladay', lat: 40.6688, lon: -111.8246 },
  '84124': { city: 'Holladay / Millcreek', lat: 40.684, lon: -111.815 },
  '84106': { city: 'Millcreek / Sugar House', lat: 40.707, lon: -111.86 },
  '84109': { city: 'Millcreek', lat: 40.703, lon: -111.805 },
  '84115': { city: 'South Salt Lake', lat: 40.715, lon: -111.888 },
  '84101': { city: 'Salt Lake City', lat: 40.7608, lon: -111.899 },
  '84102': { city: 'Salt Lake City', lat: 40.759, lon: -111.866 },
  '84103': { city: 'Salt Lake City', lat: 40.783, lon: -111.88 },
  '84104': { city: 'Salt Lake City', lat: 40.742, lon: -111.936 },
  '84105': { city: 'Salt Lake City', lat: 40.738, lon: -111.856 },
  '84108': { city: 'Salt Lake City', lat: 40.746, lon: -111.808 },
  '84111': { city: 'Salt Lake City', lat: 40.759, lon: -111.886 },
  '84112': { city: 'Salt Lake City', lat: 40.765, lon: -111.842 },
  '84113': { city: 'Salt Lake City', lat: 40.758, lon: -111.832 },
  '84116': { city: 'Salt Lake City', lat: 40.788, lon: -111.946 },
  '84054': { city: 'North Salt Lake', lat: 40.8486, lon: -111.9069 },
  '84087': { city: 'Woods Cross', lat: 40.8719, lon: -111.9069 },
  '84043': { city: 'Lehi', lat: 40.3916, lon: -111.8508 },
  '84045': { city: 'Saratoga Springs', lat: 40.3491, lon: -111.9047 },
  '84005': { city: 'Eagle Mountain', lat: 40.3141, lon: -112.0069 },
  '84003': { city: 'American Fork / Highland', lat: 40.392, lon: -111.7958 },
  '84004': { city: 'Alpine', lat: 40.4533, lon: -111.778 },
  '84062': { city: 'Pleasant Grove', lat: 40.3641, lon: -111.7385 },
  '84042': { city: 'Lindon', lat: 40.3433, lon: -111.7208 },
  '84057': { city: 'Orem', lat: 40.314, lon: -111.705 },
  '84058': { city: 'Orem / Vineyard', lat: 40.289, lon: -111.712 },
  '84059': { city: 'Vineyard', lat: 40.313, lon: -111.761 },
  '84074': { city: 'Tooele / Stansbury Park', lat: 40.562, lon: -112.2983 },
  '84029': { city: 'Grantsville', lat: 40.5999, lon: -112.4644 },
  '84010': { city: 'Bountiful', lat: 40.8894, lon: -111.8808 },
  '84014': { city: 'Centerville', lat: 40.918, lon: -111.8722 },
  '84025': { city: 'Farmington', lat: 40.9805, lon: -111.8874 },
  '84037': { city: 'Kaysville', lat: 41.0352, lon: -111.9385 },
  '84041': { city: 'Layton', lat: 41.0602, lon: -111.9711 },
  '84401': { city: 'Ogden', lat: 41.223, lon: -111.9738 },
  '84601': { city: 'Provo', lat: 40.2338, lon: -111.6585 },
  '84604': { city: 'Provo', lat: 40.258, lon: -111.652 },
  '84606': { city: 'Provo', lat: 40.218, lon: -111.632 },
  '84663': { city: 'Springville', lat: 40.1652, lon: -111.6108 },
  '84660': { city: 'Spanish Fork', lat: 40.115, lon: -111.6549 },
  '84651': { city: 'Payson', lat: 40.0444, lon: -111.7321 },
  '84060': { city: 'Park City', lat: 40.6461, lon: -111.498 },
  '84098': { city: 'Park City', lat: 40.722, lon: -111.541 },
  '84032': { city: 'Heber City', lat: 40.507, lon: -111.4133 },
  '84770': { city: 'St. George', lat: 37.0965, lon: -113.5684 },
};

export const UTAH_CITY_COORDS = [
  { names: ['herriman'], label: 'Herriman, UT', lat: 40.5141, lon: -112.033 },
  { names: ['riverton'], label: 'Riverton, UT', lat: 40.5219, lon: -111.9391 },
  { names: ['south jordan', 'daybreak'], label: 'South Jordan, UT', lat: 40.5622, lon: -111.9297 },
  { names: ['bluffdale'], label: 'Bluffdale, UT', lat: 40.4847, lon: -111.9388 },
  { names: ['west jordan'], label: 'West Jordan, UT', lat: 40.6097, lon: -111.9391 },
  { names: ['draper'], label: 'Draper, UT', lat: 40.5247, lon: -111.8638 },
  { names: ['sandy'], label: 'Sandy, UT', lat: 40.565, lon: -111.839 },
  { names: ['midvale'], label: 'Midvale, UT', lat: 40.6111, lon: -111.8999 },
  { names: ['copperton', 'bingham canyon'], label: 'Copperton, UT', lat: 40.564, lon: -112.1 },
  { names: ['murray'], label: 'Murray, UT', lat: 40.6669, lon: -111.888 },
  { names: ['taylorsville'], label: 'Taylorsville, UT', lat: 40.6677, lon: -111.9388 },
  { names: ['kearns'], label: 'Kearns, UT', lat: 40.6599, lon: -112.0072 },
  {
    names: ['west valley city', 'west valley', 'wvc'],
    label: 'West Valley City, UT',
    lat: 40.6916,
    lon: -112.0011,
  },
  { names: ['magna'], label: 'Magna, UT', lat: 40.7061, lon: -112.0955 },
  { names: ['cottonwood heights'], label: 'Cottonwood Heights, UT', lat: 40.6197, lon: -111.8102 },
  { names: ['holladay'], label: 'Holladay, UT', lat: 40.6688, lon: -111.8246 },
  {
    names: ['millcreek', 'sugar house', 'sugarhouse'],
    label: 'Millcreek, UT',
    lat: 40.6869,
    lon: -111.8752,
  },
  { names: ['south salt lake'], label: 'South Salt Lake, UT', lat: 40.715, lon: -111.888 },
  { names: ['north salt lake'], label: 'North Salt Lake, UT', lat: 40.8486, lon: -111.9069 },
  { names: ['woods cross'], label: 'Woods Cross, UT', lat: 40.8719, lon: -111.9069 },
  { names: ['salt lake city', 'slc'], label: 'Salt Lake City, UT', lat: 40.7608, lon: -111.891 },
  { names: ['lehi', 'silicon slopes'], label: 'Lehi, UT', lat: 40.3916, lon: -111.8508 },
  { names: ['saratoga springs'], label: 'Saratoga Springs, UT', lat: 40.3491, lon: -111.9047 },
  { names: ['eagle mountain'], label: 'Eagle Mountain, UT', lat: 40.3141, lon: -112.0069 },
  { names: ['highland'], label: 'Highland, UT', lat: 40.4283, lon: -111.7958 },
  { names: ['alpine'], label: 'Alpine, UT', lat: 40.4533, lon: -111.778 },
  { names: ['cedar hills'], label: 'Cedar Hills, UT', lat: 40.4144, lon: -111.7585 },
  { names: ['american fork'], label: 'American Fork, UT', lat: 40.3769, lon: -111.7958 },
  { names: ['pleasant grove'], label: 'Pleasant Grove, UT', lat: 40.3641, lon: -111.7385 },
  { names: ['lindon'], label: 'Lindon, UT', lat: 40.3433, lon: -111.7208 },
  { names: ['vineyard'], label: 'Vineyard, UT', lat: 40.313, lon: -111.761 },
  { names: ['orem'], label: 'Orem, UT', lat: 40.2969, lon: -111.6946 },
  { names: ['tooele'], label: 'Tooele, UT', lat: 40.5308, lon: -112.2983 },
  {
    names: ['stansbury park', 'stansbury', 'erda'],
    label: 'Stansbury Park / Erda, UT',
    lat: 40.6355,
    lon: -112.2994,
  },
  { names: ['grantsville'], label: 'Grantsville, UT', lat: 40.5999, lon: -112.4644 },
  { names: ['provo'], label: 'Provo, UT', lat: 40.2338, lon: -111.6585 },
  { names: ['springville'], label: 'Springville, UT', lat: 40.1652, lon: -111.6108 },
  { names: ['spanish fork'], label: 'Spanish Fork, UT', lat: 40.115, lon: -111.6549 },
  { names: ['payson'], label: 'Payson, UT', lat: 40.0444, lon: -111.7321 },
  { names: ['santaquin'], label: 'Santaquin, UT', lat: 39.9755, lon: -111.7852 },
  {
    names: ['park city', 'snyderville', 'kimball junction'],
    label: 'Park City, UT',
    lat: 40.6461,
    lon: -111.498,
  },
  { names: ['heber city', 'heber', 'midway'], label: 'Heber City, UT', lat: 40.507, lon: -111.4133 },
  { names: ['bountiful'], label: 'Bountiful, UT', lat: 40.8894, lon: -111.8808 },
  { names: ['centerville'], label: 'Centerville, UT', lat: 40.918, lon: -111.8722 },
  { names: ['farmington'], label: 'Farmington, UT', lat: 40.9805, lon: -111.8874 },
  { names: ['kaysville'], label: 'Kaysville, UT', lat: 41.0352, lon: -111.9385 },
  { names: ['layton'], label: 'Layton, UT', lat: 41.0602, lon: -111.9711 },
  { names: ['clearfield', 'syracuse'], label: 'Clearfield, UT', lat: 41.1108, lon: -112.0261 },
  { names: ['ogden', 'roy'], label: 'Ogden, UT', lat: 41.223, lon: -111.9738 },
  { names: ['logan'], label: 'Logan, UT', lat: 41.737, lon: -111.8338 },
  {
    names: ['st george', 'st. george', 'saint george'],
    label: 'St. George, UT',
    lat: 37.0965,
    lon: -113.5684,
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

export function evaluateLocalFallbackRadius(rawAddress: string): ServiceRadiusResult {
  const text = String(rawAddress || '').trim();
  const lower = text.toLowerCase();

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
        const straightLineMiles = calculateHaversineMiles(
          HOME_BASE_LOCATION.lat,
          HOME_BASE_LOCATION.lon,
          info.lat,
          info.lon
        );
        const roadMiles = estimateRoadMilesFromStraightLine(straightLineMiles);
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

  const sortedCities = [...UTAH_CITY_COORDS].sort(
    (a, b) => b.names[0].length - a.names[0].length
  );

  for (const entry of sortedCities) {
    for (const name of entry.names) {
      const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(`\\b${escaped}\\b`, 'i');
      if (regex.test(lower)) {
        const straightLineMiles = calculateHaversineMiles(
          HOME_BASE_LOCATION.lat,
          HOME_BASE_LOCATION.lon,
          entry.lat,
          entry.lon
        );
        const roadMiles = estimateRoadMilesFromStraightLine(straightLineMiles);
        const withinRadius = roadMiles <= HOME_BASE_LOCATION.maxMiles;
        return {
          resolved: true,
          withinRadius,
          isOutsideStandardRadius: !withinRadius,
          distanceMiles: roadMiles,
          matchedLabel: entry.label,
        };
      }
    }
  }

  return { resolved: false };
}

export async function verifyServiceRadius(
  rawAddress: string,
  fetchFn: typeof fetch = fetch
): Promise<ServiceRadiusResult> {
  const cleaned = String(rawAddress || '').trim();
  if (!cleaned) {
    return {
      resolved: false,
      error: 'Please enter a street address, city, or 5-digit ZIP code.',
    };
  }

  const cacheKey = cleaned.toLowerCase();
  const cached = radiusCache.get(cacheKey);
  if (cached) return cached;

  const localCheck = evaluateLocalFallbackRadius(cleaned);
  const looksLikeStreetAddress = /^\d+\s+[a-zA-Z0-9]/.test(cleaned);

  if (!looksLikeStreetAddress && localCheck.resolved) {
    radiusCache.set(cacheKey, localCheck);
    return localCheck;
  }

  // If street address already includes a known Utah ZIP or city, return instantly for crisp UX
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
          const straightLineMiles = calculateHaversineMiles(
            HOME_BASE_LOCATION.lat,
            HOME_BASE_LOCATION.lon,
            lat,
            lon
          );
          const roadMiles = estimateRoadMilesFromStraightLine(straightLineMiles);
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
    error:
      'Could not verify exact distance—please include your Utah City and 5-digit ZIP code (e.g. "123 Main St, Riverton, UT 84065").',
  };
}
