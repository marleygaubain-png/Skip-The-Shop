import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateServiceZone } from './serviceRadius';
import {
  applyCustomerOptionalServiceRemovals,
  buildFormattedInvoiceRows,
  buildOwnerQuoteCloudPayload,
  calculateEstimateSummary,
  computeItemizedPartsTotal,
  computeSmartSuggestions,
  createDefaultQuoteLineItems,
  createEmptyBookingDraft,
  filterAppointmentsByLookup,
  findActiveQuoteBannerTarget,
  findCanonicalVehicleMake,
  formatBookingSubmitError,
  formatEngineFromNHTSA,
  formatPartBrandPreferences,
  getAvailableSlotsForDate,
  getQuoteAlertVersionKey,
  getRemovableServiceKeyForRowId,
  hasSubstantialBookingDraft,
  isMechanicProvidingParts,
  isQuoteNewlyReadyOrUpdated,
  isValidVin,
  parseMileageValue,
  resolveEffectiveVehicleMake,
  resolveInvoiceBrand,
  resolveMakeDropdownState,
  sanitizeAppointmentInput,
  sanitizeBookingDraft,
  sanitizeVin,
  splitFullName,
  validateBookingSubmission,
} from './bookingLogic';
import {
  DEFAULT_BRAND_PREFERENCE,
  OEM_PART_OPTION,
  OTHER_BRAND_OPTION,
  OTHER_VEHICLE_MAKE,
  US_VEHICLE_MAKES,
  ZERO_LABOR_ADDONS,
} from './constants';
import type { Appointment } from '../types/booking';

