export type TravelZoneId = 'zone-1' | 'zone-2' | 'zone-3';

export interface TravelZoneConfig {
  id: TravelZoneId;
  tierNumber: 1 | 2 | 3;
  name: string;
  shortName: string;
  badgeLabel: string;
  feeLabel: string;
  /** Flat travel fee in USD, or null when a custom flat quote is required. */
  flatFee: number | null;
  isCustomQuote: boolean;
  /** Exact line item shown on customer estimates. */
  estimateLineText: string;
  cities: readonly string[];
  extraCitiesNote?: string;
}

export const ZONE_1_CITIES = [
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
] as const;

export const ZONE_2_CITIES = [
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
] as const;

export const ZONE_3_EXAMPLE_CITIES = [
  'Park City',
  'Tooele',
  'Pleasant Grove',
  'Orem',
  'Provo',
  'Ogden',
] as const;

export const TRAVEL_ZONES: readonly TravelZoneConfig[] = [
  {
    id: 'zone-1',
    tierNumber: 1,
    name: 'Zone 1 — Core Valley Service Area',
    shortName: 'Zone 1 · Core Valley',
    badgeLabel: '$0 Included',
    feeLabel: '$0 Extra Travel Fee — Included in Package',
    flatFee: 0,
    isCustomQuote: false,
    estimateLineText: 'Mobile Travel: Included ($0)',
    cities: ZONE_1_CITIES,
  },
  {
    id: 'zone-2',
    tierNumber: 2,
    name: 'Zone 2 — Extended Valley Area',
    shortName: 'Zone 2 · Extended Valley',
    badgeLabel: '+$20 Flat Fee',
    feeLabel: '+$20 Flat Extended Travel Fee',
    flatFee: 20,
    isCustomQuote: false,
    estimateLineText: 'Extended Area Flat Travel Fee: +$20',
    cities: ZONE_2_CITIES,
  },
  {
    id: 'zone-3',
    tierNumber: 3,
    name: 'Zone 3 — Out-of-Area / Custom Dispatch',
    shortName: 'Zone 3 · Out-of-Area',
    badgeLabel: 'Custom Flat Quote',
    feeLabel: 'Custom Flat Quote — Reviewed Before Confirming',
    flatFee: null,
    isCustomQuote: true,
    estimateLineText:
      'Out-of-Area Travel: Custom Flat Quote (Sent for your approval before locking slot)',
    cities: ZONE_3_EXAMPLE_CITIES,
    extraCitiesNote: 'Or any city not listed in Zones 1–2.',
  },
] as const;

export const siteConfig = {
  businessName: 'Skip The Shop L.L.C.',
  baseCity: 'Herriman, UT',
  baseZip: '84096',
  packages: {
    basicLaborPrice: 35,
    fullServiceLaborPrice: 50,
  },
  ownerTravelFeePresets: [
    { label: '$0 (Zone 1 Included)', amount: 0, zoneId: 'zone-1' as TravelZoneId },
    { label: '$20 (Zone 2 Flat)', amount: 20, zoneId: 'zone-2' as TravelZoneId },
  ],
  travelZones: TRAVEL_ZONES,
} as const;

export const OTHER_ZONE_3_OPTION = '__other_zone_3__' as const;

export interface UtahZipZoneEntry {
  city: string;
  zoneId: TravelZoneId;
  sharedZip?: boolean;
}

/**
 * Clean Utah ZIP-to-City lookup table mapped strictly to the three Flat Service Zones.
 * Shared ZIP codes still prefer an explicit city name when provided.
 */
