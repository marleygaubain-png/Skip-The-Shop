import type { PartSupplySource, QuoteLineItems } from '../types/booking';
import { buildFormattedInvoiceRows, formatCurrency } from './bookingLogic';
import {
  BRAND_LOGO_URL,
  BUSINESS_PHONE_DISPLAY,
  BUSINESS_PHONE_HREF,
  DEFAULT_MECHANIC_NAME,
} from './constants';
import { computeQuoteTotal } from './ownerLogic';
import { formatCustomerTravelLine } from './travelFeeLogic';

export interface QuoteEmailParams {
  email: string;
  customerName: string;
  code: string;
  vehicleTitle: string;
  engine?: string;
  address?: string;
  date: string;
  timeFrame: string;
  packageType?: string;
  oilType?: string;
  partsOption?: string;
  airFilterSupply?: PartSupplySource;
  wiperSupply?: PartSupplySource;
  partBrandPreferences?: string;
  addons?: string[];
  laborPrice: number;
  partsQuote: number;
  finalTravelFee?: number;
  travelFeeWaived?: boolean;
  billableTravelMiles?: number;
  travelRatePerMile?: number;
  distanceMiles?: number | null;
  isOutsideStandardRadius?: boolean;
  quoteLineItems?: QuoteLineItems | null;
  mechanicNote?: string;
  ownerName?: string;
  logoUrl?: string;
  siteUrl?: string;
}

