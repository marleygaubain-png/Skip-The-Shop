import assert from 'node:assert/strict';
import test from 'node:test';
import type { Appointment, LoyaltyMember } from '../types/booking';
import {
  buildAccountingCsv,
  buildAccountingRecord,
  buildAccountingRecords,
  buildPrintableReceiptHtml,
  computeAccountingSummary,
  filterAndSortAccountingRecords,
} from './accountingLogic';
import { ZERO_LABOR_ADDONS } from './constants';

function makeAppt(overrides: Partial<Appointment> = {}): Appointment {
  return {
    id: 'appt-1',
    code: 'STS-4821',
    customerUid: 'uid-cust-1',
    customerName: 'Jordan Miller',
    phone: '(385) 555-0199',
    email: 'jordan@example.com',
    address: '13400 S 5600 W, Herriman, UT 84096',
    distanceFromBaseMiles: 12.0,
    distanceMiles: 12.0,
    freeRadiusMiles: 5,
    travelRatePerMile: 3,
    billableTravelMiles: 7.0,
    calculatedTravelFee: 21.0,
    finalTravelFee: 21.0,
    travelFeeWaived: false,
    isOutsideStandardRadius: false,
    date: '2026-12-10',
    timeFrame: '10:00 AM',
    vin: '1FTEW1EP4LFA12345',
    year: '2020',
    make: 'Ford',
    model: 'F-150',
    engine: '2.7L V6 EcoBoost',
    driveType: '4WD',
    fuelType: 'Gasoline',
    mileage: 64200,
    packageType: 'Full Service Package',
    laborPrice: 50,
    oilType: 'Full Synthetic',
    partsOption: 'Mechanic supplies oil & filter',
    airFilterSupply: 'mechanic',
    wiperSupply: 'customer',
    partBrandPreferences: 'Motorcraft oil filter preferred',
    addons: [ZERO_LABOR_ADDONS[0].value, ZERO_LABOR_ADDONS[1].value],
    notes: 'Park by the side gate',
    notifySms: true,
    notifyEmail: true,
    partsQuote: 72.5,
    totalQuote: 143.5,
    quoteLineItems: {
      oil: {
        included: true,
        quarts: '6',
        viscosity: '5W-30',
        brand: 'Mobil 1',
        customBrand: '',
        cost: 42.0,
      },
      oilFilter: {
        included: true,
        brand: 'Motorcraft',
        customBrand: '',
        partNumber: 'FL-2062-A',
        cost: 12.5,
      },
      airFilter: {
        included: true,
        brand: 'WIX',
        customBrand: '',
        partNumber: '49883',
        cost: 18.0,
      },
      wiperLeft: {
        included: false,
        size: '22"',
        brand: '',
        customBrand: '',
        partNumber: '',
        cost: 0,
      },
      wiperRight: {
        included: false,
        size: '22"',
        brand: '',
        customBrand: '',
        partNumber: '',
        cost: 0,
      },
    },
    mechanicNote: 'Checked differential and topped off washer fluid.',
    customerDeclineNote: '',
    status: 'Completed',
    quoteUpdatedAt: Date.parse('2026-12-09T18:00:00Z'),
    applyLoyaltyReward: false,
    referralCodeUsed: 'REF991',
    referrerUid: 'uid-ref-1',
    loyaltyStampAwarded: true,
    referrerStampAwarded: true,
    loyaltyRewardRedeemed: false,
    createdAt: Date.parse('2026-12-08T15:30:00Z'),
    updatedAt: Date.parse('2026-12-10T17:15:00Z'),
    source: 'cloud',
    ...overrides,
  };
}

const sampleMember: LoyaltyMember = {
  uid: 'uid-cust-1',
  firstName: 'Jordan',
  lastName: 'Miller',
  name: 'Jordan Miller',
  email: 'jordan@example.com',
  phone: '(385) 555-0199',
  stamps: 3,
  availableRewards: 1,
  lifetimeServices: 7,
  referralCode: 'JORD123',
  history: [],
  createdAt: Date.parse('2026-01-10T12:00:00Z'),
  updatedAt: Date.parse('2026-12-10T17:15:00Z'),
};

test('buildAccountingRecord derives invoice number, itemized rows, travel breakdown, and loyalty link', () => {
  const rec = buildAccountingRecord(makeAppt(), [sampleMember]);
  assert.equal(rec.invoiceNumber, 'INV-4821');
  assert.equal(rec.code, 'STS-4821');
  assert.equal(rec.billingStateLabel, 'Completed / Paid');
  assert.equal(rec.laborTotal, 50);
  assert.equal(rec.partsTotal, 72.5);
  assert.equal(rec.travelTotal, 21);
  assert.equal(rec.grandTotal, 143.5);
  assert.equal(rec.loyaltyMember?.uid, 'uid-cust-1');
  assert.ok(rec.invoiceRows.some((r) => r.label.includes('Motor Oil') && r.amount === 42));
  assert.ok(rec.invoiceRows.some((r) => r.label.includes('Oil Filter') && r.detail?.includes('FL-2062-A')));
  assert.ok(rec.invoiceRows.some((r) => r.label.includes('Engine Air Filter') && r.amount === 18));
  assert.ok(rec.invoiceRows.some((r) => r.isTravel && r.amount === 21));
});

