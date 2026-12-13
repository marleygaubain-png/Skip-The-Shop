import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateHaversineMiles,
  evaluateLocalFallbackRadius,
} from './serviceRadius';
import {
  buildFormattedInvoiceRows,
  calculateEstimateSummary,
  computeItemizedPartsTotal,
  computeSmartSuggestions,
  createDefaultQuoteLineItems,
  createEmptyBookingDraft,
  filterAppointmentsByLookup,
  formatEngineFromNHTSA,
  formatPartBrandPreferences,
  getAvailableSlotsForDate,
  hasSubstantialBookingDraft,
  isMechanicProvidingParts,
  parseMileageValue,
  resolveInvoiceBrand,
  sanitizeBookingDraft,
  sanitizeVin,
  splitFullName,
} from './bookingLogic';
import {
  DEFAULT_BRAND_PREFERENCE,
  OEM_PART_OPTION,
  OTHER_BRAND_OPTION,
  ZERO_LABOR_ADDONS,
} from './constants';
import type { Appointment } from '../types/booking';

test('25-mile service radius accepts South Jordan, Sandy, Lehi, and Tooele', () => {
  const southJordan = evaluateLocalFallbackRadius('123 Maple St, South Jordan, UT 84095');
  assert.equal(southJordan.resolved, true);
  assert.equal(southJordan.withinRadius, true);
  assert.ok((southJordan.distanceMiles ?? 99) <= 25);

  const sandy = evaluateLocalFallbackRadius('Sandy, UT');
  assert.equal(sandy.resolved, true);
  assert.equal(sandy.withinRadius, true);

  const lehi = evaluateLocalFallbackRadius('84043');
  assert.equal(lehi.resolved, true);
  assert.equal(lehi.withinRadius, true);

  const tooele = evaluateLocalFallbackRadius('Tooele');
  assert.equal(tooele.resolved, true);
  assert.equal(tooele.withinRadius, true);
});

test('25-mile service radius rejects Provo, Park City, Ogden, and out-of-state ZIPs', () => {
  const provo = evaluateLocalFallbackRadius('450 Center St, Provo, UT 84601');
  assert.equal(provo.resolved, true);
  assert.equal(provo.withinRadius, false);
  assert.ok((provo.distanceMiles ?? 0) > 25);

  const parkCity = evaluateLocalFallbackRadius('Park City, UT');
  assert.equal(parkCity.resolved, true);
  assert.equal(parkCity.withinRadius, false);

  const ogden = evaluateLocalFallbackRadius('84401');
  assert.equal(ogden.resolved, true);
  assert.equal(ogden.withinRadius, false);

  const outOfState = evaluateLocalFallbackRadius('90210');
  assert.equal(outOfState.resolved, true);
  assert.equal(outOfState.withinRadius, false);
});

test('Haversine distance returns 0 for identical coordinates', () => {
  assert.equal(calculateHaversineMiles(40.5349, -112.0294, 40.5349, -112.0294), 0);
});

test('VIN sanitization removes invalid chars (I, O, Q) and caps at 17 chars', () => {
  assert.equal(sanitizeVin('1ftew1ep5jfa12345ioq99'), '1FTEW1EP5JFA12345');
  assert.equal(
    formatEngineFromNHTSA({
      DisplacementL: '2.7',
      EngineCylinders: '6',
      EngineConfiguration: 'V-Shaped',
      Turbo: 'Yes',
      FuelTypePrimary: 'Gasoline',
    }),
    '2.7L V6 Turbo Gasoline'
  );
});

test('Smart Mechanic Recommendations react to diesel, 4WD, and 85k mileage', () => {
  const dieselSuggestions = computeSmartSuggestions({
    mileage: 85000,
    year: '2019',
    model: '2500 Big Horn',
    engine: '6.7L I6 Turbo Diesel',
    packageType: 'Basic Service',
    oilType: 'Full Synthetic',
    airFilterChecked: false,
    wipersChecked: false,
    decodedSpecs: {
      vin: '3C6UR5DL7KG512345',
      year: '2019',
      make: 'Ram',
      model: '2500 Big Horn',
      engine: '6.7L I6 Turbo Diesel',
      bodyClass: 'Pickup',
      driveType: '4WD/4-Wheel Drive/4x4',
      fuelType: 'Diesel',
    },
    currentYear: 2026,
  });

  const ids = dieselSuggestions.map((s) => s.id);
  assert.ok(ids.includes('diesel-oil'));
  assert.ok(ids.includes('full-service-rec'));
  assert.ok(ids.includes('free-air-filter'));
  assert.ok(ids.includes('free-wipers'));
  assert.ok(!ids.includes('high-mileage-oil'), 'Diesel should not also suggest gas high-mileage oil');

  const gasHighMileage = computeSmartSuggestions({
    mileage: 85000,
    year: '2018',
    model: 'F-150 XLT',
    engine: '2.7L V6 Gasoline',
    packageType: 'Full Service Package',
    oilType: 'Full Synthetic',
    airFilterChecked: true,
    wipersChecked: false,
    decodedSpecs: null,
    currentYear: 2026,
  });
  assert.ok(gasHighMileage.some((s) => s.id === 'high-mileage-oil'));
});