export const UTAH_ZIP_TO_CITY: Record<string, UtahZipZoneEntry> = {
  // Zone 1 — Core Valley ($0 Included)
  '84096': { city: 'Herriman', zoneId: 'zone-1' },
  '84065': { city: 'Riverton', zoneId: 'zone-1', sharedZip: true }, // Riverton & Bluffdale (both Zone 1)
  '84009': { city: 'South Jordan', zoneId: 'zone-1' },
  '84095': { city: 'South Jordan', zoneId: 'zone-1' },
  '84020': { city: 'Draper', zoneId: 'zone-1' },
  '84081': { city: 'West Jordan', zoneId: 'zone-1' },
  '84084': { city: 'West Jordan', zoneId: 'zone-1' },
  '84088': { city: 'West Jordan', zoneId: 'zone-1' },
  '84070': { city: 'Sandy', zoneId: 'zone-1' },
  '84090': { city: 'Sandy', zoneId: 'zone-1' },
  '84092': { city: 'Sandy', zoneId: 'zone-1' },
  '84093': { city: 'Sandy', zoneId: 'zone-1' },
  '84094': { city: 'Sandy', zoneId: 'zone-1' },
  '84047': { city: 'Midvale', zoneId: 'zone-1' },
  '84006': { city: 'Copperton', zoneId: 'zone-1' },
  '84043': { city: 'Lehi', zoneId: 'zone-1' },

  // Zone 2 — Extended Valley (+$20 Flat)
  '84119': { city: 'West Valley City', zoneId: 'zone-2' },
  '84120': { city: 'West Valley City', zoneId: 'zone-2' },
  '84128': { city: 'West Valley City', zoneId: 'zone-2' },
  '84123': { city: 'Taylorsville', zoneId: 'zone-2' },
  '84129': { city: 'Taylorsville', zoneId: 'zone-2' },
  '84107': { city: 'Murray', zoneId: 'zone-2' },
  '84106': { city: 'Millcreek', zoneId: 'zone-2' },
  '84109': { city: 'Millcreek', zoneId: 'zone-2' },
  '84124': { city: 'Holladay', zoneId: 'zone-2', sharedZip: true }, // Holladay & Millcreek (both Zone 2)
  '84121': { city: 'Cottonwood Heights', zoneId: 'zone-2' },
  '84117': { city: 'Holladay', zoneId: 'zone-2' },
  '84101': { city: 'Salt Lake City', zoneId: 'zone-2' },
  '84102': { city: 'Salt Lake City', zoneId: 'zone-2' },
  '84103': { city: 'Salt Lake City', zoneId: 'zone-2' },
  '84104': { city: 'Salt Lake City', zoneId: 'zone-2' },
  '84105': { city: 'Salt Lake City', zoneId: 'zone-2' },
  '84108': { city: 'Salt Lake City', zoneId: 'zone-2' },
  '84111': { city: 'Salt Lake City', zoneId: 'zone-2' },
  '84112': { city: 'Salt Lake City', zoneId: 'zone-2' },
  '84113': { city: 'Salt Lake City', zoneId: 'zone-2' },
  '84115': { city: 'Salt Lake City', zoneId: 'zone-2' },
  '84116': { city: 'Salt Lake City', zoneId: 'zone-2' },
  '84045': { city: 'Saratoga Springs', zoneId: 'zone-2' },
  '84005': { city: 'Eagle Mountain', zoneId: 'zone-2' },
  '84003': { city: 'American Fork', zoneId: 'zone-2', sharedZip: true }, // American Fork & Highland (both Zone 2)
  '84004': { city: 'Alpine', zoneId: 'zone-2' },

  // Zone 3 — Out-of-Area / Custom Dispatch
  '84060': { city: 'Park City', zoneId: 'zone-3' },
  '84098': { city: 'Park City', zoneId: 'zone-3' },
  '84074': { city: 'Tooele', zoneId: 'zone-3', sharedZip: true },
  '84062': { city: 'Pleasant Grove', zoneId: 'zone-3', sharedZip: true },
  '84057': { city: 'Orem', zoneId: 'zone-3' },
  '84058': { city: 'Orem', zoneId: 'zone-3' },
  '84601': { city: 'Provo', zoneId: 'zone-3' },
  '84604': { city: 'Provo', zoneId: 'zone-3' },
  '84606': { city: 'Provo', zoneId: 'zone-3' },
  '84401': { city: 'Ogden', zoneId: 'zone-3' },
  '84403': { city: 'Ogden', zoneId: 'zone-3' },
  '84404': { city: 'Ogden', zoneId: 'zone-3' },
  '84405': { city: 'Ogden', zoneId: 'zone-3' },
  '84118': { city: 'Kearns', zoneId: 'zone-3' },
  '84044': { city: 'Magna', zoneId: 'zone-3' },
  '84059': { city: 'Vineyard', zoneId: 'zone-3' },
  '84042': { city: 'Lindon', zoneId: 'zone-3' },
  '84054': { city: 'North Salt Lake', zoneId: 'zone-3' },
  '84087': { city: 'Woods Cross', zoneId: 'zone-3' },
  '84010': { city: 'Bountiful', zoneId: 'zone-3' },
  '84014': { city: 'Centerville', zoneId: 'zone-3' },
  '84025': { city: 'Farmington', zoneId: 'zone-3' },
  '84037': { city: 'Kaysville', zoneId: 'zone-3' },
  '84041': { city: 'Layton', zoneId: 'zone-3' },
  '84029': { city: 'Grantsville', zoneId: 'zone-3' },
  '84032': { city: 'Heber City', zoneId: 'zone-3' },
  '84663': { city: 'Springville', zoneId: 'zone-3' },
  '84660': { city: 'Spanish Fork', zoneId: 'zone-3' },
  '84651': { city: 'Payson', zoneId: 'zone-3' },
  '84770': { city: 'St. George', zoneId: 'zone-3' },
};

