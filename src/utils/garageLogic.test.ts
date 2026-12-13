import test from 'node:test';
import assert from 'node:assert/strict';
import type { Appointment, GarageVehicle, LoyaltyMember } from '../types/booking';
import {
  buildBookingDraftFromGarageVehicle,
  buildGarageVehicleFromDraft,
  isReturningCustomer,
  isVehicleAlreadyInGarage,
  PRIVACY_ACCOUNT_NOTICE,
  sanitizeGarageVehicleInput,
} from './garageLogic';
import { createEmptyBookingDraft } from './bookingLogic';

const SAMPLE_MEMBER: LoyaltyMember = {
  uid: 'user-1',
  firstName: 'Jordan',
  lastName: 'Lee',
  name: 'Jordan Lee',
  email: 'jordan@example.com',
  phone: '(801) 555-2211',
  stamps: 0,
  availableRewards: 0,
  lifetimeServices: 0,
  referralCode: 'JL2211',
  referredBy: '',
  history: [],
  createdAt: 1700000000000,
  updatedAt: 1700000000000,
};

const SAMPLE_VEHICLE: GarageVehicle = {
  id: 'veh-1',
  nickname: 'Family CR-V',
  vin: '2HKRW2H58LH601234',
  year: '2020',
  make: 'Honda',
  model: 'CR-V EX',
  engine: '1.5L I4 Turbo Gasoline',
  driveType: '4WD',
  fuelType: 'Gasoline',
  lastMileage: 48200,
  preferredOilType: 'Full Synthetic',
  preferredPartsOption: 'Have mechanic provide & quote oil & filter',
  preferredPackage: 'Full Service Package',
  airFilterSupply: 'mechanic',
  wiperSupply: 'customer',
  preferOemParts: true,
  oilBrandPref: 'Mobil 1',
  oilFilterBrandPref: 'WIX',
  airFilterBrandPref: 'OEM / Factory Genuine',
  wiperBrandPref: 'Bosch (ICON / Evolution)',
  savedAddress: '13450 S 5600 W, Herriman, UT 84096',
  createdAt: 1700000000000,
  updatedAt: 1700000000000,
};

test('sanitizeGarageVehicleInput clamps lengths, sanitizes VIN, and defaults safely', () => {
  const clean = sanitizeGarageVehicleInput({
    nickname: '  Work Truck  ',
    vin: '1ftew1ep5mfa12345',
    year: '2021a',
    make: 'Ford',
    model: 'F-150 XLT',
    engine: '2.7L V6 EcoBoost',
    lastMileage: 62500.7,
    preferredPackage: 'Basic Service',
  });
  assert.equal(clean.nickname, 'Work Truck');
  assert.equal(clean.vin, '1FTEW1EP5MFA12345');
  assert.equal(clean.year, '2021');
  assert.equal(clean.lastMileage, 62501);
  assert.equal(clean.preferredPackage, 'Basic Service');
});

test('buildGarageVehicleFromDraft extracts vehicle specs & preferences from booking draft', () => {
  const draft = {
    ...createEmptyBookingDraft(),
    vin: '2HKRW2H58LH601234',
    year: '2020',
    make: 'Honda',
    model: 'CR-V EX',
    engine: '1.5L I4 Turbo',
    mileageDisplay: '52,400',
    address: '13450 S 5600 W, Herriman, UT 84096',
  };
  const built = buildGarageVehicleFromDraft({
    draft,
    packageType: 'Full Service Package',
    nickname: 'Daily Driver',
  });
  assert.ok(built);
  assert.equal(built.year, '2020');
  assert.equal(built.lastMileage, 52400);
  assert.equal(built.savedAddress, '13450 S 5600 W, Herriman, UT 84096');
  assert.equal(built.nickname, 'Daily Driver');

  const incomplete = buildGarageVehicleFromDraft({
    draft: createEmptyBookingDraft(),
    packageType: 'Full Service Package',
  });
  assert.equal(incomplete, null);
});