test('computeAccountingSummary separates completed revenue, active pipeline, and average completed ticket', () => {
  const records = buildAccountingRecords([
    makeAppt({ id: 'a1', status: 'Completed', laborPrice: 50, partsQuote: 70, finalTravelFee: 21, totalQuote: 141 }),
    makeAppt({ id: 'a2', code: 'STS-4822', status: 'Completed', laborPrice: 35, partsQuote: 45, finalTravelFee: 0, calculatedTravelFee: 0, distanceMiles: 3, distanceFromBaseMiles: 3, billableTravelMiles: 0, totalQuote: 80 }),
    makeAppt({ id: 'a3', code: 'STS-4823', status: 'Confirmed', laborPrice: 50, partsQuote: 60, finalTravelFee: 0, calculatedTravelFee: 0, distanceMiles: 2, distanceFromBaseMiles: 2, billableTravelMiles: 0, totalQuote: 110 }),
    makeAppt({ id: 'a4', code: 'STS-4824', status: 'Estimate Requested', laborPrice: 50, partsQuote: null, totalQuote: null, finalTravelFee: 0, calculatedTravelFee: 0, distanceMiles: 4, distanceFromBaseMiles: 4, billableTravelMiles: 0 }),
    makeAppt({ id: 'a5', code: 'STS-4825', status: 'Cancelled', laborPrice: 35, partsQuote: 40, totalQuote: 75 }),
  ]);

  const summary = computeAccountingSummary(records);
  assert.equal(summary.totalRecords, 5);
  assert.equal(summary.completedCount, 2);
  assert.equal(summary.activePipelineCount, 1);
  assert.equal(summary.estimateOnlyCount, 1);
  assert.equal(summary.declinedOrCancelledCount, 1);
  assert.equal(summary.completedRevenue, 221);
  assert.equal(summary.completedLabor, 85);
  assert.equal(summary.completedParts, 115);
  assert.equal(summary.completedTravel, 21);
  assert.equal(summary.activePipelineRevenue, 110);
  assert.equal(summary.averageCompletedTicket, 110.5);
});

test('filterAndSortAccountingRecords filters by status, date range, search query, and sorts cleanly', () => {
  const records = buildAccountingRecords([
    makeAppt({
      id: 'old',
      code: 'STS-1001',
      customerName: 'Alex Old',
      date: '2025-11-05',
      createdAt: Date.parse('2025-11-01T10:00:00Z'),
      status: 'Completed',
      totalQuote: 95,
    }),
    makeAppt({
      id: 'recent-high',
      code: 'STS-2002',
      customerName: 'Taylor High',
      date: '2026-12-11',
      createdAt: Date.parse('2026-12-10T10:00:00Z'),
      status: 'Quoted',
      totalQuote: 215,
    }),
    makeAppt({
      id: 'declined',
      code: 'STS-3003',
      customerName: 'Casey Declined',
      date: '2026-12-12',
      createdAt: Date.parse('2026-12-12T10:00:00Z'),
      status: 'Quote Declined',
      totalQuote: 130,
    }),
  ]);

  const refDate = new Date('2026-12-14T12:00:00Z');

  const thisMonth = filterAndSortAccountingRecords(records, {
    status: 'All',
    dateRange: 'this-month',
    searchQuery: '',
    sortBy: 'amount-desc',
    referenceDate: refDate,
  });
  assert.deepEqual(
    thisMonth.map((r) => r.id),
    ['recent-high', 'declined']
  );

  const declinedOnly = filterAndSortAccountingRecords(records, {
    status: 'DeclinedOrCancelled',
    dateRange: 'all',
    searchQuery: 'STS-3003',
    sortBy: 'newest',
    referenceDate: refDate,
  });
  assert.deepEqual(
    declinedOnly.map((r) => r.id),
    ['declined']
  );
});

test('buildAccountingCsv escapes commas, quotes, and spreadsheet formula prefixes safely', () => {
  const rec = buildAccountingRecord(
    makeAppt({
      customerName: '=CMD("calc"), "Bob"',
      notes: 'Line 1, with comma',
    })
  );
  const csv = buildAccountingCsv([rec]);
  const lines = csv.split('\r\n');
  assert.equal(lines.length, 2);
  assert.ok(lines[0].startsWith('Invoice #,Confirmation Code,Status'));
  assert.ok(lines[1].includes('"\'=CMD(""calc""), ""Bob"""'));
  assert.ok(lines[1].includes('"Line 1, with comma"'));
});

test('buildPrintableReceiptHtml escapes untrusted text and renders full itemized receipt details', () => {
  const rec = buildAccountingRecord(
    makeAppt({
      customerName: 'Jordan <script>alert(1)</script>',
      mechanicNote: 'Torque drain plug to 20 ft-lbs & verify no leaks',
    }),
    [sampleMember]
  );
  const html = buildPrintableReceiptHtml(rec, { mechanicName: 'Ryan Greaux' });
  assert.doesNotMatch(html, /<script>alert\(1\)<\/script>/);
  assert.match(html, /Jordan &lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.match(html, /INV-4821/);
  assert.match(html, /FL-2062-A/);
  assert.match(html, /\$143\.50/);
  assert.match(html, /Driveway Rewards Member/);
  assert.match(html, /REF991/);
});
