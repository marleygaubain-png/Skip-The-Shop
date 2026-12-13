import type {
  Appointment,
  AppointmentStatus,
  BookedSlot,
  BookingFormDraft,
  DecodedVinSpecs,
  PackageName,
  PartBrandPreferenceSelections,
  SmartSuggestion,
} from '../types/booking';
import {
  BLUEPRINT_LIMITS,
  DEFAULT_BRAND_PREFERENCE,
  HOURLY_TIME_FRAMES,
  LOCKED_SLOT_STATUSES,
  OIL_TYPES,
  PARTS_OPTIONS,
  SERVICE_PACKAGES,
} from './constants';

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

export function formatPartBrandPreferences(params: {
  partsOption: string;
  airFilterSelected: boolean;
  wipersSelected: boolean;
  selections: PartBrandPreferenceSelections;
}): string {
  if (!isMechanicProvidingParts(params.partsOption)) {
    return '';
  }

  const parts: string[] = [];
  if (params.selections.preferOem) {
    parts.push('OEM Parts Preferred');
  }

  const oil = params.selections.oilBrand.trim();
  if (oil && oil !== DEFAULT_BRAND_PREFERENCE) {
    parts.push(`Oil: ${oil}`);
  }

  const oilFilter = params.selections.oilFilterBrand.trim();
  if (oilFilter && oilFilter !== DEFAULT_BRAND_PREFERENCE) {
    parts.push(`Oil Filter: ${oilFilter}`);
  }

  if (params.airFilterSelected) {
    const airFilter = params.selections.airFilterBrand.trim();
    if (airFilter && airFilter !== DEFAULT_BRAND_PREFERENCE) {
      parts.push(`Air Filter: ${airFilter}`);
    }
  }

  if (params.wipersSelected) {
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
}) {
  const pkg = SERVICE_PACKAGES[params.packageType] || SERVICE_PACKAGES['Full Service Package'];
  const laborFormatted = `$${pkg.laborPrice.toFixed(2)}`;
  const isCustomerSupplied = !isMechanicProvidingParts(params.partsOption);
  const partsBadge = isCustomerSupplied ? '$0.00 Customer-Supplied' : 'Quoted after review';
  const partsNote = isCustomerSupplied
    ? 'Providing your own oil & filter — paying flat Labor/Travel only ($0.00 add-on labor)'
    : 'Itemized oil & parts quote sent for your approval before confirming';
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

export function sanitizeAppointmentInput(input: Omit<Appointment, 'id'>): Omit<Appointment, 'id'> {
  return {
    ...input,
    customerName: input.customerName.trim().slice(0, BLUEPRINT_LIMITS.customerNameMax),
    phone: input.phone.trim().slice(0, BLUEPRINT_LIMITS.phoneMax),
    email: input.email.trim().slice(0, BLUEPRINT_LIMITS.emailMax),
    address: input.address.trim().slice(0, BLUEPRINT_LIMITS.addressMax),
    vin: sanitizeVin(input.vin),
    year: String(input.year || '').trim().slice(0, 4),
    make: input.make.trim().slice(0, BLUEPRINT_LIMITS.makeMax),
    model: input.model.trim().slice(0, BLUEPRINT_LIMITS.modelMax),
    engine: input.engine.trim().slice(0, BLUEPRINT_LIMITS.engineMax),
    driveType: input.driveType.trim().slice(0, BLUEPRINT_LIMITS.driveTypeMax),
    fuelType: input.fuelType.trim().slice(0, BLUEPRINT_LIMITS.fuelTypeMax),
    mileage: parseMileageValue(input.mileage),
    oilType: input.oilType.trim().slice(0, BLUEPRINT_LIMITS.oilTypeMax),
    partsOption: input.partsOption.trim().slice(0, BLUEPRINT_LIMITS.partsOptionMax),
    partBrandPreferences: String(input.partBrandPreferences || '')
      .trim()
      .slice(0, BLUEPRINT_LIMITS.partBrandPreferencesMax),
    addons: input.addons.slice(0, BLUEPRINT_LIMITS.maxAddons),
    notes: input.notes.trim().slice(0, BLUEPRINT_LIMITS.notesMax),
    mechanicNote: input.mechanicNote.trim().slice(0, BLUEPRINT_LIMITS.mechanicNoteMax),
    customerDeclineNote: input.customerDeclineNote
      .trim()
      .slice(0, BLUEPRINT_LIMITS.customerDeclineNoteMax),
    applyLoyaltyReward: Boolean(input.applyLoyaltyReward),
    referralCodeUsed: String(input.referralCodeUsed || '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 16),
    referrerUid: String(input.referrerUid || '').trim().slice(0, 128),
    loyaltyStampAwarded: Boolean(input.loyaltyStampAwarded),
    referrerStampAwarded: Boolean(input.referrerStampAwarded),
    loyaltyRewardRedeemed: Boolean(input.loyaltyRewardRedeemed),
  };
}

export function createEmptyBookingDraft(prefillAddress = ''): BookingFormDraft {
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
    address: prefillAddress,
    notes: '',
    notifySms: true,
    notifyEmail: false,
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
    address:
      typeof src.address === 'string' && src.address ? src.address : base.address,
    notes: typeof src.notes === 'string' ? src.notes : base.notes,
    notifySms: typeof src.notifySms === 'boolean' ? src.notifySms : base.notifySms,
    notifyEmail: typeof src.notifyEmail === 'boolean' ? src.notifyEmail : base.notifyEmail,
  };
}
