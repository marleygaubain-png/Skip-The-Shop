import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBrandedQuoteEmail,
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
      resolveEmailLogoUrl('', 'https://skiptheshopllc.vercel.app/'),
      `https://skiptheshopllc.vercel.app${BRAND_LOGO_URL}`
    );
    assert.equal(
      resolveEmailLogoUrl('data:image/png;base64,AAA', 'https://skiptheshopllc.vercel.app'),
      'data:image/png;base64,AAA'
    );
  });

  it('includes the brand logo in the header AND next to Ryan Greaux, Owner in the signature', () => {
    const logoUrl = 'https://skiptheshopllc.vercel.app/assets/logo.png';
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
      siteUrl: 'https://skiptheshopllc.vercel.app',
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
});