test('Confirmed appointments lock hourly slots while unconfirmed requests leave them open', () => {
  const baseAppt: Appointment = {
    id: 'a1',
    code: 'STS-4821',
    customerUid: 'u1',
    customerName: 'Jordan Miller',
    phone: '(385) 555-0199',
    email: '',
    address: '123 Maple St, South Jordan, UT 84095',
    distanceFromBaseMiles: 5.4,
    date: '2026-12-15',
    timeFrame: '9:00 AM',
    vin: '',
    year: '2020',
    make: 'Honda',
    model: 'CR-V',
    engine: '',
    driveType: '',
    fuelType: '',
    mileage: 45000,
    packageType: 'Full Service Package',
    laborPrice: 50,
    oilType: 'Full Synthetic',
    partsOption: 'Quote oil & filter for my vehicle',
    addons: [],
    notes: '',
    notifySms: true,
    notifyEmail: false,
    partsQuote: null,
    totalQuote: null,
    mechanicNote: '',
    customerDeclineNote: '',
    status: 'Confirmed',
    quoteUpdatedAt: null,
    createdAt: 1000,
    updatedAt: 1000,
  };

  const pendingAppt: Appointment = {
    ...baseAppt,
    id: 'a2',
    code: 'STS-4822',
    timeFrame: '10:00 AM',
    status: 'Estimate Requested',
  };

  const openSlots = getAvailableSlotsForDate('2026-12-15', [baseAppt, pendingAppt]);
  assert.ok(!openSlots.includes('9:00 AM'), 'Confirmed slot must be locked');
  assert.ok(openSlots.includes('10:00 AM'), 'Estimate Requested slot must remain open');
  assert.ok(openSlots.includes('8:00 AM'), '8:00 AM must be available');
  assert.ok(openSlots.includes('5:00 PM'), '5:00 PM must be available');
  assert.ok(!openSlots.includes('7:00 AM'), '7:00 AM must not be offered');
  assert.ok(!openSlots.includes('6:00 PM'), '6:00 PM must not be offered');
  assert.ok(!openSlots.includes('7:00 PM'), '7:00 PM must not be offered');

  const openSlotsExcludingSelf = getAvailableSlotsForDate(
    '2026-12-15',
    [baseAppt],
    [],
    'a1'
  );
  assert.ok(openSlotsExcludingSelf.includes('9:00 AM'), 'Rescheduling own slot keeps it available');
  assert.equal(openSlotsExcludingSelf.length, 10);
});

test('Estimate summary and lookup filtering work accurately', () => {
  const est = calculateEstimateSummary({
    packageType: 'Basic Service',
    partsOption: "I'm providing my own oil & filter",
    selectedAddons: ['Engine Air Filter Replacement ($0 FREE Labor)'],
  });
  assert.equal(est.priceNumberText, '$35.00');
  assert.equal(est.partsBadge, '$0.00 Customer-Supplied');
  assert.equal(parseMileageValue('85,500 mi'), 85500);

  const matches = filterAppointmentsByLookup(
    [
      {
        id: 'x1',
        code: 'STS-9001',
        phone: '(385) 555-0199',
      } as Appointment,
    ],
    '3855550199'
  );
  assert.equal(matches.length, 1);
});

