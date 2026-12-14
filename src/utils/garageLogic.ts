import type {
  Appointment,
  BookingFormDraft,
  GarageVehicle,
  LoyaltyMember,
  PackageName,
  PartSupplySource,
} from '../types/booking';
import {
  DEFAULT_BRAND_PREFERENCE,
  OIL_TYPES,
  PARTS_OPTIONS,
} from './constants';
import {
  createEmptyBookingDraft,
  formatNumberWithCommas,
  parseMileageValue,
  sanitizeVin,
} from './bookingLogic';
import { composeServiceAddress, splitServiceAddress } from './serviceRadius';

export const PRIVACY_ACCOUNT_NOTICE =
  'Privacy & Account Notice: Your account login and contact details are collected solely by Skip The Shop L.L.C. to deliver appointment confirmations, itemized quotes, arrival updates, saved vehicle service history, and Driveway Rewards tracking. We do not sell, rent, trade, or share your personal information with third parties for marketing or commercial purposes.';

function normalizeSupply(raw: unknown): PartSupplySource {
  return raw === 'customer' ? 'customer' : 'mechanic';
}

export function sanitizeGarageVehicleInput(
  input: Partial<GarageVehicle> & { year: string; make: string; model: string }
): Omit<GarageVehicle, 'id' | 'createdAt' | 'updatedAt'> {
  const safePackage: PackageName =
    input.preferredPackage === 'Basic Service' ? 'Basic Service' : 'Full Service Package';
  const rawMileage =
    typeof input.lastMileage === 'number' && Number.isFinite(input.lastMileage)
      ? Math.max(0, Math.min(2000000, Math.round(input.lastMileage)))
      : 0;

  return {
    nickname: String(input.nickname ?? '').trim().slice(0, 50),
    vin: sanitizeVin(input.vin ?? ''),
    year: String(input.year ?? '').replace(/\D/g, '').slice(0, 4),
    make: String(input.make ?? '').trim().slice(0, 60),
    model: String(input.model ?? '').trim().slice(0, 80),
    engine: String(input.engine ?? '').trim().slice(0, 80),
    driveType: String(input.driveType ?? '').trim().slice(0, 60),
    fuelType: String(input.fuelType ?? '').trim().slice(0, 40),
    lastMileage: rawMileage,
    preferredOilType: String(input.preferredOilType || OIL_TYPES[0].value).trim().slice(0, 80),
    preferredPartsOption: String(input.preferredPartsOption || PARTS_OPTIONS[0].value)
      .trim()
      .slice(0, 120),
    preferredPackage: safePackage,
    airFilterSupply: normalizeSupply(input.airFilterSupply),
    wiperSupply: normalizeSupply(input.wiperSupply),
    preferOemParts: Boolean(input.preferOemParts),
    oilBrandPref: String(input.oilBrandPref || DEFAULT_BRAND_PREFERENCE).trim().slice(0, 60),
    oilFilterBrandPref: String(input.oilFilterBrandPref || DEFAULT_BRAND_PREFERENCE)
      .trim()
      .slice(0, 60),
    airFilterBrandPref: String(input.airFilterBrandPref || DEFAULT_BRAND_PREFERENCE)
      .trim()
      .slice(0, 60),
    wiperBrandPref: String(input.wiperBrandPref || DEFAULT_BRAND_PREFERENCE)
      .trim()
      .slice(0, 60),
    savedAddress: String(input.savedAddress ?? '').trim().slice(0, 240),
  };
}

export function buildGarageVehicleFromDraft(params: {
  draft: BookingFormDraft;
  packageType: PackageName;
  nickname?: string;
}): Omit<GarageVehicle, 'id' | 'createdAt' | 'updatedAt'> | null {
  const { draft, packageType, nickname } = params;
  const year = draft.year.replace(/\D/g, '').slice(0, 4);
  const make = draft.make.trim();
  const model = draft.model.trim();
  if (year.length !== 4 || !make || !model) {
    return null;
  }

  const composedAddress =
    draft.address.trim() ||
    composeServiceAddress({
      streetAddress: draft.streetAddress,
      zipCode: draft.zipCode,
      city: draft.inferredCity,
      state: draft.inferredState,
    });

  return sanitizeGarageVehicleInput({
    nickname: nickname ?? '',
    vin: draft.vin,
    year,
    make,
    model,
    engine: draft.engine,
    driveType: draft.decodedSpecs?.driveType || '',
    fuelType: draft.decodedSpecs?.fuelType || '',
    lastMileage: parseMileageValue(draft.mileageDisplay),
    preferredOilType: draft.oilType,
    preferredPartsOption: draft.partsOption,
    preferredPackage: packageType,
    airFilterSupply: draft.airFilterSupply,
    wiperSupply: draft.wiperSupply,
    preferOemParts: draft.preferOemParts,
    oilBrandPref: draft.oilBrandPref,
    oilFilterBrandPref: draft.oilFilterBrandPref,
    airFilterBrandPref: draft.airFilterBrandPref,
    wiperBrandPref: draft.wiperBrandPref,
    savedAddress: composedAddress,
  });
}

