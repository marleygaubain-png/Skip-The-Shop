import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Appointment, BookedSlot } from '../types/booking';
import {
  buildQuoteEmailHref,
  buildQuoteSmsBody,
  buildQuoteSmsHref,
  classifyScheduleSlot,
  computeOwnerKpis,
  computeQuoteTotal,
  filterOwnerAppointments,
  sanitizeBrandingInput,
  shiftDateString,
  splitBioParagraphs,
} from './ownerLogic';
import { getAvailableSlotsForDate } from './bookingLogic';
import {
  BRANDING_LIMITS,
  DEFAULT_MECHANIC_BIO,
  OWNER_BLOCK_APPOINTMENT_ID,
} from './constants';

function makeAppt(overrides: Partial<Appointment>): Appointment {
  return {
    id: 'appt-1',
    code: 'STS-1001',
    customerUid: 'uid-1',
    customerName: 'Jordan Vance',
    phone: '(801) 555-0192',
    email: 'jordan@example.com',
    address: '1234 Main St, Riverton, UT 84065',
    distanceFromBaseMiles: 4.8,
    date: '2026-06-10',
    timeFrame: '9:00 AM',
    vin: '1FTEW1EP5JFA12345',
    year: '2018',
    make: 'Ford',
    model: 'F-150',
    engine: '2.7L V6 Turbo',
    driveType: '4WD',
    fuelType: 'Gasoline',
    mileage: 64000,
    packageType: 'Full Service Package',
    laborPrice: 50,
    oilType: 'Full Synthetic',
    partsOption: 'Quote oil & filter for my vehicle',
    addons: [],
    notes: '',
    notifySms: true,
    notifyEmail: true,
    partsQuote: null,
    totalQuote: null,
    mechanicNote: '',
    customerDeclineNote: '',
    status: 'Estimate Requested',
    quoteUpdatedAt: null,
    createdAt: 1000,
    updatedAt: 1000,
    ...overrides,
  };
}