/**
 * Common neighborhood / abbreviation aliases mapped to their canonical city.
 */
export const CITY_ALIASES: Record<string, { city: string; zoneId: TravelZoneId }> = {
  daybreak: { city: 'South Jordan', zoneId: 'zone-1' },
  'bingham canyon': { city: 'Copperton', zoneId: 'zone-1' },
  'white city': { city: 'Sandy', zoneId: 'zone-1' },
  'silicon slopes': { city: 'Lehi', zoneId: 'zone-1' },
  'west valley': { city: 'West Valley City', zoneId: 'zone-2' },
  wvc: { city: 'West Valley City', zoneId: 'zone-2' },
  slc: { city: 'Salt Lake City', zoneId: 'zone-2' },
  'sugar house': { city: 'Millcreek', zoneId: 'zone-2' },
  sugarhouse: { city: 'Millcreek', zoneId: 'zone-2' },
  snyderville: { city: 'Park City', zoneId: 'zone-3' },
  'kimball junction': { city: 'Park City', zoneId: 'zone-3' },
  'stansbury park': { city: 'Tooele', zoneId: 'zone-3' },
  stansbury: { city: 'Tooele', zoneId: 'zone-3' },
};

const KNOWN_CITY_PATTERNS: Array<{ pattern: string; city: string; zoneId: TravelZoneId }> = (() => {
  const entries: Array<{ pattern: string; city: string; zoneId: TravelZoneId }> = [];
  for (const zone of TRAVEL_ZONES) {
    for (const city of zone.cities) {
      entries.push({ pattern: city.toLowerCase(), city, zoneId: zone.id });
    }
  }
  for (const [alias, target] of Object.entries(CITY_ALIASES)) {
    entries.push({ pattern: alias.toLowerCase(), city: target.city, zoneId: target.zoneId });
  }
  // Match longest city name first so "South Jordan" wins over shorter substrings, etc.
  entries.sort((a, b) => b.pattern.length - a.pattern.length);
  return entries;
})();

export function getTravelZoneById(zoneId: TravelZoneId | null | undefined): TravelZoneConfig | null {
  if (!zoneId) return null;
  return TRAVEL_ZONES.find((z) => z.id === zoneId) || null;
}

export interface TravelZoneMatch {
  zone: TravelZoneConfig;
  zoneId: TravelZoneId;
  matchedCity: string;
  matchedLabel: string;
  matchedBy: 'selector' | 'city' | 'zip' | 'fallback-other';
}