export function isVehicleAlreadyInGarage(
  garage: GarageVehicle[],
  candidate: { vin?: string; year: string; make: string; model: string; engine?: string }
): GarageVehicle | null {
  const cleanVin = sanitizeVin(candidate.vin ?? '');
  if (cleanVin.length === 17) {
    const vinMatch = garage.find((v) => sanitizeVin(v.vin) === cleanVin);
    if (vinMatch) return vinMatch;
  }

  const y = candidate.year.trim();
  const mk = candidate.make.trim().toLowerCase();
  const md = candidate.model.trim().toLowerCase();
  const eng = (candidate.engine ?? '').trim().toLowerCase();
  if (!y || !mk || !md) return null;

  return (
    garage.find((v) => {
      const sameCore =
        v.year.trim() === y &&
        v.make.trim().toLowerCase() === mk &&
        v.model.trim().toLowerCase() === md;
      if (!sameCore) return false;
      if (!eng || !v.engine.trim()) return true;
      return v.engine.trim().toLowerCase() === eng;
    }) ?? null
  );
}

export function buildBookingDraftFromGarageVehicle(params: {
  vehicle: GarageVehicle;
  member?: LoyaltyMember | null;
  fallbackContact?: {
    customerName?: string;
    phone?: string;
    email?: string;
    address?: string;
  };
}): { draft: BookingFormDraft; packageType: PackageName } {
  const { vehicle, member, fallbackContact } = params;
  const base = createEmptyBookingDraft();
  const fullAddr = vehicle.savedAddress || fallbackContact?.address || '';
  const split = splitServiceAddress(fullAddr);

  const cleanVin = sanitizeVin(vehicle.vin);
  const draft: BookingFormDraft = {
    ...base,
    vin: cleanVin,
    decodedSpecs: cleanVin.length === 17
      ? {
          vin: cleanVin,
          year: vehicle.year,
          make: vehicle.make,
          model: vehicle.model,
          engine: vehicle.engine,
          bodyClass: '',
          driveType: vehicle.driveType || '',
          fuelType: vehicle.fuelType || '',
        }
      : null,
    year: vehicle.year,
    make: vehicle.make,
    model: vehicle.model,
    engine: vehicle.engine,
    mileageDisplay: vehicle.lastMileage > 0 ? formatNumberWithCommas(vehicle.lastMileage) : '',
    oilType: vehicle.preferredOilType || OIL_TYPES[0].value,
    partsOption: vehicle.preferredPartsOption || PARTS_OPTIONS[0].value,
    airFilterSupply: normalizeSupply(vehicle.airFilterSupply),
    wiperSupply: normalizeSupply(vehicle.wiperSupply),
    preferOemParts: Boolean(vehicle.preferOemParts),
    oilBrandPref: vehicle.oilBrandPref || DEFAULT_BRAND_PREFERENCE,
    oilFilterBrandPref: vehicle.oilFilterBrandPref || DEFAULT_BRAND_PREFERENCE,
    airFilterBrandPref: vehicle.airFilterBrandPref || DEFAULT_BRAND_PREFERENCE,
    wiperBrandPref: vehicle.wiperBrandPref || DEFAULT_BRAND_PREFERENCE,
    customerName: member?.name || fallbackContact?.customerName || '',
    phone: member?.phone || fallbackContact?.phone || '',
    email: member?.email || fallbackContact?.email || '',
    streetAddress: split.streetAddress,
    zipCode: split.zipCode,
    inferredCity: split.city,
    inferredState: split.state,
    selectedAddressCoords: null,
    address: fullAddr,
    saveVehicleToGarage: false,
    pendingReferralCode: '',
  };

  return {
    draft,
    packageType: vehicle.preferredPackage || 'Full Service Package',
  };
}

/**
 * Determines whether a customer is a returning customer (already has an account with
 * prior history, bookings, or signed into an existing account).
 * Returning customers should NOT see the new-customer referral/loyalty code input.
 */
export function isReturningCustomer(params: {
  isSignedIn: boolean;
  member: LoyaltyMember | null;
  appointments: Appointment[];
  signedInViaExistingAccount?: boolean;
}): boolean {
  const { isSignedIn, member, appointments, signedInViaExistingAccount } = params;
  if (!isSignedIn) return false;
  if (signedInViaExistingAccount) return true;
  if (member) {
    if (member.lifetimeServices > 0 || member.stamps > 0 || member.availableRewards > 0) {
      return true;
    }
    if (member.history.length > 0) {
      return true;
    }
  }
  const hasPriorNonCancelledBooking = appointments.some((appt) => appt.status !== 'Cancelled');
  if (hasPriorNonCancelledBooking) return true;
  return false;
}