test('Part brand & OEM preferences apply only when mechanic provides parts and match selected add-ons', () => {
  assert.equal(isMechanicProvidingParts('Quote oil & filter for my vehicle'), true);
  assert.equal(isMechanicProvidingParts("I'm providing my own oil & filter"), false);

  const customerSupplied = formatPartBrandPreferences({
    partsOption: "I'm providing my own oil & filter",
    airFilterSelected: true,
    wipersSelected: true,
    selections: {
      preferOem: true,
      oilBrand: 'Mobil 1',
      oilFilterBrand: OEM_PART_OPTION,
      airFilterBrand: 'WIX',
      wiperBrand: 'Bosch (ICON / Evolution)',
    },
  });
  assert.equal(customerSupplied, '', 'Brand preferences must be empty when customer supplies parts');

  const mechanicNoAddons = formatPartBrandPreferences({
    partsOption: 'Quote oil & filter for my vehicle',
    airFilterSelected: false,
    wipersSelected: false,
    selections: {
      preferOem: false,
      oilBrand: 'Pennzoil',
      oilFilterBrand: 'WIX',
      airFilterBrand: 'K&N',
      wiperBrand: 'Rain-X',
    },
  });
  assert.equal(mechanicNoAddons, 'Oil: Pennzoil · Oil Filter: WIX');

  const mechanicWithAddonsAndOem = formatPartBrandPreferences({
    partsOption: 'Quote oil & filter for my vehicle',
    airFilterSelected: true,
    wipersSelected: true,
    selections: {
      preferOem: true,
      oilBrand: 'Mobil 1',
      oilFilterBrand: OEM_PART_OPTION,
      airFilterBrand: OEM_PART_OPTION,
      wiperBrand: 'Bosch (ICON / Evolution)',
    },
  });
  assert.equal(
    mechanicWithAddonsAndOem,
    'OEM Parts Preferred · Oil: Mobil 1 · Oil Filter: OEM / Factory Genuine · Air Filter: OEM / Factory Genuine · Wipers: Bosch (ICON / Evolution)'
  );

  const mechanicNoPref = formatPartBrandPreferences({
    partsOption: 'Quote oil & filter for my vehicle',
    airFilterSelected: true,
    wipersSelected: true,
    selections: {
      preferOem: false,
      oilBrand: DEFAULT_BRAND_PREFERENCE,
      oilFilterBrand: DEFAULT_BRAND_PREFERENCE,
      airFilterBrand: DEFAULT_BRAND_PREFERENCE,
      wiperBrand: DEFAULT_BRAND_PREFERENCE,
    },
  });
  assert.equal(mechanicNoPref, '');
});

test('Booking draft helpers detect filled progress, sanitize saved drafts, and split customer names for signup prefill', () => {
  const empty = createEmptyBookingDraft();
  assert.equal(hasSubstantialBookingDraft(empty), false);

  const filled = {
    ...empty,
    year: '2022',
    make: 'Toyota',
    model: 'RAV4 XLE',
    engine: '2.5L I4 Gas',
    customerName: 'Sarah Michelle Chen',
    phone: '(385) 555-1024',
    email: 'sarah@example.com',
    address: '1234 S Redwood Rd, South Jordan, UT 84095',
    selectedSlot: '11:00 AM',
  };
  assert.equal(hasSubstantialBookingDraft(filled), true);

  const restored = sanitizeBookingDraft({
    ...filled,
    preferredDate: '2020-01-01', // expired date should refresh to tomorrow
  });
  assert.equal(restored.year, '2022');
  assert.equal(restored.make, 'Toyota');
  assert.equal(restored.engine, '2.5L I4 Gas');
  assert.equal(restored.selectedSlot, '11:00 AM');
  assert.equal(restored.customerName, 'Sarah Michelle Chen');
  assert.notEqual(restored.preferredDate, '2020-01-01');

  assert.deepEqual(splitFullName('Sarah Chen'), { firstName: 'Sarah', lastName: 'Chen' });
  assert.deepEqual(splitFullName('Sarah Michelle Chen'), {
    firstName: 'Sarah',
    lastName: 'Michelle Chen',
  });
  assert.deepEqual(splitFullName('Sarah'), { firstName: 'Sarah', lastName: '' });
  assert.deepEqual(splitFullName('   '), { firstName: '', lastName: '' });
});