describe('ownerLogic — KPIs, Filters & Dispatch', () => {
  it('computes accurate KPI counts and completed revenue', () => {
    const items: Appointment[] = [
      makeAppt({ id: 'a1', status: 'Estimate Requested' }),
      makeAppt({ id: 'a2', status: 'Estimate Requested' }),
      makeAppt({ id: 'a3', status: 'Quoted', partsQuote: 45, totalQuote: 95 }),
      makeAppt({ id: 'a4', status: 'Confirmed', partsQuote: 40, totalQuote: 90 }),
      makeAppt({ id: 'a5', status: 'En Route', partsQuote: 30, totalQuote: 80 }),
      makeAppt({ id: 'a6', status: 'Completed', partsQuote: 48.5, totalQuote: 98.5 }),
      makeAppt({ id: 'a7', status: 'Completed', laborPrice: 35, totalQuote: null }),
      makeAppt({ id: 'a8', status: 'Cancelled' }),
    ];

    const kpis = computeOwnerKpis(items);
    assert.equal(kpis.needsQuoteCount, 2);
    assert.equal(kpis.awaitingApprovalCount, 1);
    assert.equal(kpis.confirmedUpcomingCount, 2);
    assert.equal(kpis.completedCount, 2);
    assert.equal(kpis.completedRevenue, 133.5);
  });

  it('filters by status pill (including combined Declined/Cancelled) and multi-field search', () => {
    const items = [
      makeAppt({ id: 'a1', code: 'STS-2001', customerName: 'Alex Miller', status: 'Quoted' }),
      makeAppt({ id: 'a2', code: 'STS-2002', customerName: 'Sam Rivera', status: 'Quote Declined', vin: '2HKRW2H58LH601234' }),
      makeAppt({ id: 'a3', code: 'STS-2003', customerName: 'Chris Taylor', status: 'Cancelled', phone: '385-555-7788' }),
    ];

    assert.equal(filterOwnerAppointments(items, 'DeclinedOrCancelled', '').length, 2);
    assert.equal(filterOwnerAppointments(items, 'All', '2HKRW2H58LH601234').length, 1);
    assert.equal(filterOwnerAppointments(items, 'All', '5557788')[0]?.id, 'a3');
    assert.equal(filterOwnerAppointments(items, 'Quoted', 'Alex')[0]?.id, 'a1');
    assert.equal(filterOwnerAppointments(items, 'Confirmed', '').length, 0);
  });

  it('builds dynamic SMS and Email quote links with itemized math', () => {
    assert.equal(computeQuoteTotal(50, 42.75), 92.75);
    const sms = buildQuoteSmsHref({
      phone: '(385) 555-0144',
      customerName: 'Taylor Brooks',
      code: 'STS-4421',
      vehicleTitle: '2020 Honda CR-V',
      date: '2026-06-12',
      timeFrame: '10:00 AM',
      laborPrice: 50,
      partsQuote: 39.5,
      mechanicNote: 'Includes OEM filter',
    });
    assert.ok(sms.startsWith('sms:3855550144?body='));
    const decodedSms = decodeURIComponent(sms.split('?body=')[1]);
    assert.ok(decodedSms.includes('$92.75') === false);
    assert.ok(decodedSms.includes('$89.50'));
    assert.ok(decodedSms.includes('STS-4421'));

    const email = buildQuoteEmailHref({
      email: 'taylor@example.com',
      customerName: 'Taylor Brooks',
      code: 'STS-4421',
      vehicleTitle: '2020 Honda CR-V',
      date: '2026-06-12',
      timeFrame: '10:00 AM',
      laborPrice: 35,
      partsQuote: 0,
    });
    assert.ok(email.startsWith('mailto:taylor%40example.com?subject='));
    assert.ok(decodeURIComponent(email).includes('$35.00'));
    assert.ok(
      decodeURIComponent(email).includes(
        'Mobile Dispatch & Travel: $0.00 (Included — 5-Mile Local Zone)'
      )
    );
  });

  it('includes extended and waived travel fee lines and Grand Total in SMS and email quote templates', () => {
    assert.equal(computeQuoteTotal(50, 35, 10.5), 95.5);

    const extendedSms = buildQuoteSmsBody({
      customerName: 'Jordan Vance',
      code: 'STS-5010',
      vehicleTitle: '2021 Toyota RAV4',
      date: '2026-07-10',
      timeFrame: '11:00 AM',
      laborPrice: 50,
      partsQuote: 35,
      finalTravelFee: 10.5,
      travelFeeWaived: false,
      billableTravelMiles: 3.5,
      travelRatePerMile: 3,
    });
    assert.ok(
      extendedSms.includes(
        'Extended Mobile Travel: $10.50 (3.5 mi beyond 5-mi free zone @ $3.00/mi)'
      )
    );
    assert.ok(extendedSms.includes('Total $95.50'));

    const waivedSms = buildQuoteSmsBody({
      customerName: 'Jordan Vance',
      code: 'STS-5011',
      vehicleTitle: '2021 Toyota RAV4',
      date: '2026-07-10',
      timeFrame: '11:00 AM',
      laborPrice: 50,
      partsQuote: 35,
      finalTravelFee: 0,
      travelFeeWaived: true,
      billableTravelMiles: 3.5,
      travelRatePerMile: 3,
    });
    assert.ok(waivedSms.includes('Mobile Travel Fee: $0.00 (Waived)'));
    assert.ok(waivedSms.includes('Total $85.00'));

    const extendedEmail = decodeURIComponent(
      buildQuoteEmailHref({
        email: 'jordan@example.com',
        customerName: 'Jordan Vance',
        code: 'STS-5010',
        vehicleTitle: '2021 Toyota RAV4',
        date: '2026-07-10',
        timeFrame: '11:00 AM',
        laborPrice: 50,
        partsQuote: 35,
        finalTravelFee: 10.5,
        travelFeeWaived: false,
        billableTravelMiles: 3.5,
        travelRatePerMile: 3,
      })
    );
    assert.ok(
      extendedEmail.includes(
        'Extended Mobile Travel: $10.50 (3.5 mi beyond 5-mi free zone @ $3.00/mi)'
      )
    );
    assert.ok(extendedEmail.includes('Estimated Total: $95.50'));
  });
});

