import type {
  Appointment,
  AppointmentStatus,
  BookedSlot,
  BookingFormDraft,
  DecodedVinSpecs,
  PackageName,
  PartBrandPreferenceSelections,
  PartSupplySource,
  QuoteLineItems,
  SmartSuggestion,
} from '../types/booking';
import {
  BLUEPRINT_LIMITS,
  DEFAULT_BRAND_PREFERENCE,
  HOURLY_TIME_FRAMES,
  INVOICE_AIR_FILTER_BRAND_OPTIONS,
  INVOICE_OIL_BRAND_OPTIONS,
  INVOICE_OIL_FILTER_BRAND_OPTIONS,
  INVOICE_WIPER_BLADE_BRAND_OPTIONS,
  LOCKED_SLOT_STATUSES,
  OIL_TYPES,
  OTHER_BRAND_OPTION,
  OTHER_VEHICLE_MAKE,
  PARTS_OPTIONS,
  SERVICE_PACKAGES,
  US_VEHICLE_MAKES,
  ZERO_LABOR_ADDONS,
} from './constants';
import {
  getTravelInvoiceRowParts,
  resolveAppointmentTravelFields,
} from './travelFeeLogic';
import { composeServiceAddress, splitServiceAddress } from './serviceRadius';
import type { TravelZoneId } from '../config/siteConfig';

export function normalizePhone(phone: string): string {
  return String(phone || '').replace(/\D/g, '');
}

export function sanitizeVin(raw: string): string {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-HJ-NPR-Z0-9]/g, '')
    .slice(0, 17);
}

/**
 * Validates that a VIN is a complete 17-character identifier using only legal VIN characters
 * (excludes I, O, and Q). Ignores surrounding whitespace and hyphens.
 */
export function isValidVin(raw: string): boolean {
  const compact = String(raw ?? '')
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, '');
  return /^[A-HJ-NPR-Z0-9]{17}$/.test(compact);
}

const VEHICLE_MAKE_ALIAS_MAP: Record<string, string> = {
  chevy: 'Chevrolet',
  vw: 'Volkswagen',
  mercedes: 'Mercedes-Benz',
  'mercedes benz': 'Mercedes-Benz',
  'mercedes-benz': 'Mercedes-Benz',
  landrover: 'Land Rover',
  'land rover': 'Land Rover',
  alfaromeo: 'Alfa Romeo',
  'alfa romeo': 'Alfa Romeo',
  astonmartin: 'Aston Martin',
  'aston martin': 'Aston Martin',
  rollsroyce: 'Rolls-Royce',
  'rolls royce': 'Rolls-Royce',
  'rolls-royce': 'Rolls-Royce',
  'ram trucks': 'Ram',
  'am general': 'Hummer',
  'mini cooper': 'MINI',
};

const CANONICAL_VEHICLE_MAKE_BY_LOWER = new Map<string, string>(
  US_VEHICLE_MAKES.filter((m) => m !== OTHER_VEHICLE_MAKE).map((m) => [m.toLowerCase(), m])
);

/**
 * Matches a raw make string (including NHTSA uppercase strings or common abbreviations)
 * to its canonical entry in US_VEHICLE_MAKES, or returns null if unlisted.
 */
export function findCanonicalVehicleMake(rawMake: string): string | null {
  const trimmed = String(rawMake ?? '').trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();
  if (lower === OTHER_VEHICLE_MAKE.toLowerCase()) return null;
  const direct = CANONICAL_VEHICLE_MAKE_BY_LOWER.get(lower);
  if (direct) return direct;
  const aliased = VEHICLE_MAKE_ALIAS_MAP[lower];
  if (aliased) return aliased;
  return null;
}

/**
 * Maps a stored make string into the dropdown selection + optional custom make text
 * for the US Make selector with "Other" specify support.
 */
export function resolveMakeDropdownState(rawMake: string): {
  selectValue: string;
  customMake: string;
} {
  const trimmed = String(rawMake ?? '').trim();
  if (!trimmed) {
    return { selectValue: '', customMake: '' };
  }
  if (trimmed.toLowerCase() === OTHER_VEHICLE_MAKE.toLowerCase()) {
    return { selectValue: OTHER_VEHICLE_MAKE, customMake: '' };
  }
  const canonical = findCanonicalVehicleMake(trimmed);
  if (canonical) {
    return { selectValue: canonical, customMake: '' };
  }
  return { selectValue: OTHER_VEHICLE_MAKE, customMake: trimmed };
}

/**
 * Resolves the effective make string from a dropdown selection and custom "Other" input.
 * Returns empty string if "Other" is selected without a custom value.
 */
export function resolveEffectiveVehicleMake(selectedMake: string, customMake: string): string {
  const sel = String(selectedMake ?? '').trim();
  if (!sel) return '';
  if (sel.toLowerCase() === OTHER_VEHICLE_MAKE.toLowerCase()) {
    return String(customMake ?? '').trim();
  }
  return findCanonicalVehicleMake(sel) ?? sel;
}

export function parseMileageValue(raw: string | number): number {
  const digits = String(raw ?? '').replace(/[^\d]/g, '');
  if (!digits) return 0;
  const num = parseInt(digits, 10);
  if (Number.isNaN(num)) return 0;
  return Math.min(num, BLUEPRINT_LIMITS.maxMileage);
}

export function formatNumberWithCommas(num: number | string): string {
  if (num === '' || num === null || num === undefined) return '';
  const n = Number(num);
  if (Number.isNaN(n)) return '';
  return n.toLocaleString('en-US');
}

export function formatCurrency(val: number | string | null | undefined): string {
  const num = typeof val === 'number' ? val : parseFloat(String(val ?? ''));
  return Number.isNaN(num) ? '0.00' : num.toFixed(2);
}

export function formatRelativeTime(ts: number | null | undefined): string {
  if (!ts) return 'Just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 45) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return new Date(ts).toLocaleDateString();
}

