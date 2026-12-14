/**
 * Live Address Autocomplete API (/api/address-suggest)
 *
 * Biased toward Northern Utah / Salt Lake & Utah County for instant driveway & workplace
 * quick-fill while typing a street address. Uses Photon (OSM-backed autocomplete) with a
 * Nominatim fallback, returning normalized streetAddress + zipCode + coordinates without
 * ever exposing the internal dispatch base address.
 */

export interface AddressSuggestion {
  id: string;
  streetAddress: string;
  city: string;
  state: string;
  zipCode: string;
  label: string;
  secondaryLabel: string;
  lat: number;
  lon: number;
}

export interface AddressSuggestExecutionResult {
  status: number;
  body: {
    suggestions: AddressSuggestion[];
    error?: string;
  };
}

// Internal geographic bias center only — never returned to clients.
const BIAS_LAT = 40.5349;
const BIAS_LON = -112.0294;
const MAX_SUGGESTIONS = 6;
const MIN_QUERY_LEN = 3;
const MAX_QUERY_LEN = 120;
const RATE_WINDOW_MS = 60 * 1000;
const RATE_MAX_REQUESTS = 60;

const US_STATE_ABBREVS: Record<string, string> = {
  alabama: 'AL',
  alaska: 'AK',
  arizona: 'AZ',
  arkansas: 'AR',
  california: 'CA',
  colorado: 'CO',
  connecticut: 'CT',
  delaware: 'DE',
  'district of columbia': 'DC',
  florida: 'FL',
  georgia: 'GA',
  hawaii: 'HI',
  idaho: 'ID',
  illinois: 'IL',
  indiana: 'IN',
  iowa: 'IA',
  kansas: 'KS',
  kentucky: 'KY',
  louisiana: 'LA',
  maine: 'ME',
  maryland: 'MD',
  massachusetts: 'MA',
  michigan: 'MI',
  minnesota: 'MN',
  mississippi: 'MS',
  missouri: 'MO',
  montana: 'MT',
  nebraska: 'NE',
  nevada: 'NV',
  'new hampshire': 'NH',
  'new jersey': 'NJ',
  'new mexico': 'NM',
  'new york': 'NY',
  'north carolina': 'NC',
  'north dakota': 'ND',
  ohio: 'OH',
  oklahoma: 'OK',
  oregon: 'OR',
  pennsylvania: 'PA',
  'rhode island': 'RI',
  'south carolina': 'SC',
  'south dakota': 'SD',
  tennessee: 'TN',
  texas: 'TX',
  utah: 'UT',
  vermont: 'VT',
  virginia: 'VA',
  washington: 'WA',
  'west virginia': 'WV',
  wisconsin: 'WI',
  wyoming: 'WY',
};

interface RateBucket {
  count: number;
  resetAt: number;
}

const rateBuckets = new Map<string, RateBucket>();

export function __resetAddressSuggestRateLimitForTests(): void {
  rateBuckets.clear();
}