test('Flat Service Zones classify all Zone 1 ($0), Zone 2 (+$20), and Zone 3 (Custom Flat Quote) cities accurately', () => {
  const zone1Queries = [
    '123 Maple St, Herriman, UT 84096',
    '123 Maple St, Riverton, UT 84065',
    '123 Maple St, Bluffdale, UT 84065',
    '123 Maple St, South Jordan, UT 84095',
    'Daybreak, UT',
    'Copperton, UT',
    'West Jordan, UT',
    'Draper, UT',
    'Midvale, UT',
    'Sandy, UT',
    'Lehi, UT',
    '84043',
  ];

  for (const query of zone1Queries) {
    const res = evaluateServiceZone(query);
    assert.equal(res.resolved, true, `Expected ${query} to resolve`);
    assert.equal(res.zoneId, 'zone-1', `Expected ${query} to be Zone 1`);
    assert.equal(res.flatFee, 0);
    assert.equal(res.isOutsideStandardRadius, false);
  }

  const zone2Queries = [
    'West Valley City, UT',
    'Taylorsville, UT',
    'Murray, UT',
    'Millcreek, UT',
    'Cottonwood Heights, UT',
    'Holladay, UT',
    '100 S Main St, Salt Lake City, UT 84101',
    'Saratoga Springs, UT',
    'Eagle Mountain, UT',
    '100 Main St, Highland, UT 84003',
    'Alpine, UT',
    'American Fork, UT',
  ];

  for (const query of zone2Queries) {
    const res = evaluateServiceZone(query);
    assert.equal(res.resolved, true, `Expected ${query} to resolve`);
    assert.equal(res.zoneId, 'zone-2', `Expected ${query} to be Zone 2`);
    assert.equal(res.flatFee, 20);
    assert.equal(res.isOutsideStandardRadius, false);
  }

  const zone3Queries = [
    'Park City, UT',
    '100 Main St, Tooele, UT 84074',
    '123 Main St, Pleasant Grove, UT 84062',
    'Orem, UT',
    '450 Center St, Provo, UT 84601',
    '84401',
    'Bountiful, UT',
    '90210',
  ];

  for (const query of zone3Queries) {
    const res = evaluateServiceZone(query);
    assert.equal(res.resolved, true, `Expected ${query} to resolve`);
    assert.equal(res.zoneId, 'zone-3', `Expected ${query} to be Zone 3`);
    assert.equal(res.flatFee, null);
    assert.equal(res.isCustomQuote, true);
    assert.equal(res.isOutsideStandardRadius, true);
  }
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

test('Customer optional service removal drops air filter and/or individual wiper blades without cancelling core oil change', () => {
  assert.equal(getRemovableServiceKeyForRowId('labor'), null);
  assert.equal(getRemovableServiceKeyForRowId('oil'), null);
  assert.equal(getRemovableServiceKeyForRowId('oil-filter'), null);
  assert.equal(getRemovableServiceKeyForRowId('mobile-travel'), null);
  assert.equal(getRemovableServiceKeyForRowId('air-filter'), 'airFilter');
  assert.equal(getRemovableServiceKeyForRowId('air-filter-customer'), 'airFilter');
  assert.equal(getRemovableServiceKeyForRowId('wiper-left'), 'wiperLeft');
  assert.equal(getRemovableServiceKeyForRowId('wiper-right'), 'wiperRight');
  assert.equal(getRemovableServiceKeyForRowId('wipers-customer'), 'wipersAll');

  const quotedAppt: Appointment = {
    id: 'q-rem-1',
    code: 'STS-9240',
    customerUid: 'u1',
    customerName: 'Taylor Morgan',
    phone: '(385) 555-0192',
    email: 'taylor@example.com',
    address: '500 State St, Murray, UT 84107',
    distanceFromBaseMiles: 10,
    distanceMiles: 10,
    freeRadiusMiles: 5,
    travelRatePerMile: 3,
    billableTravelMiles: 5,
    calculatedTravelFee: 15,
    finalTravelFee: 15,
    travelFeeWaived: false,
    isOutsideStandardRadius: false,
    date: '2026-12-20',
    timeFrame: '10:00 AM',
    vin: '',
    year: '2021',
    make: 'Honda',
    model: 'CR-V',
    engine: '1.5L I4 Turbo',
    driveType: 'AWD',
    fuelType: 'Gasoline',
    mileage: 52000,
    packageType: 'Full Service Package',
    laborPrice: 50,
    oilType: 'Full Synthetic',
    partsOption: 'Quote oil & filter for my vehicle',
    airFilterSupply: 'mechanic',
    wiperSupply: 'mechanic',
    addons: [ZERO_LABOR_ADDONS[0].value, ZERO_LABOR_ADDONS[1].value],
    notes: '',
    notifySms: true,
    notifyEmail: true,
    partsQuote: 109,
    totalQuote: 174,
    quoteLineItems: {
      oil: {
        included: true,
        quarts: '3.7',
        viscosity: '0W-20',
        brand: 'Mobil 1',
        customBrand: '',
        cost: 35,
      },
      oilFilter: {
        included: true,
        brand: OEM_PART_OPTION,
        customBrand: '',
        partNumber: '15400-PLM-A02',
        cost: 10,
      },
      airFilter: {
        included: true,
        brand: 'WIX',
        customBrand: '',
        partNumber: 'WA10417',
        cost: 22,
      },
      wiperLeft: {
        included: true,
        size: '26"',
        brand: 'Bosch (ICON / Evolution)',
        customBrand: '',
        partNumber: '26A',
        cost: 24,
      },
      wiperRight: {
        included: true,
        size: '16"',
        brand: 'Bosch (ICON / Evolution)',
        customBrand: '',
        partNumber: '16A',
        cost: 18,
      },
    },
    mechanicNote: '',
    customerDeclineNote: '',
    status: 'Quoted',
    quoteUpdatedAt: 2000,
    createdAt: 1000,
    updatedAt: 2000,
  };

  // Remove only Engine Air Filter (-$22)
  const dropAir = applyCustomerOptionalServiceRemovals(quotedAppt, ['airFilter']);
  assert.equal(dropAir.hasChanges, true);
  assert.equal(dropAir.partsQuote, 87);
  assert.equal(dropAir.totalQuote, 152);
  assert.equal(dropAir.removedSavings, 22);
  assert.equal(dropAir.quoteLineItems?.airFilter.included, false);
  assert.equal(dropAir.quoteLineItems?.oil.included, true);
  assert.equal(dropAir.quoteLineItems?.oilFilter.included, true);
  assert.equal(dropAir.airFilterSupply, '');
  assert.deepEqual(dropAir.addons, [ZERO_LABOR_ADDONS[1].value]);

  // Remove Air Filter + Left Wiper only (-$46): Wiper add-on stays for Right Wiper
  const dropAirAndLeft = applyCustomerOptionalServiceRemovals(quotedAppt, [
    'airFilter',
    'wiperLeft',
  ]);
  assert.equal(dropAirAndLeft.partsQuote, 63);
  assert.equal(dropAirAndLeft.totalQuote, 128);
  assert.equal(dropAirAndLeft.removedSavings, 46);
  assert.equal(dropAirAndLeft.quoteLineItems?.wiperLeft.included, false);
  assert.equal(dropAirAndLeft.quoteLineItems?.wiperRight.included, true);
  assert.deepEqual(dropAirAndLeft.addons, [ZERO_LABOR_ADDONS[1].value]);
  assert.equal(dropAirAndLeft.wiperSupply, 'mechanic');

  // Remove both Left and Right Wipers -> removes Wiper add-on completely
  const dropBothWipers = applyCustomerOptionalServiceRemovals(quotedAppt, [
    'wiperLeft',
    'wiperRight',
  ]);
  assert.equal(dropBothWipers.partsQuote, 67);
  assert.equal(dropBothWipers.totalQuote, 132);
  assert.equal(dropBothWipers.removedSavings, 42);
  assert.deepEqual(dropBothWipers.addons, [ZERO_LABOR_ADDONS[0].value]);
  assert.equal(dropBothWipers.wiperSupply, '');

  // Customer-supplied add-ons without itemized quoteLineItems can still be removed safely
  const customerSuppliedAppt: Appointment = {
    ...quotedAppt,
    airFilterSupply: 'customer',
    wiperSupply: 'customer',
    quoteLineItems: null,
    partsQuote: 45,
    totalQuote: 110,
  };
  const dropCustomerWipers = applyCustomerOptionalServiceRemovals(customerSuppliedAppt, [
    'wipersAll',
  ]);
  assert.equal(dropCustomerWipers.hasChanges, true);
  assert.deepEqual(dropCustomerWipers.addons, [ZERO_LABOR_ADDONS[0].value]);
  assert.equal(dropCustomerWipers.wiperSupply, '');
  assert.equal(dropCustomerWipers.partsQuote, 45);
  assert.equal(dropCustomerWipers.totalQuote, 110);
});

test('validateBookingSubmission enforces required 17-char VIN, specified make, phone, address, and year before Firestore write', () => {
  const validInput = {
    vin: '2HKRW2H58LH601234',
    year: '2020',
    make: 'Honda',
    model: 'CR-V',
    engine: '1.5L I4 Turbo',
    date: '2026-12-20',
    timeFrame: '9:00 AM',
    customerName: 'Jordan Miller',
    phone: '(385) 555-0199',
    address: '123 Maple St, South Jordan, UT 84095',
  };

  assert.equal(validateBookingSubmission(validInput).valid, true);

  // Missing VIN is blocked with vehicleVin fieldId
  const missingVin = validateBookingSubmission({ ...validInput, vin: '' });
  assert.equal(missingVin.valid, false);
  assert.equal(missingVin.fieldId, 'vehicleVin');

  // Short VIN (< 17 chars) is blocked
  const shortVin = validateBookingSubmission({ ...validInput, vin: '2HKRW2H58LH6' });
  assert.equal(shortVin.valid, false);
  assert.equal(shortVin.fieldId, 'vehicleVin');

  // VIN with illegal characters (I, O, Q) is blocked
  const illegalVin = validateBookingSubmission({ ...validInput, vin: '2HKRW2H58LH60I234' });
  assert.equal(illegalVin.valid, false);
  assert.equal(illegalVin.fieldId, 'vehicleVin');

  // Literal "Other" without specifying the custom make fails and focuses vehicleMakeCustom
  const unspecifiedOther = validateBookingSubmission({
    ...validInput,
    make: OTHER_VEHICLE_MAKE,
  });
  assert.equal(unspecifiedOther.valid, false);
  assert.equal(unspecifiedOther.fieldId, 'vehicleMakeCustom');

  // Short address fails before Firestore write
  const shortAddr = validateBookingSubmission({ ...validInput, address: 'Lehi' });
  assert.equal(shortAddr.valid, false);
  assert.equal(shortAddr.fieldId, 'streetAddress');

  // Split streetAddress + zipCode succeeds WITHOUT city or state
  const splitValid = validateBookingSubmission({
    ...validInput,
    streetAddress: '13400 S 5600 W',
    zipCode: '84096',
  });
  assert.equal(splitValid.valid, true);

  // Split validation rejects missing/short street address or invalid ZIP
  const badStreet = validateBookingSubmission({
    ...validInput,
    streetAddress: '12',
    zipCode: '84096',
  });
  assert.equal(badStreet.valid, false);
  assert.equal(badStreet.fieldId, 'streetAddress');

  const badZip = validateBookingSubmission({
    ...validInput,
    streetAddress: '13400 S 5600 W',
    zipCode: '840',
  });
  assert.equal(badZip.valid, false);
  assert.equal(badZip.fieldId, 'zipCode');

  // Short phone < 7 digits would fail Firestore phone >= 7 rule
  const shortPhone = validateBookingSubmission({ ...validInput, phone: '555123' });
  assert.equal(shortPhone.valid, false);
  assert.equal(shortPhone.fieldId, 'phone');

  // Non-4-digit year fails Firestore year regex
  const badYear = validateBookingSubmission({ ...validInput, year: '20' });
  assert.equal(badYear.valid, false);
  assert.equal(badYear.fieldId, 'vehicleYear');

  // Whitespace-only customer name fails Firestore customerName >= 1 rule
  const blankName = validateBookingSubmission({ ...validInput, customerName: '   ' });
  assert.equal(blankName.valid, false);
  assert.equal(blankName.fieldId, 'customerName');
});

test('US_VEHICLE_MAKES covers full US automakers list and make/VIN helpers resolve NHTSA and custom makes', () => {
  assert.ok(US_VEHICLE_MAKES.length >= 60);
  assert.equal(US_VEHICLE_MAKES[US_VEHICLE_MAKES.length - 1], OTHER_VEHICLE_MAKE);
  for (const brand of [
    'Acura',
    'Audi',
    'BMW',
    'Buick',
    'Cadillac',
    'Chevrolet',
    'Chrysler',
    'Ford',
    'Genesis',
    'Infiniti',
    'Lincoln',
    'Lucid',
    'Mercedes-Benz',
    'MINI',
    'Mitsubishi',
    'Polestar',
    'Pontiac',
    'Porsche',
    'Rivian',
    'Saturn',
    'Scion',
    'Subaru',
    'Tesla',
    'Toyota',
    'VinFast',
    'Volkswagen',
    'Volvo',
  ]) {
    assert.ok(US_VEHICLE_MAKES.includes(brand as (typeof US_VEHICLE_MAKES)[number]), `Missing ${brand}`);
  }

  assert.equal(isValidVin('1FTEW1EP5JFA12345'), true);
  assert.equal(isValidVin('1ftew1ep5jfa12345'), true);
  assert.equal(isValidVin('1FTEW1EP5JFA1234'), false);
  assert.equal(isValidVin('1FTEW1EP5JFA1234O'), false);

  assert.equal(findCanonicalVehicleMake('HONDA'), 'Honda');
  assert.equal(findCanonicalVehicleMake('MERCEDES-BENZ'), 'Mercedes-Benz');
  assert.equal(findCanonicalVehicleMake('VW'), 'Volkswagen');
  assert.equal(findCanonicalVehicleMake('chevy'), 'Chevrolet');
  assert.equal(findCanonicalVehicleMake('DeLorean'), null);

  assert.deepEqual(resolveMakeDropdownState(''), { selectValue: '', customMake: '' });
  assert.deepEqual(resolveMakeDropdownState('MERCEDES BENZ'), {
    selectValue: 'Mercedes-Benz',
    customMake: '',
  });
  assert.deepEqual(resolveMakeDropdownState('Other'), {
    selectValue: OTHER_VEHICLE_MAKE,
    customMake: '',
  });
  assert.deepEqual(resolveMakeDropdownState('DeLorean'), {
    selectValue: OTHER_VEHICLE_MAKE,
    customMake: 'DeLorean',
  });

  assert.equal(resolveEffectiveVehicleMake('Honda', ''), 'Honda');
  assert.equal(resolveEffectiveVehicleMake('Other', '  DeLorean  '), 'DeLorean');
  assert.equal(resolveEffectiveVehicleMake('Other', '   '), '');
});

test('sanitizeAppointmentInput normalizes addons, unpaired referrals, malformed code/year, and undefined strings safely', () => {
  const dirtyDraft = {
    code: 'BAD',
    customerUid: 'user-abc',
    customerName: '  Alex Rivera  ',
    phone: ' (385) 555-0199 ',
    email: undefined as unknown as string,
    address: '  123 Maple St, South Jordan, UT 84095 ',
    distanceFromBaseMiles: 6.4,
    date: 'not-a-date',
    timeFrame: '2:30 PM',
    vin: '1ftew1ep5jfa12345',
    year: '2020 ',
    make: 'Ford',
    model: 'F-150',
    engine: '2.7L V6',
    driveType: undefined as unknown as string,
    fuelType: undefined as unknown as string,
    mileage: 45000,
    packageType: 'Basic Service' as const,
    laborPrice: 35,
    oilType: '',
    partsOption: '',
    addons: [
      ZERO_LABOR_ADDONS[0].value,
      'Invalid Legacy Addon',
      ZERO_LABOR_ADDONS[0].value,
    ],
    notes: undefined as unknown as string,
    notifySms: true,
    notifyEmail: false,
    partsQuote: null,
    totalQuote: null,
    mechanicNote: undefined as unknown as string,
    customerDeclineNote: undefined as unknown as string,
    status: 'Estimate Requested' as const,
    quoteUpdatedAt: null,
    referralCodeUsed: 'JD4829',
    referrerUid: '', // missing referrerUid must clear referralCodeUsed so Firestore rule does not reject
    createdAt: 1000,
    updatedAt: 1000,
  };

  const clean = sanitizeAppointmentInput(dirtyDraft);
  assert.match(clean.code, /^STS-[0-9]{4,6}$/);
  assert.match(clean.date, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(clean.timeFrame, '9:00 AM');
  assert.equal(clean.year, '2020');
  assert.equal(clean.email, '');
  assert.equal(clean.driveType, '');
  assert.equal(clean.oilType.length > 0, true);
  assert.equal(clean.partsOption.length > 0, true);
  assert.deepEqual(clean.addons, [ZERO_LABOR_ADDONS[0].value]);
  assert.equal(clean.referralCodeUsed, '');
  assert.equal(clean.referrerUid, '');
  assert.equal(clean.isOutsideStandardRadius, false);
  assert.equal(clean.calculatedTravelFee, 0);
  assert.equal(clean.finalTravelFee, 0);
});

test('formatBookingSubmitError returns actionable messages for permission, quota, auth, and offline errors', () => {
  const signedOutPermJson = JSON.stringify({
    error: 'Missing or insufficient permissions.',
    operationType: 'create',
    path: 'appointments/abc',
  });
  assert.match(
    formatBookingSubmitError(new Error(signedOutPermJson), '(385) 333-8263'),
    /signed in/i
  );

  const signedInPermJson = JSON.stringify({
    error: 'Missing or insufficient permissions.',
    authInfo: { userId: 'uid-signed-in-123' },
    operationType: 'create',
    path: 'appointments/abc',
  });
  const signedInMsg = formatBookingSubmitError(new Error(signedInPermJson), '(385) 333-8263');
  assert.doesNotMatch(signedInMsg, /make sure you are signed in/i);
  assert.match(signedInMsg, /double-check your booking details|Contact Form/i);

  const quotaErr = new Error("Quota exceeded for quota metric 'Free daily write units'");
  assert.match(formatBookingSubmitError(quotaErr, '(385) 333-8263'), /daily cloud limit/i);

  const authErr = new Error('unauthenticated');
  assert.match(formatBookingSubmitError(authErr, '(385) 333-8263'), /session expired/i);

  const netErr = new Error('Failed to fetch: client is offline');
  assert.match(formatBookingSubmitError(netErr, '(385) 333-8263'), /internet connection/i);
});

test('findActiveQuoteBannerTarget surfaces active Quoted appointments on refresh and respects dismissed versions', () => {
  const base: Appointment = {
    id: 'appt-1',
    code: 'STS-4102',
    customerUid: 'cust-1',
    customerName: 'Alex Driver',
    phone: '385-555-0100',
    email: 'alex@example.com',
    address: '123 Main St, Herriman, UT 84096',
    distanceFromBaseMiles: 3.1,
    date: '2026-08-20',
    timeFrame: '10:00 AM',
    vin: '',
    year: '2022',
    make: 'Toyota',
    model: 'Rav4',
    engine: '2.5L I4',
    driveType: 'AWD',
    fuelType: 'Gas',
    mileage: 32000,
    packageType: 'Full Service Package',
    laborPrice: 50,
    oilType: 'Full Synthetic',
    partsOption: 'Quote oil & filter for my vehicle',
    addons: [],
    notes: '',
    notifySms: true,
    notifyEmail: true,
    partsQuote: 45,
    totalQuote: 95,
    mechanicNote: 'Ready to go',
    customerDeclineNote: '',
    status: 'Quoted',
    quoteUpdatedAt: 1700000000000,
    createdAt: 1699999000000,
    updatedAt: 1700000000000,
    source: 'cloud',
  };

  // Fresh load / refresh with no dismissed keys pops up the Quoted banner
  const first = findActiveQuoteBannerTarget([base], new Set());
  assert.ok(first);
  assert.equal(first.appointment.id, 'appt-1');
  assert.match(first.title, /2022 Toyota Rav4 \(\$95\.00\)/);

  // Dismissing that exact version suppresses the banner
  const dismissed = new Set([first.versionKey]);
  assert.equal(findActiveQuoteBannerTarget([base], dismissed), null);

  // When owner updates the quote with a new timestamp/total, a new version pops back up
  const updated: Appointment = { ...base, partsQuote: 52, totalQuote: 102, quoteUpdatedAt: 1700000500000 };
  const second = findActiveQuoteBannerTarget([updated], dismissed);
  assert.ok(second);
  assert.notEqual(second.versionKey, getQuoteAlertVersionKey(base));
  assert.match(second.title, /\$102\.00/);

  // Confirmed / Estimate Requested appointments never trigger the Quoted banner
  assert.equal(findActiveQuoteBannerTarget([{ ...base, status: 'Confirmed' }], new Set()), null);
  assert.equal(
    findActiveQuoteBannerTarget([{ ...base, status: 'Estimate Requested' }], new Set()),
    null
  );

  // Transition detection catches both Estimate Requested -> Quoted and re-quoted price updates
  assert.equal(
    isQuoteNewlyReadyOrUpdated(
      { status: 'Estimate Requested', quoteUpdatedAt: 0, totalQuote: '' },
      base
    ),
    true
  );
  assert.equal(
    isQuoteNewlyReadyOrUpdated(
      { status: 'Quoted', quoteUpdatedAt: 1700000000000, totalQuote: '95' },
      base
    ),
    false
  );
  assert.equal(
    isQuoteNewlyReadyOrUpdated(
      { status: 'Quoted', quoteUpdatedAt: 1700000000000, totalQuote: '95' },
      updated
    ),
    true
  );
});

test('buildOwnerQuoteCloudPayload emits exact Firestore-allowed keys and clamps values within rule bounds', () => {
  const payload = buildOwnerQuoteCloudPayload({
    laborPrice: 750,
    partsQuote: 2600,
    totalQuote: 9000,
    quoteLineItems: {
      oil: {
        included: true,
        quarts: '6.0',
        viscosity: '5W-30',
        brand: 'Mobil 1',
        customBrand: '',
        cost: 650,
      },
      oilFilter: {
        included: true,
        brand: 'WIX',
        customBrand: '',
        partNumber: '51348',
        cost: 400,
      },
      airFilter: {
        included: false,
        brand: 'WIX',
        customBrand: '',
        partNumber: '',
        cost: 0,
      },
      wiperLeft: {
        included: true,
        size: '24"',
        brand: 'Rain-X',
        customBrand: '',
        partNumber: 'RX24',
        cost: 250,
      },
      wiperRight: {
        included: false,
        size: '',
        brand: 'Rain-X',
        customBrand: '',
        partNumber: '',
        cost: 0,
      },
    },
    mechanicNote: 'A'.repeat(750),
    calculatedTravelFee: 20,
    finalTravelFee: 2500,
    travelFeeWaived: false,
  });

  assert.equal(payload.status, 'Quoted');
  assert.equal(payload.laborPrice, 500);
  assert.equal(payload.partsQuote, 2000);
  assert.equal(payload.totalQuote, 4500);
  assert.equal(payload.mechanicNote.length, 600);
  assert.equal(payload.distanceMiles, null);
  assert.equal(payload.distanceFromBaseMiles, null);
  assert.equal(payload.freeRadiusMiles, 0);
  assert.equal(payload.travelRatePerMile, 0);
  assert.equal(payload.finalTravelFee, 2000);
  assert.equal(payload.quoteLineItems?.oil.cost, 500);
  assert.equal(payload.quoteLineItems?.oilFilter.cost, 300);
  assert.equal(payload.quoteLineItems?.wiperLeft.cost, 200);
  assert.equal(payload.depositRequired, true);
  assert.equal(payload.depositAmount, 25);
  assert.equal(payload.depositStatus, 'unpaid');
  assert.deepEqual(
    Object.keys(payload).sort(),
    [
      'billableTravelMiles',
      'calculatedTravelFee',
      'depositAmount',
      'depositRequired',
      'depositStatus',
      'distanceFromBaseMiles',
      'distanceMiles',
      'finalTravelFee',
      'freeRadiusMiles',
      'isOutsideStandardRadius',
      'laborPrice',
      'mechanicNote',
      'partsQuote',
      'quoteLineItems',
      'status',
      'totalQuote',
      'travelFeeWaived',
      'travelRatePerMile',
    ].sort()
  );

  // Deposit waived sets depositRequired=false, depositAmount=0, depositStatus='waived'
  const waivedPayload = buildOwnerQuoteCloudPayload({
    laborPrice: 50,
    partsQuote: 40,
    totalQuote: 90,
    quoteLineItems: null,
    mechanicNote: 'No deposit needed',
    depositRequired: false,
  });
  assert.equal(waivedPayload.depositRequired, false);
  assert.equal(waivedPayload.depositAmount, 0);
  assert.equal(waivedPayload.depositStatus, 'waived');

  // Deposit caps at totalQuote when loyalty credit reduces total below $25
  const cappedPayload = buildOwnerQuoteCloudPayload({
    laborPrice: 0,
    partsQuote: 12,
    totalQuote: 12,
    quoteLineItems: null,
    mechanicNote: 'Loyalty labor credit applied',
    depositRequired: true,
    depositAmount: 25,
  });
  assert.equal(cappedPayload.depositRequired, true);
  assert.equal(cappedPayload.depositAmount, 12);
  assert.equal(cappedPayload.depositStatus, 'unpaid');
});