test('Per-add-on supply works when customer provides own oil/filter but mechanic quotes air filter and wipers', () => {
  const est = calculateEstimateSummary({
    packageType: 'Basic Service',
    partsOption: "I'm providing my own oil & filter",
    selectedAddons: [ZERO_LABOR_ADDONS[0].value, ZERO_LABOR_ADDONS[1].value],
    airFilterSupply: 'mechanic',
    wiperSupply: 'mechanic',
  });
  assert.equal(est.partsBadge, 'Air Filter & Wiper Blades quoted');
  assert.match(est.partsNote, /air filter & wiper blades/i);

  const prefs = formatPartBrandPreferences({
    partsOption: "I'm providing my own oil & filter",
    airFilterSelected: true,
    wipersSelected: true,
    airFilterSupply: 'mechanic',
    wiperSupply: 'mechanic',
    selections: {
      preferOem: false,
      oilBrand: 'Mobil 1',
      oilFilterBrand: 'WIX',
      airFilterBrand: 'K&N',
      wiperBrand: 'Bosch (ICON / Evolution)',
    },
  });
  assert.equal(
    prefs,
    'Air Filter: K&N · Wipers: Bosch (ICON / Evolution)',
    'Should include ONLY mechanic-supplied add-on brand preferences and exclude customer-supplied oil/filter'
  );
});

test('Itemized invoice helpers build defaults, sum included parts, support Other brand, and format separate Left & Right wipers', () => {
  const appt = {
    id: 'inv-1',
    code: 'STS-7788',
    packageType: 'Full Service Package',
    laborPrice: 50,
    oilType: 'Full Synthetic',
    partsOption: "I'm providing my own oil & filter",
    airFilterSupply: 'mechanic',
    wiperSupply: 'mechanic',
    partBrandPreferences: 'Air Filter: WIX · Wipers: Bosch (ICON / Evolution)',
    addons: [ZERO_LABOR_ADDONS[0].value, ZERO_LABOR_ADDONS[1].value],
    partsQuote: null,
    totalQuote: null,
  } as Appointment;

  const defaults = createDefaultQuoteLineItems(appt);
  assert.equal(defaults.oil.included, false);
  assert.equal(defaults.oilFilter.included, false);
  assert.equal(defaults.airFilter.included, true);
  assert.equal(defaults.airFilter.brand, 'WIX');
  assert.equal(defaults.wiperLeft.included, true);
  assert.equal(defaults.wiperRight.included, true);
  assert.equal(defaults.wiperLeft.brand, 'Bosch (ICON / Evolution)');
  assert.equal(defaults.wiperRight.brand, 'Bosch (ICON / Evolution)');

  const customized = {
    ...defaults,
    oil: {
      included: true,
      quarts: '4.7',
      viscosity: '0W-20',
      brand: OTHER_BRAND_OPTION,
      customBrand: 'Kirkland Signature',
      cost: 28.5,
    },
    oilFilter: {
      included: true,
      brand: OEM_PART_OPTION,
      customBrand: '',
      partNumber: '15400-PLM-A02',
      cost: 11.25,
    },
    airFilter: {
      included: true,
      brand: 'WIX',
      customBrand: '',
      partNumber: 'WA10417',
      cost: 22.0,
    },
    wiperLeft: {
      included: true,
      size: '26"',
      brand: 'Bosch (ICON / Evolution)',
      customBrand: '',
      partNumber: '26A',
      cost: 24.5,
    },
    wiperRight: {
      included: true,
      size: '16"',
      brand: OTHER_BRAND_OPTION,
      customBrand: 'Anco Profile',
      partNumber: '16B',
      cost: 18.75,
    },
  };

  assert.equal(resolveInvoiceBrand(OTHER_BRAND_OPTION, 'Kirkland Signature'), 'Kirkland Signature');
  assert.equal(computeItemizedPartsTotal(customized), 105.0);

  const rows = buildFormattedInvoiceRows({
    packageType: 'Full Service Package',
    laborPrice: 50,
    oilType: 'Full Synthetic',
    partsOption: 'Quote oil & filter for my vehicle',
    addons: [ZERO_LABOR_ADDONS[0].value, ZERO_LABOR_ADDONS[1].value],
    airFilterSupply: 'mechanic',
    wiperSupply: 'mechanic',
    partsQuote: 105,
    quoteLineItems: customized,
  });

  const oilRow = rows.find((r) => r.id === 'oil');
  const leftWiperRow = rows.find((r) => r.id === 'wiper-left');
  const rightWiperRow = rows.find((r) => r.id === 'wiper-right');
  assert.ok(oilRow && oilRow.detail.includes('4.7 qt') && oilRow.detail.includes('0W-20') && oilRow.detail.includes('Kirkland Signature'));
  assert.ok(leftWiperRow && leftWiperRow.detail.includes('Size 26"') && leftWiperRow.amount === 24.5);
  assert.ok(rightWiperRow && rightWiperRow.detail.includes('Size 16"') && rightWiperRow.detail.includes('Anco Profile') && rightWiperRow.amount === 18.75);
});