function isRateLimited(clientIp: string, now: number): boolean {
  const bucket = rateBuckets.get(clientIp);
  if (!bucket || now > bucket.resetAt) {
    rateBuckets.set(clientIp, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return false;
  }
  if (bucket.count >= RATE_MAX_REQUESTS) {
    return true;
  }
  bucket.count += 1;
  return false;
}

export function normalizeUsState(raw?: string): string {
  const cleaned = String(raw || '').trim();
  if (!cleaned) return '';
  if (/^[A-Za-z]{2}$/.test(cleaned)) return cleaned.toUpperCase();
  return US_STATE_ABBREVS[cleaned.toLowerCase()] || cleaned;
}

export function normalizeZipCode(raw?: string): string {
  const match = String(raw || '').match(/\b(\d{5})/);
  return match ? match[1] : '';
}

function approxDistanceScore(lat: number, lon: number): number {
  const dLat = lat - BIAS_LAT;
  const dLon = (lon - BIAS_LON) * 0.76;
  return Math.sqrt(dLat * dLat + dLon * dLon);
}

function buildSecondaryLabel(city: string, state: string, zipCode: string): string {
  const cityState = [city, state].filter(Boolean).join(', ');
  return [cityState, zipCode].filter(Boolean).join(' ').trim();
}

export interface PhotonFeature {
  geometry?: { coordinates?: [number, number] };
  properties?: {
    osm_id?: number | string;
    osm_type?: string;
    countrycode?: string;
    country?: string;
    housenumber?: string;
    street?: string;
    name?: string;
    city?: string;
    town?: string;
    village?: string;
    locality?: string;
    district?: string;
    county?: string;
    state?: string;
    postcode?: string;
  };
}

export function parsePhotonFeatures(features: unknown): AddressSuggestion[] {
  if (!Array.isArray(features)) return [];
  const results: AddressSuggestion[] = [];

  for (const raw of features) {
    const feat = raw as PhotonFeature;
    const props = feat?.properties;
    const coords = feat?.geometry?.coordinates;
    if (!props || !Array.isArray(coords) || coords.length < 2) continue;

    const lon = Number(coords[0]);
    const lat = Number(coords[1]);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;

    const countryCode = String(props.countrycode || '').toUpperCase();
    const country = String(props.country || '').toLowerCase();
    if (countryCode && countryCode !== 'US') continue;
    if (!countryCode && country && !country.includes('united states')) continue;

    const houseNumber = String(props.housenumber || '').trim();
    const street = String(props.street || '').trim();
    const name = String(props.name || '').trim();

    let streetAddress = '';
    if (houseNumber && street) {
      streetAddress = `${houseNumber} ${street}`;
    } else if (street) {
      streetAddress = street;
    } else if (name) {
      streetAddress = name;
    }

    const city = String(
      props.city || props.town || props.village || props.locality || props.district || ''
    ).trim();
    const state = normalizeUsState(props.state);
    const zipCode = normalizeZipCode(props.postcode);

    if (!streetAddress) continue;
    // Skip pure city/state hits when street matches city name and there is no house number
    if (!houseNumber && !street && city && streetAddress.toLowerCase() === city.toLowerCase()) {
      continue;
    }

    const secondaryLabel = buildSecondaryLabel(city, state, zipCode);
    const id = `photon-${props.osm_type || 'x'}-${props.osm_id || `${lat.toFixed(5)},${lon.toFixed(5)}`}`;

    results.push({
      id,
      streetAddress,
      city,
      state,
      zipCode,
      label: streetAddress,
      secondaryLabel,
      lat,
      lon,
    });
  }

  return results;
}

export interface NominatimSearchHit {
  place_id?: number | string;
  lat?: string;
  lon?: string;
  display_name?: string;
  name?: string;
  address?: {
    house_number?: string;
    road?: string;
    pedestrian?: string;
    neighbourhood?: string;
    city?: string;
    town?: string;
    village?: string;
    hamlet?: string;
    municipality?: string;
    state?: string;
    postcode?: string;
    country_code?: string;
  };
}

export function parseNominatimResults(items: unknown): AddressSuggestion[] {
  if (!Array.isArray(items)) return [];
  const results: AddressSuggestion[] = [];

  for (const raw of items) {
    const item = raw as NominatimSearchHit;
    const lat = Number(item?.lat);
    const lon = Number(item?.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;

    const addr = item.address || {};
    if (addr.country_code && addr.country_code.toLowerCase() !== 'us') continue;

    const houseNumber = String(addr.house_number || '').trim();
    const road = String(addr.road || addr.pedestrian || '').trim();
    const fallbackFirst = String(item.display_name || '').split(',')[0]?.trim() || '';
    const streetAddress =
      houseNumber && road
        ? `${houseNumber} ${road}`
        : road || String(item.name || '').trim() || fallbackFirst;

    const city = String(
      addr.city || addr.town || addr.village || addr.municipality || addr.hamlet || ''
    ).trim();
    const state = normalizeUsState(addr.state);
    const zipCode = normalizeZipCode(addr.postcode);

    if (!streetAddress) continue;

    const secondaryLabel = buildSecondaryLabel(city, state, zipCode);
    results.push({
      id: `nom-${item.place_id || `${lat.toFixed(5)},${lon.toFixed(5)}`}`,
      streetAddress,
      city,
      state,
      zipCode,
      label: streetAddress,
      secondaryLabel,
      lat,
      lon,
    });
  }

  return results;
}

export function rankAndDedupeSuggestions(
  candidates: AddressSuggestion[],
  limit = MAX_SUGGESTIONS
): AddressSuggestion[] {
  const seen = new Set<string>();
  const unique: AddressSuggestion[] = [];

  const sorted = [...candidates].sort((a, b) => {
    const aUtah = a.state === 'UT' ? 0 : 1;
    const bUtah = b.state === 'UT' ? 0 : 1;
    if (aUtah !== bUtah) return aUtah - bUtah;

    const aHasZip = a.zipCode ? 0 : 1;
    const bHasZip = b.zipCode ? 0 : 1;
    const distDiff = approxDistanceScore(a.lat, a.lon) - approxDistanceScore(b.lat, b.lon);
    if (Math.abs(distDiff) > 0.08) return distDiff;
    return aHasZip - bHasZip;
  });

  for (const item of sorted) {
    const dedupeKey = `${item.streetAddress.toLowerCase()}|${item.city.toLowerCase()}|${item.zipCode}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    unique.push(item);
    if (unique.length >= limit) break;
  }

  return unique;
}

async function fetchJsonWithTimeout(
  url: string,
  fetchFn: typeof fetch,
  timeoutMs = 3500
): Promise<unknown | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetchFn(url, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'SkipTheShopMobileOil/1.0 (Northern Utah Address Autocomplete)',
      },
      signal: controller.signal,
    });
    if (!resp.ok) return null;
    return await resp.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function executeAddressSuggest(params: {
  query: string;
  zipHint?: string;
  clientIp: string;
  fetchFn?: typeof fetch;
  now?: number;
}): Promise<AddressSuggestExecutionResult> {
  const now = params.now ?? Date.now();
  const fetchFn = params.fetchFn ?? fetch;

  if (isRateLimited(params.clientIp, now)) {
    return {
      status: 429,
      body: {
        suggestions: [],
        error: 'Too many address lookup requests. Please wait a moment.',
      },
    };
  }

  const cleaned = String(params.query || '').trim().slice(0, MAX_QUERY_LEN);
  const cleanZipHint = normalizeZipCode(params.zipHint);

  if (cleaned.length < MIN_QUERY_LEN) {
    return {
      status: 200,
      body: { suggestions: [] },
    };
  }

  const hasStateOrZip = /\b(ut|utah|\d{5})\b/i.test(cleaned);
  const searchQuery = cleanZipHint && !cleaned.includes(cleanZipHint)
    ? `${cleaned} ${cleanZipHint}`
    : hasStateOrZip
      ? cleaned
      : `${cleaned}, UT`;

  const candidates: AddressSuggestion[] = [];

  // 1. Primary: Photon (fast OSM autocomplete with Northern Utah proximity bias)
  const photonUrl = `https://photon.komoot.io/api/?q=${encodeURIComponent(searchQuery)}&lat=${BIAS_LAT}&lon=${BIAS_LON}&limit=10&lang=en`;
  const photonData = (await fetchJsonWithTimeout(photonUrl, fetchFn, 3200)) as {
    features?: unknown[];
  } | null;
  if (photonData?.features) {
    candidates.push(...parsePhotonFeatures(photonData.features));
  }

  // 2. Fallback: Nominatim when Photon returns fewer than 2 matches or is unreachable
  if (candidates.length < 2) {
    const nominatimUrl = `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&countrycodes=us&viewbox=-112.45,40.95,-111.55,40.15&bounded=0&limit=6&q=${encodeURIComponent(searchQuery)}`;
    const nomData = await fetchJsonWithTimeout(nominatimUrl, fetchFn, 3200);
    if (nomData) {
      candidates.push(...parseNominatimResults(nomData));
    }
  }

  return {
    status: 200,
    body: {
      suggestions: rankAndDedupeSuggestions(candidates, MAX_SUGGESTIONS),
    },
  };
}

interface ServerlessRequest {
  method?: string;
  query?: Record<string, string | string[] | undefined>;
  headers?: Record<string, string | string[] | undefined>;
  socket?: { remoteAddress?: string };
}

interface ServerlessResponse {
  status: (code: number) => ServerlessResponse;
  setHeader: (name: string, value: string) => void;
  json: (payload: unknown) => void;
  end: () => void;
}

/**
 * Vercel Serverless Function entrypoint for GET /api/address-suggest?q=...&zip=...
 */
export default async function handler(req: ServerlessRequest, res: ServerlessResponse) {
  if (req.method === 'OPTIONS') {
    res.setHeader('Allow', 'GET, OPTIONS');
    res.status(204).end();
    return;
  }

  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET, OPTIONS');
    res.status(405).json({ suggestions: [], error: 'Method Not Allowed. Use GET.' });
    return;
  }

  const qRaw = req.query?.q;
  const zipRaw = req.query?.zip;
  const query = Array.isArray(qRaw) ? qRaw[0] || '' : qRaw || '';
  const zipHint = Array.isArray(zipRaw) ? zipRaw[0] || '' : zipRaw || '';

  const forwarded = req.headers?.['x-forwarded-for'];
  const clientIp =
    (Array.isArray(forwarded) ? forwarded[0] : forwarded)?.split(',')[0]?.trim() ||
    req.socket?.remoteAddress ||
    'unknown';

  const result = await executeAddressSuggest({ query, zipHint, clientIp });
  if (result.status === 200) {
    res.setHeader('Cache-Control', 'public, max-age=300');
  }
  res.status(result.status).json(result.body);
}