describe('ownerLogic — Hourly Schedule, Date Shifting & Branding Sync', () => {
  it('shifts YYYY-MM-DD dates accurately across month boundaries', () => {
    assert.equal(shiftDateString('2026-06-30', 1), '2026-07-01');
    assert.equal(shiftDateString('2026-07-01', -1), '2026-06-30');
  });

  it('classifies schedule slots across confirmed, blocked, pending, and open states and hides blocked slots from customers', () => {
    const date = '2026-06-15';
    const appts: Appointment[] = [
      makeAppt({ id: 'a-conf', date, timeFrame: '9:00 AM', status: 'Confirmed' }),
      makeAppt({ id: 'a-pend', date, timeFrame: '11:00 AM', status: 'Quoted' }),
    ];
    const slots: BookedSlot[] = [
      {
        id: `${date}_10-00-AM`,
        date,
        timeFrame: '10:00 AM',
        appointmentId: OWNER_BLOCK_APPOINTMENT_ID,
        status: 'Blocked',
        updatedAt: 1000,
      },
    ];

    assert.equal(classifyScheduleSlot(date, '9:00 AM', appts, slots).kind, 'confirmed');
    assert.equal(classifyScheduleSlot(date, '10:00 AM', appts, slots).kind, 'blocked');
    assert.equal(classifyScheduleSlot(date, '11:00 AM', appts, slots).kind, 'pending');
    assert.equal(classifyScheduleSlot(date, '12:00 PM', appts, slots).kind, 'open');

    // Customer availability must automatically hide both Confirmed (9 AM) and Owner-Blocked (10 AM)
    const customerOpen = getAvailableSlotsForDate(date, appts, slots);
    assert.equal(customerOpen.includes('9:00 AM'), false);
    assert.equal(customerOpen.includes('10:00 AM'), false);
    assert.equal(customerOpen.includes('11:00 AM'), true);
    assert.equal(customerOpen.includes('12:00 PM'), true);
  });

  it('enforces Firestore blueprint size limits when sanitizing branding & mechanic profile', () => {
    const clean = sanitizeBrandingInput({
      logoDataUrl: 'data:image/png;base64,AAAA',
      bannerDataUrl: 'x'.repeat(BRANDING_LIMITS.bannerMaxLength + 10),
      mechanicPhotoDataUrl: 'y'.repeat(BRANDING_LIMITS.mechanicPhotoMaxLength + 10),
      heroHeadline: 'H'.repeat(200),
      heroSubheadline: 'S'.repeat(250),
      mechanicName: 'R'.repeat(120),
      mechanicBio: 'B'.repeat(BRANDING_LIMITS.mechanicBioMax + 50),
      updatedAt: 12345,
    });
    assert.equal(clean.logoDataUrl, 'data:image/png;base64,AAAA');
    assert.equal(clean.bannerDataUrl, '');
    assert.equal(clean.mechanicPhotoDataUrl, '');
    assert.equal(clean.heroHeadline.length, BRANDING_LIMITS.headlineMax);
    assert.equal(clean.heroSubheadline.length, BRANDING_LIMITS.subheadlineMax);
    assert.equal(clean.mechanicName?.length, BRANDING_LIMITS.mechanicNameMax);
    assert.equal(clean.mechanicBio?.length, BRANDING_LIMITS.mechanicBioMax);

    const validPhoto = sanitizeBrandingInput({
      mechanicPhotoDataUrl: 'data:image/jpeg;base64,/9j/4AAQ',
      mechanicName: '  Ryan Greaux  ',
      mechanicBio: 'First paragraph.\n\nSecond paragraph.',
    });
    assert.equal(validPhoto.mechanicPhotoDataUrl, 'data:image/jpeg;base64,/9j/4AAQ');
    assert.equal(validPhoto.mechanicName, 'Ryan Greaux');
    assert.deepEqual(splitBioParagraphs(validPhoto.mechanicBio || ''), [
      'First paragraph.',
      'Second paragraph.',
    ]);
    assert.equal(splitBioParagraphs(DEFAULT_MECHANIC_BIO).length, 5);
  });
});