function findKnownCityInText(rawText: string): { city: string; zoneId: TravelZoneId } | null {
  const text = String(rawText || '').trim().toLowerCase();
  if (!text) return null;
  for (const entry of KNOWN_CITY_PATTERNS) {
    const escaped = entry.pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`\\b${escaped}\\b`, 'i');
    if (regex.test(text)) {
      return { city: entry.city, zoneId: entry.zoneId };
    }
  }
  return null;
}

function extractTrailingZip(rawText: string): string {
  const text = String(rawText || '').trim();
  if (!text) return '';
  const zipRegex = /\b(\d{5})(?:-\d{4})?\b/g;
  let match: RegExpExecArray | null;
  const matches: Array<{ zip: string; index: number }> = [];
  while ((match = zipRegex.exec(text)) !== null) {
    matches.push({ zip: match[1], index: match.index });
  }
  if (matches.length === 0) return '';
  const last = matches[matches.length - 1];
  const isOnlyZip = /^\d{5}(?:-\d{4})?$/.test(text);
  // Avoid mistaking 5-digit Utah grid street numbers (e.g. "13400 S 5600 W") for a ZIP code
  if (isOnlyZip || last.index > 0) {
    const afterChar = text.slice(last.index + last.zip.length).trim();
    if (!/^[NESW]\b/i.test(afterChar)) {
      return last.zip;
    }
  }
  return '';
}