export function toTitleCase(str: string): string {
  if (!str) return '';
  const upperKeep = ['BMW', 'GMC', 'RAM', 'MINI', 'SUV', 'AWD', '4WD', 'FWD', 'RWD', 'USA'];
  return String(str)
    .split(/\s+/)
    .map((word) => {
      const clean = word.toUpperCase();
      if (upperKeep.includes(clean)) return clean;
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(' ');
}

export function generateConfirmationCode(): string {
  const num = Math.floor(1000 + Math.random() * 9000);
  return `STS-${num}`;
}

export function getTodayDateString(): string {
  return new Date().toISOString().split('T')[0];
}

export function getDefaultTomorrowDate(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d.toISOString().split('T')[0];
}

export function normalizeStatus(rawStatus: string | undefined): AppointmentStatus {
  if (rawStatus === 'Quote Sent') return 'Quoted';
  const valid: AppointmentStatus[] = [
    'Estimate Requested',
    'Quoted',
    'Confirmed',
    'En Route',
    'Completed',
    'Quote Declined',
    'Cancelled',
  ];
  return valid.includes(rawStatus as AppointmentStatus)
    ? (rawStatus as AppointmentStatus)
    : 'Estimate Requested';
}

export function buildSlotId(date: string, timeFrame: string): string {
  const cleanSlot = timeFrame.replace(/[:\s]+/g, '-');
  return `${date}_${cleanSlot}`;
}

export function formatEngineFromNHTSA(res: Record<string, string | undefined>): string {
  const parts: string[] = [];
  if (res.DisplacementL) {
    const disp = parseFloat(res.DisplacementL);
    parts.push(!Number.isNaN(disp) ? `${disp.toFixed(1)}L` : `${res.DisplacementL}L`);
  }
  const cyl = (res.EngineCylinders || '').trim();
  const cfg = (res.EngineConfiguration || '').trim().toLowerCase();
  if (cyl) {
    if (cfg.includes('v-shaped') || cfg === 'v') parts.push(`V${cyl}`);
    else if (cfg.includes('in-line') || cfg.includes('inline')) parts.push(`I${cyl}`);
    else if (cfg.includes('horizontally opposed') || cfg.includes('flat')) parts.push(`H${cyl}`);
    else parts.push(`${cyl}-Cyl`);
  }
  if (res.Turbo && res.Turbo.toLowerCase().includes('yes')) parts.push('Turbo');
  const fuel = (res.FuelTypePrimary || '').trim();
  if (fuel) {
    if (fuel.toLowerCase().includes('diesel')) parts.push('Diesel');
    else if (fuel.toLowerCase().includes('gasoline')) parts.push('Gasoline');
    else parts.push(fuel);
  }
  return parts.join(' ').trim();
}

export function getBookedSlotsForDate(
  dateStr: string,
  appointments: Appointment[],
  publicBookedSlots: BookedSlot[] = [],
  excludeAppointmentId?: string | null
): Set<string> {
  const booked = new Set<string>();
  if (!dateStr) return booked;

  for (const slot of publicBookedSlots) {
    if (excludeAppointmentId && slot.appointmentId === excludeAppointmentId) continue;
    if (slot.date === dateStr && slot.timeFrame && LOCKED_SLOT_STATUSES.has(slot.status)) {
      booked.add(slot.timeFrame);
    }
  }

  for (const appt of appointments) {
    if (excludeAppointmentId && appt.id === excludeAppointmentId) continue;
    const normStatus = normalizeStatus(appt.status);
    if (appt.date === dateStr && appt.timeFrame && LOCKED_SLOT_STATUSES.has(normStatus)) {
      booked.add(appt.timeFrame);
    }
  }

  return booked;
}

export function getAvailableSlotsForDate(
  dateStr: string,
  appointments: Appointment[],
  publicBookedSlots: BookedSlot[] = [],
  excludeAppointmentId?: string | null
): string[] {
  const booked = getBookedSlotsForDate(
    dateStr,
    appointments,
    publicBookedSlots,
    excludeAppointmentId
  );
  return HOURLY_TIME_FRAMES.filter((slot) => !booked.has(slot));
}

export function isMechanicProvidingParts(partsOption: string): boolean {
  return !String(partsOption || '').toLowerCase().includes('providing my own');
}

export function resolveAddonSupply(
  supply: PartSupplySource | undefined,
  partsOption: string
): PartSupplySource {
  if (supply === 'mechanic' || supply === 'customer') return supply;
  return isMechanicProvidingParts(partsOption) ? 'mechanic' : 'customer';
}

export function formatPartBrandPreferences(params: {
  partsOption: string;
  airFilterSelected: boolean;
  wipersSelected: boolean;
  airFilterSupply?: PartSupplySource;
  wiperSupply?: PartSupplySource;
  selections: PartBrandPreferenceSelections;
}): string {
  const mechanicOilAndFilter = isMechanicProvidingParts(params.partsOption);
  const mechanicAirFilter =
    params.airFilterSelected &&
    resolveAddonSupply(params.airFilterSupply, params.partsOption) === 'mechanic';
  const mechanicWipers =
    params.wipersSelected &&
    resolveAddonSupply(params.wiperSupply, params.partsOption) === 'mechanic';

  if (!mechanicOilAndFilter && !mechanicAirFilter && !mechanicWipers) {
    return '';
  }

  const parts: string[] = [];
  if (params.selections.preferOem) {
    parts.push('OEM Parts Preferred');
  }

  if (mechanicOilAndFilter) {
    const oil = params.selections.oilBrand.trim();
    if (oil && oil !== DEFAULT_BRAND_PREFERENCE) {
      parts.push(`Oil: ${oil}`);
    }

    const oilFilter = params.selections.oilFilterBrand.trim();
    if (oilFilter && oilFilter !== DEFAULT_BRAND_PREFERENCE) {
      parts.push(`Oil Filter: ${oilFilter}`);
    }
  }

  if (mechanicAirFilter) {
    const airFilter = params.selections.airFilterBrand.trim();
    if (airFilter && airFilter !== DEFAULT_BRAND_PREFERENCE) {
      parts.push(`Air Filter: ${airFilter}`);
    }
  }

  if (mechanicWipers) {
    const wipers = params.selections.wiperBrand.trim();
    if (wipers && wipers !== DEFAULT_BRAND_PREFERENCE) {
      parts.push(`Wipers: ${wipers}`);
    }
  }

  if (parts.length === 0) return '';
  return parts.join(' · ').slice(0, BLUEPRINT_LIMITS.partBrandPreferencesMax);
}

export function calculateEstimateSummary(params: {
  packageType: PackageName;
  partsOption: string;
  selectedAddons: string[];
  airFilterSupply?: PartSupplySource;
  wiperSupply?: PartSupplySource;
}) {
  const pkg = SERVICE_PACKAGES[params.packageType] || SERVICE_PACKAGES['Full Service Package'];
  const laborFormatted = `$${pkg.laborPrice.toFixed(2)}`;
  const isOilCustomerSupplied = !isMechanicProvidingParts(params.partsOption);
  const airFilterVal = ZERO_LABOR_ADDONS[0].value;
  const wiperVal = ZERO_LABOR_ADDONS[1].value;
  const airFilterSelected = params.selectedAddons.includes(airFilterVal);
  const wipersSelected = params.selectedAddons.includes(wiperVal);

  const mechanicQuotedAddons: string[] = [];
  if (
    airFilterSelected &&
    resolveAddonSupply(params.airFilterSupply, params.partsOption) === 'mechanic'
  ) {
    mechanicQuotedAddons.push('Air Filter');
  }
  if (
    wipersSelected &&
    resolveAddonSupply(params.wiperSupply, params.partsOption) === 'mechanic'
  ) {
    mechanicQuotedAddons.push('Wiper Blades');
  }

  let partsBadge: string;
  let partsNote: string;

  if (!isOilCustomerSupplied) {
    partsBadge = 'Quoted after review';
    partsNote = 'Itemized oil & parts quote sent for your approval before confirming';
  } else if (mechanicQuotedAddons.length > 0) {
    partsBadge = `${mechanicQuotedAddons.join(' & ')} quoted`;
    partsNote = `Providing your own oil & filter — we'll quote ${mechanicQuotedAddons.join(' & ').toLowerCase()} for approval before confirming`;
  } else {
    partsBadge = '$0.00 Customer-Supplied';
    partsNote = 'Providing your own parts — paying flat Labor/Travel only ($0.00 add-on labor)';
  }

  const addonsText = params.selectedAddons.length
    ? `${pkg.perks} · Selected: ${params.selectedAddons.length} FREE-labor add-on(s)`
    : pkg.perks;

  return {
    pkgName: params.packageType,
    laborPrice: pkg.laborPrice,
    priceNumberText: laborFormatted,
    labelText: pkg.label,
    partsBadge,
    partsNote,
    addonsText,
  };
}

export function resolveInvoiceBrand(brand: string, customBrand?: string): string {
  const b = String(brand || '').trim();
  if (b === OTHER_BRAND_OPTION) {
    return String(customBrand || '').trim() || 'Other Brand';
  }
  return b || 'Mechanic Choice';
}

function matchPreferredBrand(
  prefsText: string | undefined,
  prefix: string,
  allowedOptions: readonly string[]
): { brand: string; customBrand: string } {
  const defaultBrand = allowedOptions[0] || '';
  if (!prefsText) return { brand: defaultBrand, customBrand: '' };
  const segments = prefsText.split('·').map((s) => s.trim());
  const match = segments.find((seg) => seg.toLowerCase().startsWith(`${prefix.toLowerCase()}:`));
  if (!match) return { brand: defaultBrand, customBrand: '' };
  const val = match.slice(prefix.length + 1).trim();
  if (!val) return { brand: defaultBrand, customBrand: '' };
  const exact = allowedOptions.find((opt) => opt.toLowerCase() === val.toLowerCase());
  if (exact) return { brand: exact, customBrand: '' };
  return { brand: OTHER_BRAND_OPTION, customBrand: val.slice(0, 60) };
}

export function createDefaultQuoteLineItems(appt: Appointment): QuoteLineItems {
  if (appt.quoteLineItems) {
    const sanitized = sanitizeQuoteLineItems(appt.quoteLineItems);
    if (sanitized) return sanitized;
  }

  const mechanicOil = isMechanicProvidingParts(appt.partsOption);
  const airSelected = appt.addons.includes(ZERO_LABOR_ADDONS[0].value);
  const wipersSelected = appt.addons.includes(ZERO_LABOR_ADDONS[1].value);
  const mechanicAir =
    airSelected && resolveAddonSupply(appt.airFilterSupply, appt.partsOption) === 'mechanic';
  const mechanicWipers =
    wipersSelected && resolveAddonSupply(appt.wiperSupply, appt.partsOption) === 'mechanic';

  const oilPref = matchPreferredBrand(appt.partBrandPreferences, 'Oil', INVOICE_OIL_BRAND_OPTIONS);
  const oilFilterPref = matchPreferredBrand(
    appt.partBrandPreferences,
    'Oil Filter',
    INVOICE_OIL_FILTER_BRAND_OPTIONS
  );
  const airFilterPref = matchPreferredBrand(
    appt.partBrandPreferences,
    'Air Filter',
    INVOICE_AIR_FILTER_BRAND_OPTIONS
  );
  const wiperPref = matchPreferredBrand(
    appt.partBrandPreferences,
    'Wipers',
    INVOICE_WIPER_BLADE_BRAND_OPTIONS
  );

  return {
    oil: {
      included: mechanicOil,
      quarts: '',
      viscosity: '',
      brand: oilPref.brand,
      customBrand: oilPref.customBrand,
      cost: 0,
    },
    oilFilter: {
      included: mechanicOil,
      brand: oilFilterPref.brand,
      customBrand: oilFilterPref.customBrand,
      partNumber: '',
      cost: 0,
    },
    airFilter: {
      included: mechanicAir,
      brand: airFilterPref.brand,
      customBrand: airFilterPref.customBrand,
      partNumber: '',
      cost: 0,
    },
    wiperLeft: {
      included: mechanicWipers,
      size: '',
      brand: wiperPref.brand,
      customBrand: wiperPref.customBrand,
      partNumber: '',
      cost: 0,
    },
    wiperRight: {
      included: mechanicWipers,
      size: '',
      brand: wiperPref.brand,
      customBrand: wiperPref.customBrand,
      partNumber: '',
      cost: 0,
    },
  };
}

function clampMoney(val: unknown, max = 1000): number {
  const num = typeof val === 'number' ? val : parseFloat(String(val ?? ''));
  if (!Number.isFinite(num) || num < 0) return 0;
  return Number(Math.min(num, max).toFixed(2));
}

export function sanitizeQuoteLineItems(
  raw: QuoteLineItems | null | undefined
): QuoteLineItems | null {
  if (!raw || typeof raw !== 'object') return null;

  const oil = raw.oil || ({} as QuoteLineItems['oil']);
  const oilFilter = raw.oilFilter || ({} as QuoteLineItems['oilFilter']);
  const airFilter = raw.airFilter || ({} as QuoteLineItems['airFilter']);
  const wiperLeft = raw.wiperLeft || ({} as QuoteLineItems['wiperLeft']);
  const wiperRight = raw.wiperRight || ({} as QuoteLineItems['wiperRight']);

  return {
    oil: {
      included: Boolean(oil.included),
      quarts: String(oil.quarts ?? '').trim().slice(0, 16),
      viscosity: String(oil.viscosity ?? '').trim().slice(0, 24),
      brand: String(oil.brand ?? INVOICE_OIL_BRAND_OPTIONS[0]).trim().slice(0, 60),
      customBrand: String(oil.customBrand ?? '').trim().slice(0, 60),
      cost: clampMoney(oil.cost, 500),
    },
    oilFilter: {
      included: Boolean(oilFilter.included),
      brand: String(oilFilter.brand ?? INVOICE_OIL_FILTER_BRAND_OPTIONS[0]).trim().slice(0, 60),
      customBrand: String(oilFilter.customBrand ?? '').trim().slice(0, 60),
      partNumber: String(oilFilter.partNumber ?? '').trim().slice(0, 40),
      cost: clampMoney(oilFilter.cost, 300),
    },
    airFilter: {
      included: Boolean(airFilter.included),
      brand: String(airFilter.brand ?? INVOICE_AIR_FILTER_BRAND_OPTIONS[0]).trim().slice(0, 60),
      customBrand: String(airFilter.customBrand ?? '').trim().slice(0, 60),
      partNumber: String(airFilter.partNumber ?? '').trim().slice(0, 40),
      cost: clampMoney(airFilter.cost, 300),
    },
    wiperLeft: {
      included: Boolean(wiperLeft.included),
      size: String(wiperLeft.size ?? '').trim().slice(0, 16),
      brand: String(wiperLeft.brand ?? INVOICE_WIPER_BLADE_BRAND_OPTIONS[0]).trim().slice(0, 60),
      customBrand: String(wiperLeft.customBrand ?? '').trim().slice(0, 60),
      partNumber: String(wiperLeft.partNumber ?? '').trim().slice(0, 40),
      cost: clampMoney(wiperLeft.cost, 200),
    },
    wiperRight: {
      included: Boolean(wiperRight.included),
      size: String(wiperRight.size ?? '').trim().slice(0, 16),
      brand: String(wiperRight.brand ?? INVOICE_WIPER_BLADE_BRAND_OPTIONS[0]).trim().slice(0, 60),
      customBrand: String(wiperRight.customBrand ?? '').trim().slice(0, 60),
      partNumber: String(wiperRight.partNumber ?? '').trim().slice(0, 40),
      cost: clampMoney(wiperRight.cost, 200),
    },
  };
}

export function computeItemizedPartsTotal(items: QuoteLineItems | null | undefined): number {
  if (!items) return 0;
  let sum = 0;
  if (items.oil?.included) sum += clampMoney(items.oil.cost, 500);
  if (items.oilFilter?.included) sum += clampMoney(items.oilFilter.cost, 300);
  if (items.airFilter?.included) sum += clampMoney(items.airFilter.cost, 300);
  if (items.wiperLeft?.included) sum += clampMoney(items.wiperLeft.cost, 200);
  if (items.wiperRight?.included) sum += clampMoney(items.wiperRight.cost, 200);
  return Number(Math.min(2000, sum).toFixed(2));
}

export interface FormattedInvoiceRow {
  id: string;
  label: string;
  detail: string;
  amount: number;
  isCustomerSupplied?: boolean;
  isFreeLabor?: boolean;
  isTravel?: boolean;
  isWaived?: boolean;
  badge?: string;
}

export function buildFormattedInvoiceRows(params: {
  packageType: string;
  laborPrice: number;
  oilType?: string;
  partsOption?: string;
  addons?: string[];
  airFilterSupply?: PartSupplySource;
  wiperSupply?: PartSupplySource;
  partsQuote: number | null;
  quoteLineItems?: QuoteLineItems | null;
  finalTravelFee?: number;
  travelFeeWaived?: boolean;
  zoneId?: TravelZoneId | null;
  isCustomQuote?: boolean;
  includeTravelRow?: boolean;
}): FormattedInvoiceRow[] {
  const rows: FormattedInvoiceRow[] = [
    {
      id: 'labor',
      label: 'Flat-Rate Mobile Labor',
      detail: params.packageType || 'Mobile Oil Change Service',
      amount: clampMoney(params.laborPrice, 500),
    },
  ];

  const items = sanitizeQuoteLineItems(params.quoteLineItems);
  const addons = params.addons || [];
  const airSelected = addons.includes(ZERO_LABOR_ADDONS[0].value);
  const wipersSelected = addons.includes(ZERO_LABOR_ADDONS[1].value);

  if (items) {
    const anyIncluded =
      items.oil.included ||
      items.oilFilter.included ||
      items.airFilter.included ||
      items.wiperLeft.included ||
      items.wiperRight.included;

    if (items.oil.included) {
      const oilBrand = resolveInvoiceBrand(items.oil.brand, items.oil.customBrand);
      const specBits = [
        items.oil.quarts ? `${items.oil.quarts} qt` : '',
        items.oil.viscosity || '',
        oilBrand,
      ].filter(Boolean);
      rows.push({
        id: 'oil',
        label: 'Motor Oil',
        detail: specBits.join(' · ') || params.oilType || 'Engine Motor Oil',
        amount: items.oil.cost,
      });
    } else if (!isMechanicProvidingParts(params.partsOption || '')) {
      rows.push({
        id: 'oil-customer',
        label: 'Motor Oil & Oil Filter',
        detail: 'Customer-Supplied',
        amount: 0,
        isCustomerSupplied: true,
      });
    }

    if (items.oilFilter.included) {
      const filterBrand = resolveInvoiceBrand(items.oilFilter.brand, items.oilFilter.customBrand);
      const detailBits = [
        filterBrand,
        items.oilFilter.partNumber ? `Part #${items.oilFilter.partNumber}` : '',
      ].filter(Boolean);
      rows.push({
        id: 'oil-filter',
        label: 'Oil Filter',
        detail: detailBits.join(' · '),
        amount: items.oilFilter.cost,
      });
    }

    if (items.airFilter.included) {
      const airBrand = resolveInvoiceBrand(items.airFilter.brand, items.airFilter.customBrand);
      const detailBits = [
        airBrand,
        items.airFilter.partNumber ? `Part #${items.airFilter.partNumber}` : '',
        '$0.00 FREE Install Labor',
      ].filter(Boolean);
      rows.push({
        id: 'air-filter',
        label: 'Engine Air Filter',
        detail: detailBits.join(' · '),
        amount: items.airFilter.cost,
      });
    } else if (airSelected) {
      rows.push({
        id: 'air-filter-customer',
        label: 'Engine Air Filter Replacement',
        detail: 'Customer-Supplied Part · $0.00 FREE Install Labor',
        amount: 0,
        isCustomerSupplied: true,
      });
    }

    if (items.wiperLeft.included) {
      const leftBrand = resolveInvoiceBrand(items.wiperLeft.brand, items.wiperLeft.customBrand);
      const sizeStr = items.wiperLeft.size
        ? items.wiperLeft.size.endsWith('"')
          ? items.wiperLeft.size
          : `${items.wiperLeft.size}"`
        : '';
      const detailBits = [
        sizeStr ? `Size ${sizeStr}` : '',
        leftBrand,
        items.wiperLeft.partNumber ? `Part #${items.wiperLeft.partNumber}` : '',
      ].filter(Boolean);
      rows.push({
        id: 'wiper-left',
        label: 'Wiper Blade — Left (Driver Side)',
        detail: detailBits.join(' · ') || 'Driver Side Blade',
        amount: items.wiperLeft.cost,
      });
    }

    if (items.wiperRight.included) {
      const rightBrand = resolveInvoiceBrand(items.wiperRight.brand, items.wiperRight.customBrand);
      const sizeStr = items.wiperRight.size
        ? items.wiperRight.size.endsWith('"')
          ? items.wiperRight.size
          : `${items.wiperRight.size}"`
        : '';
      const detailBits = [
        sizeStr ? `Size ${sizeStr}` : '',
        rightBrand,
        items.wiperRight.partNumber ? `Part #${items.wiperRight.partNumber}` : '',
      ].filter(Boolean);
      rows.push({
        id: 'wiper-right',
        label: 'Wiper Blade — Right (Passenger Side)',
        detail: detailBits.join(' · ') || 'Passenger Side Blade',
        amount: items.wiperRight.cost,
      });
    }

    if (!items.wiperLeft.included && !items.wiperRight.included && wipersSelected) {
      rows.push({
        id: 'wipers-customer',
        label: 'Wiper Blade Replacement',
        detail: 'Customer-Supplied Blades · $0.00 FREE Install Labor',
        amount: 0,
        isCustomerSupplied: true,
      });
    }

    if (!anyIncluded && params.partsQuote !== null && params.partsQuote > 0) {
      rows.push({
        id: 'parts-misc',
        label: 'Oil, Filter & Parts',
        detail: params.partsOption || 'Parts total',
        amount: clampMoney(params.partsQuote, 2000),
      });
    }
  } else {
    rows.push({
      id: 'parts-flat',
      label: 'Oil, Filter & Requested Parts',
      detail: params.partsOption || 'Vehicle-specific parts',
      amount: clampMoney(params.partsQuote ?? 0, 2000),
    });
  }

  if (addons.length > 0) {
    rows.push({
      id: 'addon-labor',
      label: 'Add-On Installation Labor',
      detail: addons.join(', '),
      amount: 0,
      isFreeLabor: true,
    });
  }

  if (params.includeTravelRow !== false) {
    const travelParts = getTravelInvoiceRowParts({
      finalTravelFee: params.finalTravelFee ?? 0,
      travelFeeWaived: Boolean(params.travelFeeWaived),
      zoneId: params.zoneId,
      isCustomQuote: params.isCustomQuote,
    });
    rows.push({
      id: 'mobile-travel',
      label: travelParts.label,
      detail: travelParts.detail,
      amount: travelParts.amount,
      isTravel: true,
      isWaived: Boolean(params.travelFeeWaived && travelParts.amount === 0),
      badge: travelParts.badge,
    });
  }

  return rows;
}

export type RemovableQuoteServiceKey =
  | 'airFilter'
  | 'wiperLeft'
  | 'wiperRight'
  | 'wipersAll';

export function getRemovableServiceKeyForRowId(
  rowId: string
): RemovableQuoteServiceKey | null {
  if (rowId === 'air-filter' || rowId === 'air-filter-customer') return 'airFilter';
  if (rowId === 'wiper-left') return 'wiperLeft';
  if (rowId === 'wiper-right') return 'wiperRight';
  if (rowId === 'wipers-customer') return 'wipersAll';
  return null;
}

export interface CustomerQuoteRemovalResult {
  hasChanges: boolean;
  removedKeys: RemovableQuoteServiceKey[];
  removedLabels: string[];
  removedSavings: number;
  addons: string[];
  airFilterSupply: PartSupplySource | '';
  wiperSupply: PartSupplySource | '';
  quoteLineItems: QuoteLineItems | null;
  partsQuote: number;
  totalQuote: number;
}

/**
 * Applies customer-selected removals of optional add-on services (Engine Air Filter
 * and/or Wiper Blades — Left, Right, or customer-supplied) to a Quoted appointment
 * without altering core oil-change labor, oil/oil-filter pricing, or travel fees.
 */
export function applyCustomerOptionalServiceRemovals(
  appt: Appointment,
  removedKeysInput: Iterable<RemovableQuoteServiceKey>
): CustomerQuoteRemovalResult {
  const requested = new Set<RemovableQuoteServiceKey>(removedKeysInput);
  const travel = resolveAppointmentTravelFields(appt);
  const sanitizedOriginal = sanitizeQuoteLineItems(appt.quoteLineItems);

  const originalParts =
    appt.partsQuote !== null && appt.partsQuote !== undefined
      ? clampMoney(appt.partsQuote, 2000)
      : sanitizedOriginal
        ? computeItemizedPartsTotal(sanitizedOriginal)
        : 0;
  const originalTotal =
    appt.totalQuote !== null && appt.totalQuote !== undefined
      ? clampMoney(appt.totalQuote, 4500)
      : Number((clampMoney(appt.laborPrice, 500) + originalParts + travel.finalTravelFee).toFixed(2));

  const airAddonVal = ZERO_LABOR_ADDONS[0].value;
  const wiperAddonVal = ZERO_LABOR_ADDONS[1].value;

  const nextItems: QuoteLineItems | null = sanitizedOriginal
    ? {
        oil: { ...sanitizedOriginal.oil },
        oilFilter: { ...sanitizedOriginal.oilFilter },
        airFilter: { ...sanitizedOriginal.airFilter },
        wiperLeft: { ...sanitizedOriginal.wiperLeft },
        wiperRight: { ...sanitizedOriginal.wiperRight },
      }
    : null;

  let nextAddons = [...(appt.addons || [])];
  let nextAirSupply: PartSupplySource | '' = appt.airFilterSupply || '';
  let nextWiperSupply: PartSupplySource | '' = appt.wiperSupply || '';
  const appliedRemovedKeys: RemovableQuoteServiceKey[] = [];
  const removedLabels: string[] = [];

  // 1. Engine Air Filter removal
  if (requested.has('airFilter')) {
    const hadAirLine = Boolean(nextItems?.airFilter.included);
    const hadAirAddon = nextAddons.includes(airAddonVal);
    if (hadAirLine || hadAirAddon) {
      if (nextItems) {
        nextItems.airFilter.included = false;
      }
      nextAddons = nextAddons.filter((item) => item !== airAddonVal);
      nextAirSupply = '';
      appliedRemovedKeys.push('airFilter');
      removedLabels.push('Engine Air Filter');
    }
  }

  // 2. Wiper Blade Left (Driver Side) removal
  if (requested.has('wiperLeft') && nextItems?.wiperLeft.included) {
    nextItems.wiperLeft.included = false;
    appliedRemovedKeys.push('wiperLeft');
    removedLabels.push('Wiper Blade — Left (Driver Side)');
  }

  // 3. Wiper Blade Right (Passenger Side) removal
  if (requested.has('wiperRight') && nextItems?.wiperRight.included) {
    nextItems.wiperRight.included = false;
    appliedRemovedKeys.push('wiperRight');
    removedLabels.push('Wiper Blade — Right (Passenger Side)');
  }

  // 4. Customer-supplied / All Wipers removal
  if (requested.has('wipersAll')) {
    const hadAnyWiperLine = Boolean(nextItems?.wiperLeft.included || nextItems?.wiperRight.included);
    const hadWiperAddon = nextAddons.includes(wiperAddonVal);
    if (hadAnyWiperLine || hadWiperAddon) {
      if (nextItems) {
        nextItems.wiperLeft.included = false;
        nextItems.wiperRight.included = false;
      }
      nextAddons = nextAddons.filter((item) => item !== wiperAddonVal);
      nextWiperSupply = '';
      appliedRemovedKeys.push('wipersAll');
      removedLabels.push('Wiper Blade Replacement');
    }
  } else if (
    nextItems &&
    (appliedRemovedKeys.includes('wiperLeft') || appliedRemovedKeys.includes('wiperRight')) &&
    !nextItems.wiperLeft.included &&
    !nextItems.wiperRight.included
  ) {
    // Both mechanic-quoted blades were individually removed -> remove the Wiper add-on too
    nextAddons = nextAddons.filter((item) => item !== wiperAddonVal);
    nextWiperSupply = '';
  }

  if (appliedRemovedKeys.length === 0) {
    return {
      hasChanges: false,
      removedKeys: [],
      removedLabels: [],
      removedSavings: 0,
      addons: appt.addons || [],
      airFilterSupply: appt.airFilterSupply || '',
      wiperSupply: appt.wiperSupply || '',
      quoteLineItems: sanitizedOriginal,
      partsQuote: originalParts,
      totalQuote: originalTotal,
    };
  }

  const nextPartsQuote = nextItems ? computeItemizedPartsTotal(nextItems) : originalParts;
  const partsDelta = Math.max(0, Number((originalParts - nextPartsQuote).toFixed(2)));
  const nextTotalQuote = nextItems
    ? Number(Math.max(0, originalTotal - partsDelta).toFixed(2))
    : originalTotal;
  const removedSavings = Number(Math.max(0, originalTotal - nextTotalQuote).toFixed(2));

  return {
    hasChanges: true,
    removedKeys: appliedRemovedKeys,
    removedLabels,
    removedSavings,
    addons: nextAddons,
    airFilterSupply: nextAirSupply,
    wiperSupply: nextWiperSupply,
    quoteLineItems: nextItems,
    partsQuote: nextPartsQuote,
    totalQuote: nextTotalQuote,
  };
}

export function computeSmartSuggestions(params: {
  mileage: number;
  year: string;
  model: string;
  engine: string;
  packageType: PackageName;
  oilType: string;
  airFilterChecked: boolean;
  wipersChecked: boolean;
  decodedSpecs: DecodedVinSpecs | null;
  currentYear?: number;
}): SmartSuggestion[] {
  const yearVal = parseInt(params.year, 10) || 0;
  const nowYear = params.currentYear ?? new Date().getFullYear();
  const vehicleAge = yearVal >= 1960 ? Math.max(0, nowYear - yearVal) : 0;

  const engineVal = (params.engine || '').toLowerCase();
  const modelVal = (params.model || '').toLowerCase();
  const fuelSpec = (params.decodedSpecs?.fuelType || '').toLowerCase();
  const driveSpec = (params.decodedSpecs?.driveType || '').toLowerCase();
  const bodySpec = (params.decodedSpecs?.bodyClass || '').toLowerCase();

  const isDiesel =
    fuelSpec.includes('diesel') ||
    engineVal.includes('diesel') ||
    engineVal.includes('cummins') ||
    engineVal.includes('duramax') ||
    engineVal.includes('powerstroke');

  const is4wdAwdOrTruckSuv =
    driveSpec.includes('4wd') ||
    driveSpec.includes('4x4') ||
    driveSpec.includes('awd') ||
    driveSpec.includes('all-wheel') ||
    driveSpec.includes('four-wheel') ||
    bodySpec.includes('pickup') ||
    bodySpec.includes('truck') ||
    bodySpec.includes('sport utility') ||
    bodySpec.includes('suv') ||
    modelVal.includes('f-150') ||
    modelVal.includes('2500') ||
    modelVal.includes('3500') ||
    modelVal.includes('4wd') ||
    modelVal.includes('awd');

  const suggestions: SmartSuggestion[] = [];

  if (isDiesel) {
    suggestions.push({
      id: 'diesel-oil',
      badge: 'Diesel Engine',
      badgeTone: 'text-amber-800',
      title: 'Heavy-Duty / Diesel Synthetic Oil',
      desc: 'Your engine specs indicate a diesel powerplant requiring heavy-duty diesel-rated oil & filter.',
      applied: params.oilType === 'Heavy-Duty / Diesel Synthetic',
      appliedLabel: 'Selected',
      actionLabel: 'Apply',
      actionType: 'diesel-oil',
    });
  }

  if (is4wdAwdOrTruckSuv || params.mileage >= 30000) {
    suggestions.push({
      id: 'full-service-rec',
      badge: is4wdAwdOrTruckSuv ? '4WD / AWD / SUV-Truck' : '30,000+ Miles',
      badgeTone: 'text-crimson',
      title: 'Full Service Package ($50.00 Labor/Travel)',
      desc: is4wdAwdOrTruckSuv
        ? 'Covers Differential & Transfer Case fluid top-offs (up to 1 qt. per if accessible) plus Coolant, Transmission (w/ dipstick), Power Steering & Wiper fluid top-offs.'
        : 'At 30,000+ miles, Full Service tops off Coolant (up to 1/2 gal), Transmission (w/ dipstick), Power Steering, Differential/Transfer Case, and Wiper fluid.',
      applied: params.packageType === 'Full Service Package',
      appliedLabel: 'Selected',
      actionLabel: 'Apply ($50)',
      actionType: 'full-service',
    });
  }

  if (params.mileage >= 75000 && !isDiesel) {
    suggestions.push({
      id: 'high-mileage-oil',
      badge: `${formatNumberWithCommas(params.mileage)} Miles`,
      badgeTone: 'text-navy',
      title: 'High-Mileage Full Synthetic Oil',
      desc: 'At 75,000+ miles, High-Mileage Full Synthetic is formulated for older engines and seals.',
      applied: params.oilType === 'High-Mileage Full Synthetic',
      appliedLabel: 'Selected',
      actionLabel: 'Apply',
      actionType: 'high-mileage-oil',
    });
  }

  if (params.mileage >= 15000) {
    suggestions.push({
      id: 'free-air-filter',
      badge: '$0.00 FREE Labor',
      badgeTone: 'text-emerald-700',
      title: 'Engine Air Filter Replacement ($0.00 Install Labor)',
      desc: 'Commonly inspected every 15k–30k miles to help maintain clean airflow — $0.00 installation labor with your oil change (parts not included).',
      applied: params.airFilterChecked,
      appliedLabel: 'Added',
      actionLabel: 'Apply',
      actionType: 'air-filter',
    });
  }

  if (vehicleAge >= 2 || params.mileage >= 20000) {
    suggestions.push({
      id: 'free-wipers',
      badge: '$0.00 FREE Labor',
      badgeTone: 'text-emerald-700',
      title: 'Wiper Blade Replacement ($0.00 Install Labor)',
      desc: "Have worn blades swapped while we're already in your driveway — $0.00 installation labor (parts not included).",
      applied: params.wipersChecked,
      appliedLabel: 'Added',
      actionLabel: 'Apply',
      actionType: 'wipers',
    });
  }

  return suggestions;
}

export function filterAppointmentsByLookup(
  appointments: Appointment[],
  query: string
): Appointment[] {
  const trimmed = query.trim();
  if (!trimmed) return appointments;
  const q = trimmed.toLowerCase();
  const qDigits = normalizePhone(q);

  return appointments.filter((a) => {
    const codeMatch = (a.code || '').toLowerCase().includes(q);
    const phoneMatch = qDigits.length >= 4 && normalizePhone(a.phone).includes(qDigits);
    return codeMatch || phoneMatch;
  });
}

const ALLOWED_ADDON_VALUES = new Set<string>(ZERO_LABOR_ADDONS.map((a) => a.value));
const VALID_TIME_FRAMES = new Set<string>(HOURLY_TIME_FRAMES);

export function sanitizeAppointmentInput(input: Omit<Appointment, 'id'>): Omit<Appointment, 'id'> {
  const travel = resolveAppointmentTravelFields(input);
  const safePackage: PackageName =
    input.packageType === 'Basic Service' ? 'Basic Service' : 'Full Service Package';
  const rawCode = String(input.code ?? '').trim().toUpperCase();
  const safeCode = /^STS-[0-9]{4,6}$/.test(rawCode) ? rawCode : generateConfirmationCode();
  const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(String(input.date ?? '').trim())
    ? String(input.date).trim()
    : getDefaultTomorrowDate();
  const safeTimeFrame = VALID_TIME_FRAMES.has(String(input.timeFrame ?? '').trim())
    ? String(input.timeFrame).trim()
    : HOURLY_TIME_FRAMES[1];
  const rawAddons = Array.isArray(input.addons) ? input.addons : [];
  const safeAddons = Array.from(
    new Set(rawAddons.filter((a): a is string => typeof a === 'string' && ALLOWED_ADDON_VALUES.has(a)))
  ).slice(0, BLUEPRINT_LIMITS.maxAddons);

  const safeReferralCode = String(input.referralCodeUsed ?? '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 16);
  const safeReferrerUid = String(input.referrerUid ?? '').trim().slice(0, 128);
  const hasValidReferralPair =
    /^[A-Z0-9]{5,16}$/.test(safeReferralCode) &&
    safeReferrerUid.length > 0 &&
    (!input.customerUid || safeReferrerUid !== input.customerUid);

  const safeOilType =
    String(input.oilType ?? '').trim().slice(0, BLUEPRINT_LIMITS.oilTypeMax) || OIL_TYPES[0].value;
  const safePartsOption =
    String(input.partsOption ?? '').trim().slice(0, BLUEPRINT_LIMITS.partsOptionMax) ||
    PARTS_OPTIONS[0].value;
  const rawLabor =
    typeof input.laborPrice === 'number' && Number.isFinite(input.laborPrice)
      ? Math.max(0, Math.min(500, Number(input.laborPrice.toFixed(2))))
      : SERVICE_PACKAGES[safePackage].laborPrice;

  return {
    ...input,
    code: safeCode,
    customerName: String(input.customerName ?? '').trim().slice(0, BLUEPRINT_LIMITS.customerNameMax),
    phone: String(input.phone ?? '').trim().slice(0, BLUEPRINT_LIMITS.phoneMax),
    email: String(input.email ?? '').trim().slice(0, BLUEPRINT_LIMITS.emailMax),
    address: String(input.address ?? '').trim().slice(0, BLUEPRINT_LIMITS.addressMax),
    distanceFromBaseMiles: null,
    distanceMiles: null,
    freeRadiusMiles: 0,
    travelRatePerMile: 0,
    billableTravelMiles: 0,
    calculatedTravelFee: travel.calculatedTravelFee,
    finalTravelFee: travel.finalTravelFee,
    travelFeeWaived: travel.travelFeeWaived,
    isOutsideStandardRadius: travel.isOutsideStandardRadius,
    date: safeDate,
    timeFrame: safeTimeFrame,
    vin: sanitizeVin(String(input.vin ?? '')),
    year: String(input.year ?? '').replace(/\D/g, '').slice(0, 4),
    make: String(input.make ?? '').trim().slice(0, BLUEPRINT_LIMITS.makeMax),
    model: String(input.model ?? '').trim().slice(0, BLUEPRINT_LIMITS.modelMax),
    engine: String(input.engine ?? '').trim().slice(0, BLUEPRINT_LIMITS.engineMax),
    driveType: String(input.driveType ?? '').trim().slice(0, BLUEPRINT_LIMITS.driveTypeMax),
    fuelType: String(input.fuelType ?? '').trim().slice(0, BLUEPRINT_LIMITS.fuelTypeMax),
    mileage: parseMileageValue(input.mileage),
    packageType: safePackage,
    laborPrice: rawLabor,
    oilType: safeOilType,
    partsOption: safePartsOption,
    airFilterSupply:
      input.airFilterSupply === 'customer' || input.airFilterSupply === 'mechanic'
        ? input.airFilterSupply
        : undefined,
    wiperSupply:
      input.wiperSupply === 'customer' || input.wiperSupply === 'mechanic'
        ? input.wiperSupply
        : undefined,
    partBrandPreferences: String(input.partBrandPreferences ?? '')
      .trim()
      .slice(0, BLUEPRINT_LIMITS.partBrandPreferencesMax),
    addons: safeAddons,
    notes: String(input.notes ?? '').trim().slice(0, BLUEPRINT_LIMITS.notesMax),
    notifySms: Boolean(input.notifySms),
    notifyEmail: Boolean(input.notifyEmail),
    quoteLineItems: sanitizeQuoteLineItems(input.quoteLineItems),
    mechanicNote: String(input.mechanicNote ?? '').trim().slice(0, BLUEPRINT_LIMITS.mechanicNoteMax),
    customerDeclineNote: String(input.customerDeclineNote ?? '')
      .trim()
      .slice(0, BLUEPRINT_LIMITS.customerDeclineNoteMax),
    applyLoyaltyReward: Boolean(input.applyLoyaltyReward),
    referralCodeUsed: hasValidReferralPair ? safeReferralCode : '',
    referrerUid: hasValidReferralPair ? safeReferrerUid : '',
    loyaltyStampAwarded: Boolean(input.loyaltyStampAwarded),
    referrerStampAwarded: Boolean(input.referrerStampAwarded),
    loyaltyRewardRedeemed: Boolean(input.loyaltyRewardRedeemed),
  };
}

export interface BookingValidationResult {
  valid: boolean;
  error?: string;
  fieldId?: string;
}

/**
 * Validates customer booking fields against the exact Firestore security rules and blueprint limits
 * before submitting to Firestore so users receive clear field-level guidance instead of opaque errors.
 */
export function validateBookingSubmission(params: {
  vin?: string;
  year: string;
  make: string;
  model: string;
  engine: string;
  date: string;
  timeFrame: string;
  customerName: string;
  phone: string;
  address?: string;
  streetAddress?: string;
  zipCode?: string;
}): BookingValidationResult {
  const rawVin = String(params.vin ?? '').trim();
  if (!rawVin) {
    return {
      valid: false,
      error:
        'A 17-character VIN is required to submit a quote request so we can verify exact oil capacity and OEM filter fitment.',
      fieldId: 'vehicleVin',
    };
  }
  if (!isValidVin(rawVin)) {
    return {
      valid: false,
      error:
        'Please enter a valid 17-character VIN before submitting your quote (VINs never contain the letters I, O, or Q).',
      fieldId: 'vehicleVin',
    };
  }

  const yearDigits = String(params.year ?? '').replace(/\D/g, '');
  if (!/^[0-9]{4}$/.test(yearDigits)) {
    return {
      valid: false,
      error: 'Please enter a valid 4-digit vehicle model year (e.g. 2020).',
      fieldId: 'vehicleYear',
    };
  }
  const trimmedMake = String(params.make ?? '').trim();
  if (!trimmedMake) {
    return {
      valid: false,
      error: 'Please select your vehicle make (e.g. Ford, Honda, Toyota).',
      fieldId: 'vehicleMake',
    };
  }
  if (trimmedMake.toLowerCase() === OTHER_VEHICLE_MAKE.toLowerCase()) {
    return {
      valid: false,
      error: 'Please specify your vehicle make in the "Specify Make" field.',
      fieldId: 'vehicleMakeCustom',
    };
  }
  if (!String(params.model ?? '').trim()) {
    return {
      valid: false,
      error: 'Please enter your vehicle model (e.g. F-150, CR-V, Camry).',
      fieldId: 'vehicleModel',
    };
  }
  if (!String(params.engine ?? '').trim()) {
    return {
      valid: false,
      error: 'Please enter your vehicle engine size/type (e.g. 2.7L V6 or 1.5L I4).',
      fieldId: 'vehicleEngine',
    };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(params.date ?? '').trim())) {
    return {
      valid: false,
      error: 'Please select a valid preferred service date.',
      fieldId: 'preferredDate',
    };
  }
  if (!VALID_TIME_FRAMES.has(String(params.timeFrame ?? '').trim())) {
    return {
      valid: false,
      error: 'Please choose an available hourly arrival time slot (8:00 AM – 5:00 PM).',
      fieldId: 'preferredDate',
    };
  }
  if (!String(params.customerName ?? '').trim()) {
    return {
      valid: false,
      error: 'Please enter your full name.',
      fieldId: 'customerName',
    };
  }
  const trimmedPhone = String(params.phone ?? '').trim();
  const phoneDigits = normalizePhone(trimmedPhone);
  if (trimmedPhone.length < 7 || phoneDigits.length < 7) {
    return {
      valid: false,
      error: 'Please enter a valid mobile phone number (at least 7 digits).',
      fieldId: 'phone',
    };
  }

  const usingSplitAddress =
    params.streetAddress !== undefined || params.zipCode !== undefined;

  if (usingSplitAddress) {
    const cleanStreet = String(params.streetAddress ?? '').trim();
    const cleanZip = String(params.zipCode ?? '')
      .replace(/\D/g, '')
      .slice(0, 5);
    if (cleanStreet.length < 3) {
      return {
        valid: false,
        error: 'Please enter your service street address (e.g. 13400 S 5600 W).',
        fieldId: 'streetAddress',
      };
    }
    if (!/^\d{5}$/.test(cleanZip)) {
      return {
        valid: false,
        error: 'Please enter a valid 5-digit ZIP code (city and state are not required).',
        fieldId: 'zipCode',
      };
    }
  } else if (String(params.address ?? '').trim().length < 5) {
    return {
      valid: false,
      error: 'Please enter your street address and 5-digit ZIP code.',
      fieldId: 'streetAddress',
    };
  }

  return { valid: true };
}

/**
 * Formats Firestore / network / validation errors caught during booking submission
 * into clear, actionable customer messages.
 */
export function formatBookingSubmitError(err: unknown, _phoneDisplay?: string): string {
  const rawMessage = err instanceof Error ? err.message : String(err ?? '');
  let innerError = rawMessage;
  let hasSignedInUid = false;

  if (rawMessage.startsWith('{')) {
    try {
      const parsed = JSON.parse(rawMessage) as {
        error?: string;
        authInfo?: { userId?: string | null };
      };
      if (typeof parsed.error === 'string' && parsed.error.trim()) {
        innerError = parsed.error;
      }
      if (typeof parsed.authInfo?.userId === 'string' && parsed.authInfo.userId.trim().length > 0) {
        hasSignedInUid = true;
      }
    } catch {
      // Keep rawMessage
    }
  }

  const lower = innerError.toLowerCase();

  if (lower.includes('quota exceeded') || lower.includes('resource-exhausted')) {
    return 'Our online booking system hit its daily cloud limit. Please use our Contact Form in the footer or our Call Only line in the Services & Pricing menu to book immediately.';
  }
  if (lower.includes('unauthenticated') || lower.includes('auth/')) {
    return 'Your sign-in session expired. Please sign in again under My Account and resubmit your request.';
  }
  if (
    lower.includes('unavailable') ||
    lower.includes('offline') ||
    lower.includes('network') ||
    lower.includes('failed to fetch')
  ) {
    return 'Connection interrupted while saving your request. Please check your internet connection and try again.';
  }
  if (lower.includes('permission-denied') || lower.includes('insufficient permissions')) {
    if (hasSignedInUid) {
      return 'We could not save your booking to our live schedule right now. Please double-check your booking details and try again, or send us a quick message via the Contact Form.';
    }
    return 'We could not save your booking to our live schedule right now. Please make sure you are signed in and try again, or send us a quick message via the Contact Form.';
  }

  return 'Could not submit your appointment right now. Please try again or reach out via our Contact Form.';
}

export function createEmptyBookingDraft(prefillAddress = ''): BookingFormDraft {
  const split = splitServiceAddress(prefillAddress);
  return {
    vin: '',
    decodedSpecs: null,
    year: '',
    make: '',
    model: '',
    engine: '',
    mileageDisplay: '',
    oilType: OIL_TYPES[0].value,
    partsOption: PARTS_OPTIONS[0].value,
    selectedAddons: [],
    airFilterSupply: 'mechanic',
    wiperSupply: 'mechanic',
    preferOemParts: false,
    oilBrandPref: DEFAULT_BRAND_PREFERENCE,
    oilFilterBrandPref: DEFAULT_BRAND_PREFERENCE,
    airFilterBrandPref: DEFAULT_BRAND_PREFERENCE,
    wiperBrandPref: DEFAULT_BRAND_PREFERENCE,
    preferredDate: getDefaultTomorrowDate(),
    selectedSlot: '9:00 AM',
    customerName: '',
    phone: '',
    email: '',
    streetAddress: split.streetAddress,
    zipCode: split.zipCode,
    inferredCity: split.city,
    inferredState: split.state,
    selectedZoneOption: '',
    selectedAddressCoords: null,
    address: prefillAddress,
    notes: '',
    notifySms: false,
    notifyEmail: true,
    saveVehicleToGarage: true,
    pendingReferralCode: '',
  };
}

export function hasSubstantialBookingDraft(draft: BookingFormDraft): boolean {
  return Boolean(
    draft.year.trim() ||
      draft.make.trim() ||
      draft.model.trim() ||
      draft.engine.trim() ||
      draft.vin.trim() ||
      draft.customerName.trim() ||
      draft.phone.trim() ||
      draft.streetAddress.trim() ||
      draft.zipCode.trim() ||
      draft.address.trim()
  );
}

export function splitFullName(fullName: string): { firstName: string; lastName: string } {
  const parts = String(fullName || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return { firstName: '', lastName: '' };
  if (parts.length === 1) return { firstName: parts[0], lastName: '' };
  return {
    firstName: parts[0],
    lastName: parts.slice(1).join(' '),
  };
}

export function sanitizeBookingDraft(
  raw: unknown,
  fallbackAddress = ''
): BookingFormDraft {
  const base = createEmptyBookingDraft(fallbackAddress);
  if (!raw || typeof raw !== 'object') return base;
  const src = raw as Partial<BookingFormDraft>;
  const today = getTodayDateString();
  const preferredDate =
    typeof src.preferredDate === 'string' && src.preferredDate >= today
      ? src.preferredDate
      : base.preferredDate;

  return {
    vin: typeof src.vin === 'string' ? sanitizeVin(src.vin) : base.vin,
    decodedSpecs:
      src.decodedSpecs && typeof src.decodedSpecs === 'object' ? src.decodedSpecs : null,
    year: typeof src.year === 'string' ? src.year : base.year,
    make: typeof src.make === 'string' ? src.make : base.make,
    model: typeof src.model === 'string' ? src.model : base.model,
    engine: typeof src.engine === 'string' ? src.engine : base.engine,
    mileageDisplay:
      typeof src.mileageDisplay === 'string' ? src.mileageDisplay : base.mileageDisplay,
    oilType: typeof src.oilType === 'string' && src.oilType ? src.oilType : base.oilType,
    partsOption:
      typeof src.partsOption === 'string' && src.partsOption ? src.partsOption : base.partsOption,
    selectedAddons: Array.isArray(src.selectedAddons)
      ? src.selectedAddons.filter((a): a is string => typeof a === 'string')
      : base.selectedAddons,
    airFilterSupply:
      src.airFilterSupply === 'customer' || src.airFilterSupply === 'mechanic'
        ? src.airFilterSupply
        : base.airFilterSupply,
    wiperSupply:
      src.wiperSupply === 'customer' || src.wiperSupply === 'mechanic'
        ? src.wiperSupply
        : base.wiperSupply,
    preferOemParts: Boolean(src.preferOemParts),
    oilBrandPref:
      typeof src.oilBrandPref === 'string' && src.oilBrandPref
        ? src.oilBrandPref
        : base.oilBrandPref,
    oilFilterBrandPref:
      typeof src.oilFilterBrandPref === 'string' && src.oilFilterBrandPref
        ? src.oilFilterBrandPref
        : base.oilFilterBrandPref,
    airFilterBrandPref:
      typeof src.airFilterBrandPref === 'string' && src.airFilterBrandPref
        ? src.airFilterBrandPref
        : base.airFilterBrandPref,
    wiperBrandPref:
      typeof src.wiperBrandPref === 'string' && src.wiperBrandPref
        ? src.wiperBrandPref
        : base.wiperBrandPref,
    preferredDate,
    selectedSlot: typeof src.selectedSlot === 'string' ? src.selectedSlot : base.selectedSlot,
    customerName: typeof src.customerName === 'string' ? src.customerName : base.customerName,
    phone: typeof src.phone === 'string' ? src.phone : base.phone,
    email: typeof src.email === 'string' ? src.email : base.email,
    ...(() => {
      const legacyAddr = typeof src.address === 'string' ? src.address : base.address;
      const fromLegacy = splitServiceAddress(legacyAddr);
      const streetAddress =
        typeof src.streetAddress === 'string' ? src.streetAddress : fromLegacy.streetAddress;
      const zipCode =
        typeof src.zipCode === 'string'
          ? src.zipCode.replace(/\D/g, '').slice(0, 5)
          : fromLegacy.zipCode;
      const inferredCity =
        typeof src.inferredCity === 'string' ? src.inferredCity : fromLegacy.city;
      const inferredState =
        typeof src.inferredState === 'string' ? src.inferredState : fromLegacy.state;
      const rawCoords = src.selectedAddressCoords;
      const selectedAddressCoords =
        rawCoords &&
        typeof rawCoords === 'object' &&
        typeof rawCoords.lat === 'number' &&
        typeof rawCoords.lon === 'number' &&
        Number.isFinite(rawCoords.lat) &&
        Number.isFinite(rawCoords.lon)
          ? { lat: rawCoords.lat, lon: rawCoords.lon }
          : null;
      const selectedZoneOption =
        typeof src.selectedZoneOption === 'string' ? src.selectedZoneOption : '';
      const composed = composeServiceAddress({
        streetAddress,
        zipCode,
        city: inferredCity,
        state: inferredState,
      });
      return {
        streetAddress,
        zipCode,
        inferredCity,
        inferredState,
        selectedZoneOption,
        selectedAddressCoords,
        address: composed || legacyAddr,
      };
    })(),
    notes: typeof src.notes === 'string' ? src.notes : base.notes,
    notifySms: false,
    notifyEmail: true,
    saveVehicleToGarage:
      typeof src.saveVehicleToGarage === 'boolean'
        ? src.saveVehicleToGarage
        : base.saveVehicleToGarage,
    pendingReferralCode:
      typeof src.pendingReferralCode === 'string'
        ? src.pendingReferralCode.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16)
        : '',
  };
}

export interface QuoteBannerCandidate {
  appointment: Appointment;
  versionKey: string;
  title: string;
  sub: string;
}

export function getQuoteAlertVersionKey(appt: Pick<Appointment, 'id' | 'quoteUpdatedAt' | 'updatedAt' | 'totalQuote'>): string {
  const stamp = Number(appt.quoteUpdatedAt || appt.updatedAt || 0);
  const totalPart =
    appt.totalQuote !== null && appt.totalQuote !== undefined ? String(appt.totalQuote) : '';
  return `${appt.id}:${stamp}:${totalPart}`;
}

export function isQuoteNewlyReadyOrUpdated(
  prev: { status: string; quoteUpdatedAt: number; totalQuote: string } | undefined,
  next: Appointment
): boolean {
  const normStatus = normalizeStatus(next.status);
  if (normStatus !== 'Quoted') return false;
  if (!prev) return true;
  if (prev.status !== 'Quoted') return true;
  const quoteStamp = Number(next.quoteUpdatedAt || 0);
  const totalStr =
    next.totalQuote !== null && next.totalQuote !== undefined ? String(next.totalQuote) : '';
  return quoteStamp > prev.quoteUpdatedAt || (totalStr !== '' && totalStr !== prev.totalQuote);
}

export function findActiveQuoteBannerTarget(
  appointments: Appointment[],
  dismissedVersionKeys: ReadonlySet<string>
): QuoteBannerCandidate | null {
  const quoted = appointments
    .filter((a) => normalizeStatus(a.status) === 'Quoted')
    .sort(
      (a, b) =>
        Number(b.quoteUpdatedAt || b.updatedAt || b.createdAt || 0) -
        Number(a.quoteUpdatedAt || a.updatedAt || a.createdAt || 0)
    );

  for (const appt of quoted) {
    const versionKey = getQuoteAlertVersionKey(appt);
    if (dismissedVersionKeys.has(versionKey)) continue;
    const vehicleTitle = `${appt.year} ${appt.make} ${appt.model}`.trim() || 'Your Vehicle';
    const formattedTotal =
      appt.totalQuote !== null && appt.totalQuote !== undefined
        ? `$${formatCurrency(appt.totalQuote)}`
        : 'Ready';
    return {
      appointment: appt,
      versionKey,
      title: `Quote Ready for ${vehicleTitle} (${formattedTotal})`,
      sub: `${appt.code}: Review your itemized Labor + Oil/Parts quote and Confirm or Decline your ${appt.timeFrame} appointment.`,
    };
  }

  return null;
}

export interface OwnerQuoteCloudInput {
  laborPrice: number;
  partsQuote: number;
  totalQuote: number;
  quoteLineItems: QuoteLineItems | null;
  mechanicNote: string;
  address?: string;
  zoneId?: TravelZoneId | null;
  calculatedTravelFee?: number;
  finalTravelFee?: number;
  travelFeeWaived?: boolean;
  isOutsideStandardRadius?: boolean;
  depositRequired?: boolean;
  depositAmount?: number;
  existingDepositStatus?: Appointment['depositStatus'];
  existingDepositPaidAmount?: number;
}

export interface OwnerQuoteCloudPayload {
  laborPrice: number;
  partsQuote: number;
  totalQuote: number;
  quoteLineItems: QuoteLineItems | null;
  mechanicNote: string;
  distanceFromBaseMiles: number | null;
  distanceMiles: number | null;
  freeRadiusMiles: number;
  travelRatePerMile: number;
  billableTravelMiles: number;
  calculatedTravelFee: number;
  finalTravelFee: number;
  travelFeeWaived: boolean;
  isOutsideStandardRadius: boolean;
  depositRequired: boolean;
  depositAmount: number;
  depositStatus: NonNullable<Appointment['depositStatus']>;
  status: 'Quoted';
}

export function buildOwnerQuoteCloudPayload(
  params: OwnerQuoteCloudInput
): OwnerQuoteCloudPayload {
  const travel = resolveAppointmentTravelFields({
    address: params.address,
    travelZoneId: params.zoneId,
    finalTravelFee: params.finalTravelFee,
    travelFeeWaived: Boolean(params.travelFeeWaived),
    isOutsideStandardRadius: params.isOutsideStandardRadius,
  });

  const safeCalculatedTravelFee = clampMoney(
    typeof params.calculatedTravelFee === 'number' && Number.isFinite(params.calculatedTravelFee)
      ? params.calculatedTravelFee
      : travel.calculatedTravelFee,
    2000
  );
  const safeFinalTravelFee = clampMoney(travel.finalTravelFee, 2000);
  const safeLabor = clampMoney(params.laborPrice, 500);
  const safeParts = clampMoney(params.partsQuote, 2000);
  const computedTotal = safeLabor + safeParts + safeFinalTravelFee;
  const safeTotal = Number.isFinite(params.totalQuote)
    ? clampMoney(params.totalQuote, 4500)
    : clampMoney(computedTotal, 4500);

  const requestedDeposit =
    params.depositRequired === false
      ? 0
      : clampMoney(params.depositAmount ?? 25, 500);
  const effectiveDeposit =
    safeTotal <= 0 || requestedDeposit <= 0
      ? 0
      : Number(Math.min(requestedDeposit, safeTotal).toFixed(2));
  const alreadyPaid =
    params.existingDepositStatus === 'paid' && (params.existingDepositPaidAmount ?? 0) > 0;

  let depositStatus: NonNullable<Appointment['depositStatus']> = 'not_required';
  if (alreadyPaid) {
    depositStatus = 'paid';
  } else if (params.depositRequired === false) {
    depositStatus = 'waived';
  } else if (effectiveDeposit > 0) {
    depositStatus = 'unpaid';
  }

  return {
    laborPrice: safeLabor,
    partsQuote: safeParts,
    totalQuote: safeTotal,
    quoteLineItems: sanitizeQuoteLineItems(params.quoteLineItems),
    mechanicNote: String(params.mechanicNote ?? '').trim().slice(0, 600),
    distanceFromBaseMiles: null,
    distanceMiles: null,
    freeRadiusMiles: 0,
    travelRatePerMile: 0,
    billableTravelMiles: 0,
    calculatedTravelFee: safeCalculatedTravelFee,
    finalTravelFee: safeFinalTravelFee,
    travelFeeWaived: Boolean(travel.travelFeeWaived),
    isOutsideStandardRadius: Boolean(
      params.isOutsideStandardRadius ?? travel.isOutsideStandardRadius
    ),
    depositRequired: effectiveDeposit > 0 && !alreadyPaid,
    depositAmount: effectiveDeposit,
    depositStatus,
    status: 'Quoted',
  };
}