export interface BuiltQuoteEmail {
  to: string;
  subject: string;
  html: string;
  plainText: string;
  eml: string;
  total: number;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function resolveEmailLogoUrl(customLogoDataUrl?: string, origin?: string): string {
  const trimmedCustom = (customLogoDataUrl || '').trim();
  if (
    trimmedCustom.startsWith('https://') ||
    trimmedCustom.startsWith('http://') ||
    trimmedCustom.startsWith('data:image/')
  ) {
    return trimmedCustom;
  }
  const cleanOrigin = (origin || '').trim().replace(/\/+$/, '');
  if (cleanOrigin) {
    return `${cleanOrigin}${BRAND_LOGO_URL}`;
  }
  return BRAND_LOGO_URL;
}

export function buildBrandedQuoteEmail(params: QuoteEmailParams): BuiltQuoteEmail {
  const travelFee = params.finalTravelFee ?? 0;
  const total = computeQuoteTotal(params.laborPrice, params.partsQuote, travelFee);
  const ownerName = (params.ownerName || '').trim() || DEFAULT_MECHANIC_NAME;
  const customerDisplay = params.customerName.trim() || 'Valued Customer';
  const firstName = customerDisplay.split(/\s+/)[0] || 'there';
  const subject = `Your Mobile Oil Change Quote (${params.code}) — $${formatCurrency(total)} Total | Skip The Shop L.L.C.`;
  const logoSrc = params.logoUrl || BRAND_LOGO_URL;
  const rawSiteUrl = (params.siteUrl || '').trim().replace(/\/+$/, '');
  const cleanSiteUrl = /localhost|127\.0\.0\.1/i.test(rawSiteUrl) ? '' : rawSiteUrl;
  const siteDisplay = cleanSiteUrl
    ? cleanSiteUrl.replace(/^https?:\/\//i, '')
    : 'Skip The Shop L.L.C.';

  const safeCustomer = escapeHtml(firstName);
  const safeCode = escapeHtml(params.code);
  const safeVehicle = escapeHtml(params.vehicleTitle || 'Your Vehicle');
  const safeEngine = escapeHtml((params.engine || '').trim());
  const safeAddress = escapeHtml((params.address || '').trim());
  const safeDate = escapeHtml(params.date || 'TBD');
  const safeTime = escapeHtml(params.timeFrame || 'TBD');
  const safePackage = escapeHtml(params.packageType || 'Mobile Oil Change Service');
  const safeOilType = escapeHtml(params.oilType || '');
  const safeBrandPrefs = escapeHtml((params.partBrandPreferences || '').trim());
  const safeNote = escapeHtml((params.mechanicNote || '').trim());
  const safeOwnerName = escapeHtml(ownerName);
  const safeLogoSrc = escapeHtml(logoSrc);
  const safePhone = escapeHtml(BUSINESS_PHONE_DISPLAY);
  const safeSiteUrl = escapeHtml(cleanSiteUrl);
  const safeSiteDisplay = escapeHtml(siteDisplay);

  const addons = (params.addons || []).filter((a) => a.trim().length > 0);
  const invoiceRows = buildFormattedInvoiceRows({
    packageType: params.packageType || 'Mobile Oil Change Service',
    laborPrice: params.laborPrice,
    oilType: params.oilType,
    partsOption: params.partsOption,
    addons,
    airFilterSupply: params.airFilterSupply,
    wiperSupply: params.wiperSupply,
    partsQuote: params.partsQuote,
    quoteLineItems: params.quoteLineItems ?? null,
    finalTravelFee: travelFee,
    travelFeeWaived: Boolean(params.travelFeeWaived),
    billableTravelMiles: params.billableTravelMiles ?? 0,
    travelRatePerMile: params.travelRatePerMile,
  });

  const itemizedRowsHtml = invoiceRows
    .map((row) => {
      const amountDisplay = row.isFreeLabor
        ? '<span style="color:#047857;font-weight:800;">$0.00 FREE</span>'
        : row.isTravel && row.amount === 0
          ? `<span style="color:#047857;font-weight:800;">$0.00</span>`
          : row.isCustomerSupplied
            ? '<span style="color:#475569;font-weight:700;">$0.00</span>'
            : `$${formatCurrency(row.amount)}`;
      const badgeHtml =
        row.isTravel && row.badge
          ? `<span style="display:inline-block;margin-left:6px;padding:2px 8px;border-radius:999px;background-color:#ECFDF5;border:1px solid #A7F3D0;color:#047857;font-size:11px;font-weight:700;">${escapeHtml(row.badge)}</span>`
          : '';
      return `<tr>
        <td style="padding:10px 0;border-bottom:1px solid #E2E8F0;font-size:14px;color:#334155;vertical-align:top;">
          <strong style="color:#1B2A4A;">${escapeHtml(row.label)}</strong>${badgeHtml}
          ${
            row.detail && !row.badge
              ? `<div style="font-size:12px;color:#64748B;margin-top:2px;">${escapeHtml(row.detail)}</div>`
              : ''
          }
        </td>
        <td style="padding:10px 0;border-bottom:1px solid #E2E8F0;font-size:15px;font-weight:700;color:#1B2A4A;text-align:right;white-space:nowrap;vertical-align:top;">
          ${amountDisplay}
        </td>
      </tr>`;
    })
    .join('\n');

  const brandPrefsHtml = safeBrandPrefs
    ? `<tr>
        <td colspan="2" style="padding:12px 14px;background-color:#FFFBEB;border:1px solid #FDE68A;border-radius:8px;font-size:12px;line-height:1.5;color:#78350F;">
          <strong style="color:#1B2A4A;">Requested Part Brand Preferences (Subject to Availability):</strong> ${safeBrandPrefs}
        </td>
      </tr>
      <tr><td colspan="2" style="height:10px;"></td></tr>`
    : '';

  const mechanicNoteHtml = safeNote
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 22px 0;background-color:#F8FAFC;border:1px solid #CBD5E1;border-radius:10px;">
        <tr>
          <td style="padding:14px 18px;">
            <div style="font-size:11px;font-weight:700;letter-spacing:1.1px;text-transform:uppercase;color:#C8102E;margin-bottom:5px;">
              Note From Your Mechanic
            </div>
            <div style="font-size:14px;line-height:1.6;color:#1E293B;">
              ${safeNote}
            </div>
          </td>
        </tr>
      </table>`
    : '';

  const ctaButtonHtml = cleanSiteUrl
    ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 auto 12px auto;">
        <tr>
          <td align="center" bgcolor="#C8102E" style="border-radius:10px;">
            <a href="${safeSiteUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:13px 26px;font-family:Arial,Helvetica,sans-serif;font-size:14px;font-weight:700;color:#FFFFFF;text-decoration:none;letter-spacing:0.2px;">
              Review &amp; Confirm in My Appointments &rarr;
            </a>
          </td>
        </tr>
      </table>`
    : '';

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#EEF2F6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1E293B;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#EEF2F6;padding:24px 12px;">
    <tr>
      <td align="center">
        <!-- Main Branded Email Container -->
        <table role="presentation" width="620" cellpadding="0" cellspacing="0" border="0" style="max-width:620px;width:100%;background-color:#FFFFFF;border-radius:16px;overflow:hidden;border:1px solid #CBD5E1;box-shadow:0 8px 24px rgba(15,23,42,0.08);">
          <!-- Crimson Top Accent Bar -->
          <tr>
            <td style="height:5px;background-color:#C8102E;font-size:0;line-height:0;">&nbsp;</td>
          </tr>

          <!-- Dark Navy Branded Header With Shield Logo -->
          <tr>
            <td style="background-color:#1B2A4A;padding:26px 32px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td width="84" valign="middle" style="padding-right:16px;">
                    <div style="width:72px;height:72px;border-radius:50%;background-color:#FFFFFF;border:2px solid #E2E8F0;padding:4px;box-sizing:border-box;text-align:center;">
                      <img src="${safeLogoSrc}" alt="Skip The Shop L.L.C. Logo" width="60" height="60" style="display:block;width:60px;height:60px;margin:0 auto;object-fit:contain;border:0;outline:none;text-decoration:none;border-radius:50%;" />
                    </div>
                  </td>
                  <td valign="middle">
                    <div style="font-size:21px;font-weight:900;letter-spacing:0.6px;color:#FFFFFF;line-height:1.15;">
                      SKIP THE SHOP <span style="color:#F87171;">L.L.C.</span>
                    </div>
                    <div style="font-size:12px;font-weight:600;letter-spacing:1.2px;text-transform:uppercase;color:#CBD5E1;margin-top:4px;">
                      Mobile Oil Changes &middot; Licensed &amp; Insured
                    </div>
                  </td>
                  <td align="right" valign="middle" style="padding-left:12px;">
                    <div style="display:inline-block;background-color:#0F1C36;border:1px solid #3B5282;border-radius:8px;padding:7px 12px;text-align:right;">
                      <div style="font-size:10px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#94A3B8;">
                        Quote Ref
                      </div>
                      <div style="font-family:'Courier New',Courier,monospace;font-size:14px;font-weight:800;color:#FFFFFF;letter-spacing:0.5px;">
                        ${safeCode}
                      </div>
                    </div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Metallic Chrome Hairline Divider -->
          <tr>
            <td style="height:3px;background-color:#CBD5E1;font-size:0;line-height:0;">&nbsp;</td>
          </tr>

          <!-- Main Body -->
          <tr>
            <td style="padding:30px 32px 24px 32px;">
              <div style="font-size:11px;font-weight:800;letter-spacing:1.5px;text-transform:uppercase;color:#C8102E;margin-bottom:6px;">
                Itemized Mobile Service Quote
              </div>
              <h1 style="margin:0 0 12px 0;font-size:24px;font-weight:900;color:#1B2A4A;line-height:1.25;">
                Hi ${safeCustomer}, your quote is ready!
              </h1>
              <p style="margin:0 0 22px 0;font-size:15px;line-height:1.65;color:#334155;">
                Thank you for reaching out to <strong style="color:#1B2A4A;">Skip The Shop L.L.C.</strong> I have verified the specifications for your <strong style="color:#1B2A4A;">${safeVehicle}</strong> and put together your upfront, itemized mobile oil change quote below—zero hidden fees and zero waiting room.
              </p>

              <!-- Appointment & Vehicle Summary Card -->
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px 0;background-color:#F8FAFC;border:1px solid #E2E8F0;border-radius:12px;">
                <tr>
                  <td style="padding:18px 20px;">
                    <div style="font-size:11px;font-weight:800;letter-spacing:1.2px;text-transform:uppercase;color:#64748B;margin-bottom:10px;">
                      Appointment &amp; Vehicle Details
                    </div>
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                      <tr>
                        <td style="padding:5px 0;font-size:13px;color:#64748B;width:36%;">Vehicle</td>
                        <td style="padding:5px 0;font-size:13px;font-weight:700;color:#1B2A4A;text-align:right;">
                          ${safeVehicle}${safeEngine ? ` (${safeEngine})` : ''}
                        </td>
                      </tr>
                      <tr>
                        <td style="padding:5px 0;font-size:13px;color:#64748B;">Requested Window</td>
                        <td style="padding:5px 0;font-size:13px;font-weight:700;color:#C8102E;text-align:right;">
                          ${safeDate} at ${safeTime}
                        </td>
                      </tr>
                      ${
                        safeAddress
                          ? `<tr>
                              <td style="padding:5px 0;font-size:13px;color:#64748B;vertical-align:top;">Service Location</td>
                              <td style="padding:5px 0;font-size:13px;font-weight:600;color:#1E293B;text-align:right;">${safeAddress}</td>
                            </tr>`
                          : ''
                      }
                      <tr>
                        <td style="padding:5px 0;font-size:13px;color:#64748B;">Package</td>
                        <td style="padding:5px 0;font-size:13px;font-weight:700;color:#1B2A4A;text-align:right;">
                          ${safePackage}
                        </td>
                      </tr>
                      ${
                        safeOilType
                          ? `<tr>
                              <td style="padding:5px 0;font-size:13px;color:#64748B;">Oil Selection</td>
                              <td style="padding:5px 0;font-size:13px;font-weight:600;color:#1E293B;text-align:right;">${safeOilType}</td>
                            </tr>`
                          : ''
                      }
                    </table>
                  </td>
                </tr>
              </table>

              <!-- Itemized Pricing Breakdown Table -->
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 22px 0;border:1px solid #CBD5E1;border-radius:12px;overflow:hidden;">
                <tr>
                  <td colspan="2" style="background-color:#1B2A4A;padding:12px 20px;">
                    <span style="font-size:12px;font-weight:800;letter-spacing:1.2px;text-transform:uppercase;color:#FFFFFF;">
                      Itemized Pricing Breakdown
                    </span>
                  </td>
                </tr>
                <tr>
                  <td colspan="2" style="padding:14px 20px 18px 20px;">
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                      ${brandPrefsHtml}
                      ${itemizedRowsHtml}
                      <tr>
                        <td style="padding:16px 0 2px 0;font-size:16px;font-weight:900;color:#1B2A4A;">
                          Estimated Total
                        </td>
                        <td style="padding:16px 0 2px 0;font-size:22px;font-weight:900;color:#C8102E;text-align:right;white-space:nowrap;">
                          $${formatCurrency(total)}
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>

              ${mechanicNoteHtml}

              <!-- Next Steps / Confirmation Box -->
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 28px 0;background-color:#F1F5F9;border-radius:12px;border:1px solid #E2E8F0;">
                <tr>
                  <td style="padding:20px;text-align:center;">
                    <div style="font-size:14px;font-weight:800;color:#1B2A4A;margin-bottom:6px;">
                      Ready to Lock In Your Time Slot?
                    </div>
                    <p style="margin:0 0 14px 0;font-size:13px;line-height:1.55;color:#475569;">
                      Confirm or decline right inside <strong>My Appointments</strong> on our website, reply directly to this email, or call me (Call Only) at <a href="${BUSINESS_PHONE_HREF}" style="color:#C8102E;font-weight:700;text-decoration:none;">${safePhone}</a>. Payment is only collected once your service is complete.
                    </p>
                    ${ctaButtonHtml}
                  </td>
                </tr>
              </table>

              <!-- Standout Branded Signature With Logo Next To Ryan Greaux, Owner -->
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:2px solid #1B2A4A;padding-top:20px;">
                <tr>
                  <td width="88" valign="middle" style="padding-right:16px;">
                    <img src="${safeLogoSrc}" alt="Skip The Shop L.L.C. Shield Logo" width="76" height="76" style="display:block;width:76px;height:76px;object-fit:contain;border:0;outline:none;text-decoration:none;" />
                  </td>
                  <td valign="middle" style="border-left:3px solid #C8102E;padding-left:16px;">
                    <div style="font-size:18px;font-weight:900;color:#1B2A4A;line-height:1.25;">
                      ${safeOwnerName}, <span style="color:#C8102E;">Owner</span>
                    </div>
                    <div style="font-size:13px;font-weight:700;color:#334155;margin-top:3px;">
                      Skip The Shop L.L.C. &middot; Mobile Oil Changes
                    </div>
                    <div style="font-size:12px;color:#64748B;margin-top:4px;line-height:1.5;">
                      Licensed &amp; Insured &middot; Herriman, UT (20-Mile Driving Distance)<br/>
                      Call Only: <a href="${BUSINESS_PHONE_HREF}" style="color:#1B2A4A;font-weight:700;text-decoration:none;">${safePhone}</a>${
                        cleanSiteUrl
                          ? ` &middot; <a href="${safeSiteUrl}" style="color:#C8102E;font-weight:700;text-decoration:none;">${safeSiteDisplay}</a>`
                          : ''
                      }
                    </div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Quiet Navy Footer -->
          <tr>
            <td style="background-color:#131F38;padding:14px 32px;text-align:center;font-size:11px;color:#94A3B8;line-height:1.5;">
              Skip The Shop L.L.C. &middot; Skip the waiting room and never wait in line again.<br/>
              Hours: 8:00 AM &ndash; 5:00 PM Hourly Arrival Windows
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const addonsText =
    addons.length > 0 ? `Free-Labor Add-Ons: ${addons.join(', ')}\n` : '';
  const brandPrefsText = params.partBrandPreferences?.trim()
    ? `Part Brand Preferences (subject to availability): ${params.partBrandPreferences.trim()}\n`
    : '';
  const noteBlock = params.mechanicNote?.trim()
    ? `\nMechanic Note:\n${params.mechanicNote.trim()}\n`
    : '';

  const itemizedPlainLines = invoiceRows
    .map((row) => {
      if (row.isTravel) {
        return `  ${formatCustomerTravelLine({
          finalTravelFee: travelFee,
          travelFeeWaived: Boolean(params.travelFeeWaived),
          billableTravelMiles: params.billableTravelMiles ?? 0,
          travelRatePerMile: params.travelRatePerMile,
        })}`;
      }
      const amt = row.isFreeLabor
        ? '$0.00 FREE'
        : row.isCustomerSupplied
          ? '$0.00 (Customer-Supplied)'
          : `$${formatCurrency(row.amount)}`;
      return `  ${row.label}${row.detail ? ` (${row.detail})` : ''}: ${amt}`;
    })
    .join('\n');

  const plainText =
    `Hi ${firstName},\n\n` +
    `Thank you for contacting Skip The Shop L.L.C.! Your itemized mobile oil change quote is ready:\n\n` +
    `--------------------------------------------------\n` +
    `QUOTE SUMMARY (${params.code})\n` +
    `--------------------------------------------------\n` +
    `Vehicle: ${params.vehicleTitle}${params.engine?.trim() ? ` (${params.engine.trim()})` : ''}\n` +
    `Requested Slot: ${params.date} at ${params.timeFrame}\n` +
    (params.address?.trim() ? `Location: ${params.address.trim()}\n` : '') +
    `Package: ${params.packageType || 'Mobile Oil Change Service'}\n` +
    (params.oilType ? `Oil Type: ${params.oilType}\n` : '') +
    brandPrefsText +
    addonsText +
    `\nITEMIZED PRICING\n` +
    `${itemizedPlainLines}\n` +
    `  ------------------------------------\n` +
    `  ESTIMATED TOTAL:       $${formatCurrency(total)}\n` +
    `${noteBlock}\n` +
    `HOW TO CONFIRM:\n` +
    `Open My Appointments on our website to Confirm or Decline with one tap, reply directly to this email, or call (Call Only): ${BUSINESS_PHONE_DISPLAY}.\n` +
    (cleanSiteUrl ? `Website: ${cleanSiteUrl}\n` : '') +
    `\nBest regards,\n\n` +
    `${ownerName}, Owner\n` +
    `Skip The Shop L.L.C. | Mobile Oil Changes\n` +
    `Licensed & Insured · Herriman, UT\n` +
    `Call Only: ${BUSINESS_PHONE_DISPLAY}`;

  // Standards-compliant unsent .eml draft for Apple Mail / Outlook / Thunderbird
  const boundary = `----=_SkipTheShop_${params.code.replace(/[^A-Za-z0-9]/g, '')}`;
  const eml = [
    `To: ${params.email || ''}`,
    `Subject: ${subject}`,
    `X-Unsent: 1`,
    `MIME-Version: 1.0`,
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    ``,
    `--${boundary}`,
    `Content-Type: text/plain; charset="UTF-8"`,
    `Content-Transfer-Encoding: 8bit`,
    ``,
    plainText,
    ``,
    `--${boundary}`,
    `Content-Type: text/html; charset="UTF-8"`,
    `Content-Transfer-Encoding: 8bit`,
    ``,
    html,
    ``,
    `--${boundary}--`,
  ].join('\r\n');

  return {
    to: params.email || '',
    subject,
    html,
    plainText,
    eml,
    total,
  };
}