function cleanFallbackCityName(raw: string): string {
  return String(raw || '')
    .replace(/\b(ut|utah)\b/gi, '')
    .replace(/\b\d{5}(?:-\d{4})?\b/g, '')
    .replace(/,/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Matches a customer's city, ZIP code, full address, or explicit selector choice to one of
 * the three Flat Service Zones defined in `siteConfig.travelZones`.
 */
export function matchTravelZone(input: {
  address?: string;
  city?: string;
  zipCode?: string;
  selectedZoneOption?: string;
}): TravelZoneMatch | null {
  const selected = String(input.selectedZoneOption || '').trim();
  const explicitCity = String(input.city || '').trim();
  const cleanZip = String(input.zipCode || '')
    .replace(/\D/g, '')
    .slice(0, 5);
  const address = String(input.address || '').trim();

  // 1. Explicit customer selection from the City / Service Zone dropdown
  if (selected) {
    if (selected === OTHER_ZONE_3_OPTION) {
      const zone = getTravelZoneById('zone-3')!;
      const fallbackCity = cleanFallbackCityName(explicitCity) || 'Other City';
      return {
        zone,
        zoneId: 'zone-3',
        matchedCity: fallbackCity,
        matchedLabel: `${fallbackCity} (Zone 3 — Out-of-Area)`,
        matchedBy: 'selector',
      };
    }
    const selMatch = findKnownCityInText(selected);
    if (selMatch) {
      const zone = getTravelZoneById(selMatch.zoneId)!;
      return {
        zone,
        zoneId: zone.id,
        matchedCity: selMatch.city,
        matchedLabel: `${selMatch.city}, UT`,
        matchedBy: 'selector',
      };
    }
  }

  // 2. Explicit city field (if typed or provided by autocomplete)
  if (explicitCity) {
    const knownCity = findKnownCityInText(explicitCity);
    if (knownCity) {
      const zone = getTravelZoneById(knownCity.zoneId)!;
      return {
        zone,
        zoneId: zone.id,
        matchedCity: knownCity.city,
        matchedLabel: cleanZip ? `${knownCity.city}, UT ${cleanZip}` : `${knownCity.city}, UT`,
        matchedBy: 'city',
      };
    }
  }

  // 3. Explicit known city name inside the full address string
  const addressCity = findKnownCityInText(address);
  if (addressCity) {
    const zone = getTravelZoneById(addressCity.zoneId)!;
    const effectiveZip = cleanZip || extractTrailingZip(address);
    return {
      zone,
      zoneId: zone.id,
      matchedCity: addressCity.city,
      matchedLabel: effectiveZip
        ? `${addressCity.city}, UT ${effectiveZip}`
        : `${addressCity.city}, UT`,
      matchedBy: 'city',
    };
  }

  // 4. 5-digit ZIP code lookup (from dedicated ZIP input or trailing ZIP in address)
  const zip = cleanZip.length === 5 ? cleanZip : extractTrailingZip(address);
  if (zip.length === 5) {
    const zipEntry = UTAH_ZIP_TO_CITY[zip];
    if (zipEntry) {
      const zone = getTravelZoneById(zipEntry.zoneId)!;
      return {
        zone,
        zoneId: zone.id,
        matchedCity: zipEntry.city,
        matchedLabel: `${zipEntry.city}, UT ${zip}`,
        matchedBy: 'zip',
      };
    }
    // Any valid 5-digit ZIP outside our Zone 1–2 ZIP table routes to Zone 3 (Custom Flat Quote)
    const zone = getTravelZoneById('zone-3')!;
    const labelCity = cleanFallbackCityName(explicitCity);
    return {
      zone,
      zoneId: 'zone-3',
      matchedCity: labelCity || `ZIP ${zip}`,
      matchedLabel: labelCity ? `${labelCity} ${zip}` : `ZIP ${zip} (Out-of-Area)`,
      matchedBy: 'zip',
    };
  }

  // 5. Unlisted city name provided explicitly (or non-street city query on Service Area checker)
  if (explicitCity) {
    const cleaned = cleanFallbackCityName(explicitCity);
    if (cleaned.length >= 2) {
      const zone = getTravelZoneById('zone-3')!;
      return {
        zone,
        zoneId: 'zone-3',
        matchedCity: cleaned,
        matchedLabel: `${cleaned} (Out-of-Area)`,
        matchedBy: 'fallback-other',
      };
    }
  }

  // 6. Comma-separated city in address or standalone city text (without street digits)
  if (address) {
    const parts = address
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length >= 2) {
      // e.g. "123 Main St, Bountiful, UT" or "Bountiful, UT"
      const candidate =
        parts.length >= 3
          ? parts[parts.length - 2]
          : /^(ut|utah|[a-z]{2})$/i.test(parts[1]) && !/^\d/.test(parts[0])
            ? parts[0]
            : parts[1];
      const cleaned = cleanFallbackCityName(candidate);
      if (cleaned.length >= 2 && !/^\d+$/.test(cleaned)) {
        const zone = getTravelZoneById('zone-3')!;
        return {
          zone,
          zoneId: 'zone-3',
          matchedCity: cleaned,
          matchedLabel: `${cleaned} (Out-of-Area)`,
          matchedBy: 'fallback-other',
        };
      }
    } else if (!/\d/.test(address) && address.length >= 3) {
      const cleaned = cleanFallbackCityName(address);
      if (cleaned.length >= 3) {
        const zone = getTravelZoneById('zone-3')!;
        return {
          zone,
          zoneId: 'zone-3',
          matchedCity: cleaned,
          matchedLabel: `${cleaned} (Out-of-Area)`,
          matchedBy: 'fallback-other',
        };
      }
    }
  }

  return null;
}

export const ALL_CITY_SELECTOR_GROUPS = [
  {
    zoneId: 'zone-1' as TravelZoneId,
    label: 'Zone 1 — Core Valley ($0 Included)',
    cities: ZONE_1_CITIES,
  },
  {
    zoneId: 'zone-2' as TravelZoneId,
    label: 'Zone 2 — Extended Valley (+$20 Flat)',
    cities: ZONE_2_CITIES,
  },
  {
    zoneId: 'zone-3' as TravelZoneId,
    label: 'Zone 3 — Out-of-Area (Custom Flat Quote)',
    cities: ZONE_3_EXAMPLE_CITIES,
  },
] as const;
