import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBrandedQuoteEmail,
  buildStatusUpdateEmail,
  escapeHtml,
  resolveEmailLogoUrl,
} from './quoteEmailTemplate';
import { BRAND_LOGO_URL } from './constants';

describe('quoteEmailTemplate — Branded HTML Email & Signature', () => {
  it('escapes HTML special characters safely to prevent XSS in email bodies', () => {
    assert.equal(
      escapeHtml('<script>alert("x")</script> & \'test\''),
      '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &#39;test&#39;'
    );
  });

  it('resolves absolute HTTPS logo URLs for customer inboxes while respecting custom logos', () => {
    assert.equal(
      resolveEmailLogoUrl('', 'https://www.skiptheshop.site/'),
      `https://www.skiptheshop.site${BRAND_LOGO_URL}`
    );
    assert.equal(
      resolveEmailLogoUrl('', ''),
      `https://www.skiptheshop.site${BRAND_LOGO_URL}`
    );
    assert.equal(
      resolveEmailLogoUrl('', 'http://localhost:3000'),
      `https://www.skiptheshop.site${BRAND_LOGO_URL}`
    );
    assert.equal(
      resolveEmailLogoUrl('data:image/png;base64,AAA', 'https://www.skiptheshop.site'),
      'data:image/png;base64,AAA'
    );
  });

  it('includes the brand logo in the header AND next to Ryan Greaux, Owner in the signature', () => {
    const logoUrl = 'https://www.skiptheshop.site/assets/logo.png';
    const built = buildBrandedQuoteEmail({
      email: 'jordan@example.com',
      customerName: 'Jordan <Test>',
      code: 'STS-7721',
      vehicleTitle: '2020 Honda CR-V',
      engine: '1.5L I4 Turbo',
      address: '13400 S 5600 W, Herriman, UT',
      date: '2026-06-18',
      timeFrame: '10:00 AM',
      packageType: 'Full Service Package',
      oilType: 'Full Synthetic',
      partsOption: 'Quote oil & filter for my vehicle',
      partBrandPreferences: 'Oil: Mobil 1; Oil Filter: OEM / Factory Genuine',
      addons: ['Engine Air Filter Replacement ($0 FREE Labor)'],
      laborPrice: 50,
      partsQuote: 42.5,
      mechanicNote: 'Includes 5W-30 Full Synthetic + OEM filter.',
      logoUrl,
      siteUrl: 'https://www.skiptheshop.site',
    });

    assert.equal(built.total, 92.5);
    assert.ok(built.subject.includes('STS-7721'));
    assert.ok(built.subject.includes('$92.50'));

    // Logo appears twice: once in top branded header and once right next to Ryan Greaux, Owner signature
    const logoOccurrences = built.html.split(logoUrl).length - 1;
    assert.equal(logoOccurrences, 2);

    // Signature contains "Ryan Greaux, Owner"
    assert.ok(built.html.includes('Ryan Greaux, <span style="color:#C8102E;">Owner</span>'));
    assert.ok(built.plainText.includes('Ryan Greaux, Owner'));

    // Escaped customer name & itemized details
    assert.ok(!built.html.includes('Jordan <Test>'));
    assert.ok(built.html.includes('Hi Jordan, your quote is ready!'));
    assert.ok(built.html.includes('$50.00'));
    assert.ok(built.html.includes('$42.50'));
    assert.ok(built.html.includes('$92.50'));
    assert.ok(built.html.includes('Mobil 1'));
    assert.ok(built.html.includes('Engine Air Filter Replacement ($0 FREE Labor)'));

    // Valid unsent EML multipart output
    assert.ok(built.eml.includes('X-Unsent: 1'));
    assert.ok(built.eml.includes('Content-Type: text/html; charset="UTF-8"'));
  });

  it('uses only paste-safe light surfaces (never dark blue backgrounds behind text) so copied emails stay readable in Gmail/Outlook', () => {
    const built = buildBrandedQuoteEmail({
      email: 'jordan@example.com',
      customerName: 'Jordan Smith',
      code: 'STS-7799',
      vehicleTitle: '2021 Toyota RAV4',
      date: '2026-06-20',
      timeFrame: '11:00 AM',
      packageType: 'Full Service Package',
      laborPrice: 50,
      partsQuote: 38,
      siteUrl: 'https://www.skiptheshop.site',
    });

    for (const forbiddenDarkBg of [
      'background-color:#1B2A4A',
      'background-color:#0F1C36',
      'background-color:#131F38',
      'bgcolor="#1B2A4A"',
      'bgcolor="#0F1C36"',
      'bgcolor="#131F38"',
    ]) {
      assert.equal(
        built.html.includes(forbiddenDarkBg),
        false,
        `Found dark background ${forbiddenDarkBg} that causes black-on-dark-blue paste contrast bug`
      );
      assert.equal(
        built.clipboardHtml.includes(forbiddenDarkBg),
        false,
        `Found dark background ${forbiddenDarkBg} in clipboardHtml`
      );
    }

    assert.ok(!built.clipboardHtml.includes('<!DOCTYPE html>'));
    assert.ok(built.clipboardHtml.includes('SKIP THE SHOP'));
    assert.ok(built.clipboardHtml.includes('Itemized Pricing Breakdown'));
  });

  it('builds paste-safe branded status update emails for Confirmed, En Route, Completed, and Cancelled', () => {
    const statuses = ['Confirmed', 'En Route', 'Completed', 'Cancelled'] as const;
    for (const status of statuses) {
      const built = buildStatusUpdateEmail({
        email: 'casey@example.com',
        customerName: 'Casey <Lee>',
        code: 'STS-5050',
        status,
        vehicleTitle: '2019 Ford F-150',
        address: '5020 W Main St, Herriman, UT',
        date: '2026-08-12',
        timeFrame: '2:00 PM',
        packageType: 'Full Service Package',
        oilType: 'Full Synthetic',
        totalQuote: 98.5,
        siteUrl: 'https://www.skiptheshop.site',
      });

      assert.equal(built.to, 'casey@example.com');
      assert.ok(built.subject.includes('STS-5050'));
      assert.ok(built.html.includes(`Status: ${status}`));
      assert.ok(built.html.includes('2019 Ford F-150'));
      assert.ok(built.html.includes('$98.50'));
      assert.ok(!built.html.includes('Casey <Lee>'));
      assert.ok(!built.html.includes('background-color:#1B2A4A'));
      assert.ok(built.plainText.includes('Ryan Greaux, Owner'));
    }
  });

  it('renders itemized oil quarts/weight, custom Other brand, air filter, and separate left/right wiper blades', () => {
    const built = buildBrandedQuoteEmail({
      email: 'alex@example.com',
      customerName: 'Alex Carter',
      code: 'STS-8842',
      vehicleTitle: '2020 Honda CR-V EX',
      date: '2026-07-02',
      timeFrame: '9:00 AM',
      packageType: 'Full Service Package',
      oilType: 'Full Synthetic',
      partsOption: 'Quote oil & filter for my vehicle',
      addons: [
        'Engine Air Filter Replacement ($0 FREE Labor)',
        'Wiper Blade Replacement ($0 FREE Labor)',
      ],
      airFilterSupply: 'mechanic',
      wiperSupply: 'mechanic',
      laborPrice: 50,
      partsQuote: 105,
      quoteLineItems: {
        oil: {
          included: true,
          quarts: '4.7',
          viscosity: '0W-20',
          brand: 'Other (Specify Brand)',
          customBrand: 'Kirkland Full Synthetic',
          cost: 28.5,
        },
        oilFilter: {
          included: true,
          brand: 'OEM / Factory Genuine',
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
          brand: 'Rain-X',
          customBrand: '',
          partNumber: '5079274-2',
          cost: 18.75,
        },
      },
    });

    assert.equal(built.total, 155);
    assert.ok(built.html.includes('4.7 qt'));
    assert.ok(built.html.includes('0W-20'));
    assert.ok(built.html.includes('Kirkland Full Synthetic'));
    assert.ok(built.html.includes('15400-PLM-A02'));
    assert.ok(built.html.includes('Wiper Blade — Left (Driver Side)'));
    assert.ok(built.html.includes('Wiper Blade — Right (Passenger Side)'));
    assert.ok(built.html.includes('Size 26&quot;'));
    assert.ok(built.html.includes('Size 16&quot;'));
    assert.ok(built.plainText.includes('Kirkland Full Synthetic'));
    assert.ok(built.plainText.includes('Wiper Blade — Left (Driver Side)'));
    assert.ok(built.plainText.includes('Wiper Blade — Right (Passenger Side)'));
  });

  it('includes itemized extended, local included, and waived travel lines in HTML, plain text, and Grand Total', () => {
    const extended = buildBrandedQuoteEmail({
      email: 'morgan@example.com',
      customerName: 'Morgan Reid',
      code: 'STS-9101',
      vehicleTitle: '2022 Subaru Outback',
      date: '2026-08-05',
      timeFrame: '1:00 PM',
      packageType: 'Full Service Package',
      oilType: 'Full Synthetic',
      partsOption: 'Quote oil & filter for my vehicle',
      addons: [],
      laborPrice: 50,
      partsQuote: 40,
      distanceMiles: 8.5,
      billableTravelMiles: 3.5,
      travelRatePerMile: 3,
      finalTravelFee: 10.5,
      travelFeeWaived: false,
      isOutsideStandardRadius: false,
    });
    assert.equal(extended.total, 100.5);
    assert.ok(extended.subject.includes('$100.50'));
    assert.ok(extended.html.includes('Extended Mobile Travel'));
    assert.ok(extended.html.includes('3.5 mi beyond 5-mi free zone @ $3.00/mi'));
    assert.ok(extended.html.includes('$10.50'));
    assert.ok(
      extended.plainText.includes(
        'Extended Mobile Travel: $10.50 (3.5 mi beyond 5-mi free zone @ $3.00/mi)'
      )
    );

    const waived = buildBrandedQuoteEmail({
      email: 'morgan@example.com',
      customerName: 'Morgan Reid',
      code: 'STS-9102',
      vehicleTitle: '2022 Subaru Outback',
      date: '2026-08-05',
      timeFrame: '2:00 PM',
      packageType: 'Full Service Package',
      oilType: 'Full Synthetic',
      partsOption: 'Quote oil & filter for my vehicle',
      addons: [],
      laborPrice: 50,
      partsQuote: 40,
      distanceMiles: 8.5,
      billableTravelMiles: 3.5,
      travelRatePerMile: 3,
      finalTravelFee: 0,
      travelFeeWaived: true,
      isOutsideStandardRadius: false,
    });
    assert.equal(waived.total, 90);
    assert.ok(waived.html.includes('Mobile Travel Fee'));
    assert.ok(waived.html.includes('Waived'));
    assert.ok(waived.plainText.includes('Mobile Travel Fee: $0.00 (Waived)'));

    const localFree = buildBrandedQuoteEmail({
      email: 'morgan@example.com',
      customerName: 'Morgan Reid',
      code: 'STS-9103',
      vehicleTitle: '2022 Subaru Outback',
      date: '2026-08-05',
      timeFrame: '3:00 PM',
      packageType: 'Basic Service',
      oilType: 'Full Synthetic',
      partsOption: "I'm providing my own oil & filter",
      addons: [],
      laborPrice: 35,
      partsQuote: 0,
      distanceMiles: 4.2,
      billableTravelMiles: 0,
      travelRatePerMile: 3,
      finalTravelFee: 0,
      travelFeeWaived: false,
      isOutsideStandardRadius: false,
    });
    assert.equal(localFree.total, 35);
    assert.ok(localFree.html.includes('Mobile Dispatch &amp; Travel'));
    assert.ok(localFree.html.includes('Included — 5-Mile Local Zone'));
    assert.ok(
      localFree.plainText.includes(
        'Mobile Dispatch & Travel: $0.00 (Included — 5-Mile Local Zone)'
      )
    );
  });
});