test('isVehicleAlreadyInGarage matches by 17-char VIN or Year/Make/Model/Engine', () => {
  assert.ok(
    isVehicleAlreadyInGarage([SAMPLE_VEHICLE], {
      vin: '2hkrw2h58lh601234',
      year: '2020',
      make: 'Honda',
      model: 'CR-V',
    })
  );
  assert.ok(
    isVehicleAlreadyInGarage([SAMPLE_VEHICLE], {
      vin: '',
      year: '2020',
      make: 'honda',
      model: 'cr-v ex',
      engine: '1.5L I4 Turbo Gasoline',
    })
  );
  assert.equal(
    isVehicleAlreadyInGarage([SAMPLE_VEHICLE], {
      vin: '',
      year: '2023',
      make: 'Toyota',
      model: 'RAV4',
    }),
    null
  );
});

test('buildBookingDraftFromGarageVehicle pre-fills all vehicle, brand, and member details', () => {
  const { draft, packageType } = buildBookingDraftFromGarageVehicle({
    vehicle: SAMPLE_VEHICLE,
    member: SAMPLE_MEMBER,
  });
  assert.equal(packageType, 'Full Service Package');
  assert.equal(draft.vin, '2HKRW2H58LH601234');
  assert.equal(draft.year, '2020');
  assert.equal(draft.make, 'Honda');
  assert.equal(draft.model, 'CR-V EX');
  assert.equal(draft.engine, '1.5L I4 Turbo Gasoline');
  assert.equal(draft.mileageDisplay, '48,200');
  assert.equal(draft.oilBrandPref, 'Mobil 1');
  assert.equal(draft.preferOemParts, true);
  assert.equal(draft.customerName, 'Jordan Lee');
  assert.equal(draft.phone, '(801) 555-2211');
  assert.equal(draft.email, 'jordan@example.com');
  assert.equal(draft.address, '13450 S 5600 W, Herriman, UT 84096');
  assert.equal(draft.saveVehicleToGarage, false);
});

test('isReturningCustomer distinguishes guests/brand-new signups from returning customers', () => {
  // Signed-out guest is not a returning customer
  assert.equal(
    isReturningCustomer({
      isSignedIn: false,
      member: null,
      appointments: [],
    }),
    false
  );

  // Brand-new signup with 0 services, 0 stamps, 0 bookings is still first-time customer
  assert.equal(
    isReturningCustomer({
      isSignedIn: true,
      member: SAMPLE_MEMBER,
      appointments: [],
      signedInViaExistingAccount: false,
    }),
    false
  );

  // Existing customer signing in via Sign In IS a returning customer
  assert.equal(
    isReturningCustomer({
      isSignedIn: true,
      member: SAMPLE_MEMBER,
      appointments: [],
      signedInViaExistingAccount: true,
    }),
    true
  );

  // Member with lifetimeServices > 0 or stamps > 0 IS a returning customer
  assert.equal(
    isReturningCustomer({
      isSignedIn: true,
      member: { ...SAMPLE_MEMBER, lifetimeServices: 1, stamps: 1 },
      appointments: [],
    }),
    true
  );

  // Member with any prior non-cancelled appointment IS a returning customer
  const priorAppt = { status: 'Estimate Requested' } as Appointment;
  assert.equal(
    isReturningCustomer({
      isSignedIn: true,
      member: SAMPLE_MEMBER,
      appointments: [priorAppt],
    }),
    true
  );
});

test('PRIVACY_ACCOUNT_NOTICE states booking-only purpose and no selling/sharing', () => {
  assert.match(PRIVACY_ACCOUNT_NOTICE, /booking|appointment/i);
  assert.match(PRIVACY_ACCOUNT_NOTICE, /do not sell/i);
  assert.match(PRIVACY_ACCOUNT_NOTICE, /share/i);
});
