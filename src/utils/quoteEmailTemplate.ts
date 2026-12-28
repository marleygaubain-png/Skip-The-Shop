import type {
  AppointmentStatus,
  PartSupplySource,
  QuoteLineItems,
} from '../types/booking';
import { buildFormattedInvoiceRows, formatCurrency } from './bookingLogic';
import {
  BRAND_LOGO_URL,
  BUSINESS_PHONE_DISPLAY,
  BUSINESS_PHONE_HREF,
  BUSINESS_WEBSITE_URL,
  DEFAULT_MECHANIC_NAME,
} from './constants';
import { computeEffectiveDepositAmount, DEFAULT_FLAT_DEPOSIT_AMOUNT } from './depositLogic';
import { computeQuoteTotal } from './ownerLogic';
import { formatCustomerTravelLine } from './travelFeeLogic';
import type { TravelZoneId } from '../config/siteConfig';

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
  zoneId?: TravelZoneId | null;
  isCustomQuote?: boolean;
  quoteLineItems?: QuoteLineItems | null;
  depositRequired?: boolean;
  depositAmount?: number;
  mechanicNote?: string;
  ownerName?: string;
  logoUrl?: string;
  siteUrl?: string;
}

export interface StatusUpdateEmailParams {
  email: string;
  customerName: string;
  code: string;
  status: Extract<AppointmentStatus, 'Confirmed' | 'En Route' | 'Completed' | 'Cancelled'>;
  vehicleTitle: string;
  engine?: string;
  address?: string;
  date: string;
  timeFrame: string;
  packageType?: string;
  oilType?: string;
  totalQuote?: number | null;
  laborPrice?: number;
  partsQuote?: number | null;
  finalTravelFee?: number;
  depositPaidAmount?: number;
  remainingBalance?: number;
  mechanicNote?: string;
  ownerName?: string;
  logoUrl?: string;
  siteUrl?: string;
}

export interface BuiltQuoteEmail {
  to: string;
  subject: string;
  html: string;
  clipboardHtml: string;
  plainText: string;
  eml: string;
  total: number;
}

export interface BuiltStatusEmail {
  to: string;
  subject: string;
  html: string;
  clipboardHtml: string;
  plainText: string;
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
  if (cleanOrigin && !/localhost|127\.0\.0\.1/i.test(cleanOrigin)) {
    return `${cleanOrigin}${BRAND_LOGO_URL}`;
  }
  return `${BUSINESS_WEBSITE_URL}${BRAND_LOGO_URL}`;
}

function buildPasteSafeHeaderHtml(params: {
  safeLogoSrc: string;
  safeCode: string;
  badgeLabel: string;
}): string {
  return `<!-- Crimson Top Accent Bar -->
          <tr>
            <td bgcolor="#C8102E" style="height:6px;background-color:#C8102E;font-size:0;line-height:0;">&nbsp;</td>
          </tr>

          <!-- High-Contrast Light Branded Header With Shield Logo -->
          <tr>
            <td bgcolor="#FFFFFF" style="background-color:#FFFFFF;padding:24px 32px;border-bottom:2px solid #E2E8F0;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td width="82" valign="middle" style="padding-right:16px;">
                    <div style="width:68px;height:68px;border-radius:50%;background-color:#F8FAFC;border:2px solid #CBD5E1;padding:4px;box-sizing:border-box;text-align:center;">
                      <img src="${params.safeLogoSrc}" alt="Skip The Shop L.L.C. Logo" width="56" height="56" style="display:block;width:56px;height:56px;margin:0 auto;object-fit:contain;border:0;outline:none;text-decoration:none;border-radius:50%;" />
                    </div>
                  </td>
                  <td valign="middle">
                    <div style="font-size:21px;font-weight:900;letter-spacing:0.6px;color:#111827;line-height:1.15;">
                      SKIP THE SHOP <span style="color:#C8102E;">L.L.C.</span>
                    </div>
                    <div style="font-size:12px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#475569;margin-top:4px;">
                      Mobile Oil Changes &middot; Licensed &amp; Insured
                    </div>
                  </td>
                  <td align="right" valign="middle" style="padding-left:12px;">
                    <div style="display:inline-block;background-color:#F8FAFC;border:1px solid #CBD5E1;border-radius:8px;padding:7px 12px;text-align:right;">
                      <div style="font-size:10px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#64748B;">
                        ${escapeHtml(params.badgeLabel)}
                      </div>
                      <div style="font-family:'Courier New',Courier,monospace;font-size:14px;font-weight:800;color:#111827;letter-spacing:0.5px;">
                        ${params.safeCode}
                      </div>
                    </div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>`;
}

function buildPasteSafeSignatureAndFooterHtml(params: {
  safeLogoSrc: string;
  safeOwnerName: string;
  safePhone: string;
  cleanSiteUrl: string;
  safeSiteUrl: string;
  safeSiteDisplay: string;
}): string {
  return `<!-- Standout Branded Signature With Logo Next To Ryan Greaux, Owner -->
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:2px solid #CBD5E1;padding-top:20px;">
                <tr>
                  <td width="88" valign="middle" style="padding-right:16px;">
                    <img src="${params.safeLogoSrc}" alt="Skip The Shop L.L.C. Shield Logo" width="76" height="76" style="display:block;width:76px;height:76px;object-fit:contain;border:0;outline:none;text-decoration:none;" />
                  </td>
                  <td valign="middle" style="border-left:3px solid #C8102E;padding-left:16px;">
                    <div style="font-size:18px;font-weight:900;color:#111827;line-height:1.25;">
                      ${params.safeOwnerName}, <span style="color:#C8102E;">Owner</span>
                    </div>
                    <div style="font-size:13px;font-weight:700;color:#334155;margin-top:3px;">
                      Skip The Shop L.L.C. &middot; Mobile Oil Changes
                    </div>
                    <div style="font-size:12px;color:#475569;margin-top:4px;line-height:1.5;">
                      Licensed &amp; Insured &middot; Based in Herriman, UT (Salt Lake Valley &amp; North Utah County)<br/>
                      Call Only: <a href="${BUSINESS_PHONE_HREF}" style="color:#111827;font-weight:700;text-decoration:none;">${params.safePhone}</a>${
                        params.cleanSiteUrl
                          ? ` &middot; <a href="${params.safeSiteUrl}" style="color:#C8102E;font-weight:700;text-decoration:none;">${params.safeSiteDisplay}</a>`
                          : ''
                      }
                    </div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- High-Contrast Light Footer (Paste-Safe Across All Mail Clients) -->
          <tr>
            <td bgcolor="#F8FAFC" style="background-color:#F8FAFC;border-top:1px solid #E2E8F0;padding:16px 32px;text-align:center;font-size:11px;color:#475569;line-height:1.5;">
              <strong style="color:#111827;">Skip The Shop L.L.C.</strong> &middot; Skip the waiting room and never wait in line again.<br/>
              Hours: 8:00 AM &ndash; 5:00 PM Hourly Arrival Windows
            </td>
          </tr>`;
}

function wrapFullHtmlDocument(subject: string, cardMarkup: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(subject)}</title>
</head>
<body bgcolor="#EEF2F6" style="margin:0;padding:0;background-color:#EEF2F6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#111827;">
  ${cardMarkup}
</body>
</html>`;
}

export function buildBrandedQuoteEmail(params: QuoteEmailParams): BuiltQuoteEmail {
  const travelFee = params.finalTravelFee ?? 0;
  const total = computeQuoteTotal(params.laborPrice, params.partsQuote, travelFee);
  const depositDue = computeEffectiveDepositAmount({
    totalQuote: total,
    configuredDepositAmount: params.depositAmount ?? DEFAULT_FLAT_DEPOSIT_AMOUNT,
    depositRequired: params.depositRequired !== false,
  });
  const remainingAfterDeposit = Math.max(0, Number((total - depositDue).toFixed(2)));

  const ownerName = (params.ownerName || '').trim() || DEFAULT_MECHANIC_NAME;
  const customerDisplay = params.customerName.trim() || 'Valued Customer';
  const firstName = customerDisplay.split(/\s+/)[0] || 'there';
  const subject = `Your Mobile Oil Change Quote (${params.code}) — $${formatCurrency(total)} Total | Skip The Shop L.L.C.`;
  const logoSrc = params.logoUrl || BRAND_LOGO_URL;
  const rawSiteUrl = (params.siteUrl || '').trim().replace(/\/+$/, '');
  const cleanSiteUrl =
    !rawSiteUrl || /localhost|127\.0\.0\.1/i.test(rawSiteUrl)
      ? BUSINESS_WEBSITE_URL
      : rawSiteUrl;
  const siteDisplay = cleanSiteUrl.replace(/^https?:\/\//i, '');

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
    zoneId: params.zoneId,
    isCustomQuote: params.isCustomQuote,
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
          <strong style="color:#111827;">${escapeHtml(row.label)}</strong>${badgeHtml}
          ${
            row.detail && !row.badge
              ? `<div style="font-size:12px;color:#475569;margin-top:2px;">${escapeHtml(row.detail)}</div>`
              : ''
          }
        </td>
        <td style="padding:10px 0;border-bottom:1px solid #E2E8F0;font-size:15px;font-weight:700;color:#111827;text-align:right;white-space:nowrap;vertical-align:top;">
          ${amountDisplay}
        </td>
      </tr>`;
    })
    .join('\n');

  const depositSummaryRowsHtml =
    depositDue > 0
      ? `<tr>
          <td style="padding:10px 0 4px 0;font-size:13px;font-weight:700;color:#047857;">
            Slot Reservation Deposit Due to Confirm (Credited to Total)
          </td>
          <td style="padding:10px 0 4px 0;font-size:15px;font-weight:800;color:#047857;text-align:right;white-space:nowrap;">
            $${formatCurrency(depositDue)}
          </td>
        </tr>
        <tr>
          <td style="padding:2px 0 2px 0;font-size:13px;color:#475569;">
            Remaining Driveway Balance (Due After Service)
          </td>
          <td style="padding:2px 0 2px 0;font-size:14px;font-weight:700;color:#334155;text-align:right;white-space:nowrap;">
            $${formatCurrency(remainingAfterDeposit)}
          </td>
        </tr>`
      : '';

  const brandPrefsHtml = safeBrandPrefs
    ? `<tr>
        <td colspan="2" bgcolor="#FFFBEB" style="padding:12px 14px;background-color:#FFFBEB;border:1px solid #FDE68A;border-radius:8px;font-size:12px;line-height:1.5;color:#78350F;">
          <strong style="color:#111827;">Requested Part Brand Preferences (Subject to Availability):</strong> ${safeBrandPrefs}
        </td>
      </tr>
      <tr><td colspan="2" style="height:10px;"></td></tr>`
    : '';

  const mechanicNoteHtml = safeNote
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#F8FAFC" style="margin:0 0 22px 0;background-color:#F8FAFC;border:1px solid #CBD5E1;border-radius:10px;">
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

  const ctaButtonLabel =
    depositDue > 0
      ? `Pay $${formatCurrency(depositDue)} Deposit &amp; Confirm Slot &rarr;`
      : 'Review &amp; Confirm in My Appointments &rarr;';

  const ctaButtonHtml = cleanSiteUrl
    ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 auto 12px auto;">
        <tr>
          <td align="center" bgcolor="#FEF2F2" style="background-color:#FEF2F2;border:2px solid #C8102E;border-radius:10px;">
            <a href="${safeSiteUrl}#account/appointments" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:12px 26px;font-family:Arial,Helvetica,sans-serif;font-size:14px;font-weight:800;color:#B91C1C;text-decoration:none;letter-spacing:0.2px;">
              ${ctaButtonLabel}
            </a>
          </td>
        </tr>
      </table>`
    : '';

  const nextStepCopyHtml =
    depositDue > 0
      ? `Open <strong style="color:#111827;">My Appointments</strong> on our website to pay your <strong style="color:#111827;">$${formatCurrency(depositDue)} slot deposit</strong> via secure Stripe Checkout (Card, Apple Pay, Google Pay, or Cash App Pay) and lock in your arrival window. Your deposit goes 100% toward your total, and the remaining <strong style="color:#111827;">$${formatCurrency(remainingAfterDeposit)}</strong> is collected only after service is complete. Questions? Reply here or call (Call Only) at <a href="${BUSINESS_PHONE_HREF}" style="color:#C8102E;font-weight:700;text-decoration:none;">${safePhone}</a>.`
      : `Confirm or decline right inside <strong style="color:#111827;">My Appointments</strong> on our website, reply directly to this email, or call me (Call Only) at <a href="${BUSINESS_PHONE_HREF}" style="color:#C8102E;font-weight:700;text-decoration:none;">${safePhone}</a>. Payment is collected once your service is complete.`;

  const cardMarkup = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#EEF2F6" style="background-color:#EEF2F6;padding:24px 12px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#111827;">
    <tr>
      <td align="center">
        <!-- Main Branded Email Container -->
        <table role="presentation" width="620" cellpadding="0" cellspacing="0" border="0" bgcolor="#FFFFFF" style="max-width:620px;width:100%;background-color:#FFFFFF;border-radius:16px;overflow:hidden;border:1px solid #CBD5E1;box-shadow:0 8px 24px rgba(15,23,42,0.06);">
          ${buildPasteSafeHeaderHtml({
            safeLogoSrc,
            safeCode,
            badgeLabel: 'Quote Ref',
          })}

          <!-- Main Body -->
          <tr>
            <td bgcolor="#FFFFFF" style="background-color:#FFFFFF;padding:30px 32px 24px 32px;">
              <div style="font-size:11px;font-weight:800;letter-spacing:1.5px;text-transform:uppercase;color:#C8102E;margin-bottom:6px;">
                Itemized Mobile Service Quote
              </div>
              <h1 style="margin:0 0 12px 0;font-size:24px;font-weight:900;color:#111827;line-height:1.25;">
                Hi ${safeCustomer}, your quote is ready!
              </h1>
              <p style="margin:0 0 22px 0;font-size:15px;line-height:1.65;color:#334155;">
                Thank you for reaching out to <strong style="color:#111827;">Skip The Shop L.L.C.</strong> I have verified the specifications for your <strong style="color:#111827;">${safeVehicle}</strong> and put together your upfront, itemized mobile oil change quote below—zero hidden fees and zero waiting room.
              </p>

              <!-- Appointment & Vehicle Summary Card -->
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#F8FAFC" style="margin:0 0 20px 0;background-color:#F8FAFC;border:1px solid #E2E8F0;border-radius:12px;">
                <tr>
                  <td style="padding:18px 20px;">
                    <div style="font-size:11px;font-weight:800;letter-spacing:1.2px;text-transform:uppercase;color:#475569;margin-bottom:10px;">
                      Appointment &amp; Vehicle Details
                    </div>
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                      <tr>
                        <td style="padding:5px 0;font-size:13px;color:#475569;width:36%;">Vehicle</td>
                        <td style="padding:5px 0;font-size:13px;font-weight:700;color:#111827;text-align:right;">
                          ${safeVehicle}${safeEngine ? ` (${safeEngine})` : ''}
                        </td>
                      </tr>
                      <tr>
                        <td style="padding:5px 0;font-size:13px;color:#475569;">Requested Window</td>
                        <td style="padding:5px 0;font-size:13px;font-weight:700;color:#C8102E;text-align:right;">
                          ${safeDate} at ${safeTime}
                        </td>
                      </tr>
                      ${
                        safeAddress
                          ? `<tr>
                              <td style="padding:5px 0;font-size:13px;color:#475569;vertical-align:top;">Service Location</td>
                              <td style="padding:5px 0;font-size:13px;font-weight:600;color:#1E293B;text-align:right;">${safeAddress}</td>
                            </tr>`
                          : ''
                      }
                      <tr>
                        <td style="padding:5px 0;font-size:13px;color:#475569;">Package</td>
                        <td style="padding:5px 0;font-size:13px;font-weight:700;color:#111827;text-align:right;">
                          ${safePackage}
                        </td>
                      </tr>
                      ${
                        safeOilType
                          ? `<tr>
                              <td style="padding:5px 0;font-size:13px;color:#475569;">Oil Selection</td>
                              <td style="padding:5px 0;font-size:13px;font-weight:600;color:#1E293B;text-align:right;">${safeOilType}</td>
                            </tr>`
                          : ''
                      }
                    </table>
                  </td>
                </tr>
              </table>

              <!-- Itemized Pricing Breakdown Table -->
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#FFFFFF" style="margin:0 0 22px 0;background-color:#FFFFFF;border:1px solid #CBD5E1;border-radius:12px;overflow:hidden;">
                <tr>
                  <td colspan="2" bgcolor="#F1F5F9" style="background-color:#F1F5F9;border-bottom:2px solid #C8102E;padding:12px 20px;">
                    <span style="font-size:12px;font-weight:800;letter-spacing:1.2px;text-transform:uppercase;color:#111827;">
                      Itemized Pricing Breakdown
                    </span>
                  </td>
                </tr>
                <tr>
                  <td colspan="2" bgcolor="#FFFFFF" style="background-color:#FFFFFF;padding:14px 20px 18px 20px;">
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                      ${brandPrefsHtml}
                      ${itemizedRowsHtml}
                      <tr>
                        <td style="padding:16px 0 4px 0;font-size:16px;font-weight:900;color:#111827;">
                          Estimated Total
                        </td>
                        <td style="padding:16px 0 4px 0;font-size:22px;font-weight:900;color:#C8102E;text-align:right;white-space:nowrap;">
                          $${formatCurrency(total)}
                        </td>
                      </tr>
                      ${depositSummaryRowsHtml}
                    </table>
                  </td>
                </tr>
              </table>

              ${mechanicNoteHtml}

              <!-- Next Steps / Confirmation Box -->
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#F8FAFC" style="margin:0 0 28px 0;background-color:#F8FAFC;border-radius:12px;border:1px solid #E2E8F0;">
                <tr>
                  <td style="padding:20px;text-align:center;">
                    <div style="font-size:14px;font-weight:800;color:#111827;margin-bottom:6px;">
                      Ready to Lock In Your Time Slot?
                    </div>
                    <p style="margin:0 0 14px 0;font-size:13px;line-height:1.55;color:#334155;">
                      ${nextStepCopyHtml}
                    </p>
                    ${ctaButtonHtml}
                  </td>
                </tr>
              </table>

              ${buildPasteSafeSignatureAndFooterHtml({
                safeLogoSrc,
                safeOwnerName,
                safePhone,
                cleanSiteUrl,
                safeSiteUrl,
                safeSiteDisplay,
              })}
        </table>
      </td>
    </tr>
  </table>`;

  const html = wrapFullHtmlDocument(subject, cardMarkup);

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
          zoneId: params.zoneId,
          isCustomQuote: params.isCustomQuote,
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

  const depositPlainLines =
    depositDue > 0
      ? `  DEPOSIT DUE TO CONFIRM: $${formatCurrency(depositDue)} (credited toward total)\n` +
        `  REMAINING AFTER SERVICE: $${formatCurrency(remainingAfterDeposit)}\n`
      : '';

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
    depositPlainLines +
    `${noteBlock}\n` +
    `HOW TO CONFIRM:\n` +
    (depositDue > 0
      ? `Open My Appointments on our website to pay your $${formatCurrency(depositDue)} slot deposit via Stripe Checkout (Card, Apple Pay, Google Pay, or Cash App Pay) and lock in your appointment, or call (Call Only): ${BUSINESS_PHONE_DISPLAY}.\n`
      : `Open My Appointments on our website to Confirm or Decline with one tap, reply directly to this email, or call (Call Only): ${BUSINESS_PHONE_DISPLAY}.\n`) +
    (cleanSiteUrl ? `Website: ${cleanSiteUrl}#account/appointments\n` : '') +
    `\nBest regards,\n\n` +
    `${ownerName}, Owner\n` +
    `Skip The Shop L.L.C. | Mobile Oil Changes\n` +
    `Licensed & Insured · Herriman, UT\n` +
    `Call Only: ${BUSINESS_PHONE_DISPLAY}`;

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
    clipboardHtml: cardMarkup,
    plainText,
    eml,
    total,
  };
}

export function buildStatusUpdateEmail(params: StatusUpdateEmailParams): BuiltStatusEmail {
  const ownerName = (params.ownerName || '').trim() || DEFAULT_MECHANIC_NAME;
  const customerDisplay = params.customerName.trim() || 'Valued Customer';
  const firstName = customerDisplay.split(/\s+/)[0] || 'there';
  const logoSrc = params.logoUrl || BRAND_LOGO_URL;
  const rawSiteUrl = (params.siteUrl || '').trim().replace(/\/+$/, '');
  const cleanSiteUrl =
    !rawSiteUrl || /localhost|127\.0\.0\.1/i.test(rawSiteUrl)
      ? BUSINESS_WEBSITE_URL
      : rawSiteUrl;
  const siteDisplay = cleanSiteUrl.replace(/^https?:\/\//i, '');

  const computedTotal =
    params.totalQuote !== null && params.totalQuote !== undefined
      ? params.totalQuote
      : params.laborPrice !== undefined
        ? computeQuoteTotal(
            params.laborPrice,
            params.partsQuote ?? 0,
            params.finalTravelFee ?? 0
          )
        : null;

  const depositPaid =
    typeof params.depositPaidAmount === 'number' && params.depositPaidAmount > 0
      ? params.depositPaidAmount
      : 0;
  const remainingDue =
    typeof params.remainingBalance === 'number'
      ? params.remainingBalance
      : computedTotal !== null
        ? Math.max(0, Number((computedTotal - depositPaid).toFixed(2)))
        : null;

  const statusMeta: Record<
    StatusUpdateEmailParams['status'],
    {
      subjectPrefix: string;
      eyebrow: string;
      heading: string;
      intro: string;
      statusBadgeBg: string;
      statusBadgeBorder: string;
      statusBadgeColor: string;
      nextStepTitle: string;
      nextStepBody: string;
      ctaLabel: string;
      ctaHash: string;
    }
  > = {
    Confirmed: {
      subjectPrefix:
        depositPaid > 0
          ? `Deposit Receipt & Appointment Confirmed (${params.code})`
          : `Appointment Confirmed (${params.code})`,
      eyebrow: depositPaid > 0 ? 'Deposit Received · Slot Confirmed' : 'Booking Confirmed',
      heading: `Hi ${firstName}, your appointment is locked in!`,
      intro: `Your mobile oil change for your ${params.vehicleTitle || 'vehicle'} is confirmed on our schedule${depositPaid > 0 ? ` and your $${formatCurrency(depositPaid)} deposit has been credited to your balance` : ''}. Please make sure your vehicle is parked on a reasonably level surface with clear access around the hood and front wheels.`,
      statusBadgeBg: '#ECFDF5',
      statusBadgeBorder: '#A7F3D0',
      statusBadgeColor: '#047857',
      nextStepTitle: 'What to Expect on Service Day',
      nextStepBody:
        depositPaid > 0 && remainingDue !== null
          ? `We will send another update when your mechanic is en route. Your remaining balance of $${formatCurrency(remainingDue)} is collected only after your service is complete.`
          : 'We will send another update when your mechanic is en route. Any remaining balance is collected only after your service is complete.',
      ctaLabel: 'View Booking in My Appointments →',
      ctaHash: '#account/appointments',
    },
    'En Route': {
      subjectPrefix: `Mechanic En Route (${params.code})`,
      eyebrow: 'Live Dispatch Update',
      heading: `Hi ${firstName}, ${ownerName} is on the way!`,
      intro: `Your mobile mechanic is currently headed to your service location for your ${params.vehicleTitle || 'vehicle'}. Please keep your keys handy if we need access to pop the hood or reset your maintenance light.`,
      statusBadgeBg: '#EEF2FF',
      statusBadgeBorder: '#C7D2FE',
      statusBadgeColor: '#3730A3',
      nextStepTitle: 'Need to Share Gate or Parking Details?',
      nextStepBody: `Call us directly (Call Only) at ${BUSINESS_PHONE_DISPLAY} if there are any gate codes or last-minute parking instructions.`,
      ctaLabel: 'Track Status in My Appointments →',
      ctaHash: '#account/appointments',
    },
    Completed: {
      subjectPrefix: `Service Complete — Thank You! (${params.code})`,
      eyebrow: 'Service Completed',
      heading: `Hi ${firstName}, your oil change is complete!`,
      intro: `Thank you for trusting Skip The Shop L.L.C. with your ${params.vehicleTitle || 'vehicle'}! Your mobile service is complete. If you are a Driveway Rewards member, your loyalty progress updates automatically in your account.`,
      statusBadgeBg: '#F1F5F9',
      statusBadgeBorder: '#CBD5E1',
      statusBadgeColor: '#0F172A',
      nextStepTitle: 'Enjoyed Skipping the Waiting Room?',
      nextStepBody:
        'You can view your service history, check your Driveway Rewards stamps, or leave a quick review anytime on our website.',
      ctaLabel: 'View My Account & Rewards →',
      ctaHash: '#account/rewards',
    },
    Cancelled: {
      subjectPrefix: `Appointment Cancelled (${params.code})`,
      eyebrow: 'Appointment Update',
      heading: `Hi ${firstName}, your appointment has been cancelled.`,
      intro: `This is a confirmation that booking ${params.code} for your ${params.vehicleTitle || 'vehicle'} (${params.date} at ${params.timeFrame}) has been cancelled and your time slot has been released.`,
      statusBadgeBg: '#FEF2F2',
      statusBadgeBorder: '#FECACA',
      statusBadgeColor: '#B91C1C',
      nextStepTitle: 'Need a Different Day or Time?',
      nextStepBody:
        'Whenever you are ready, you can book a new hourly arrival window online in under a minute.',
      ctaLabel: 'Book a New Appointment →',
      ctaHash: '#book-now',
    },
  };

  const meta = statusMeta[params.status];
  const subject = `${meta.subjectPrefix} | Skip The Shop L.L.C.`;

  const safeCode = escapeHtml(params.code);
  const safeVehicle = escapeHtml(params.vehicleTitle || 'Your Vehicle');
  const safeEngine = escapeHtml((params.engine || '').trim());
  const safeAddress = escapeHtml((params.address || '').trim());
  const safeDate = escapeHtml(params.date || 'TBD');
  const safeTime = escapeHtml(params.timeFrame || 'TBD');
  const safePackage = escapeHtml(params.packageType || 'Mobile Oil Change Service');
  const safeOilType = escapeHtml((params.oilType || '').trim());
  const safeNote = escapeHtml((params.mechanicNote || '').trim());
  const safeOwnerName = escapeHtml(ownerName);
  const safeLogoSrc = escapeHtml(logoSrc);
  const safePhone = escapeHtml(BUSINESS_PHONE_DISPLAY);
  const safeSiteUrl = escapeHtml(cleanSiteUrl);
  const safeSiteDisplay = escapeHtml(siteDisplay);

  const mechanicNoteHtml = safeNote
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#F8FAFC" style="margin:0 0 20px 0;background-color:#F8FAFC;border:1px solid #CBD5E1;border-radius:10px;">
        <tr>
          <td style="padding:14px 18px;">
            <div style="font-size:11px;font-weight:700;letter-spacing:1.1px;text-transform:uppercase;color:#C8102E;margin-bottom:5px;">
              Mechanic Notes
            </div>
            <div style="font-size:14px;line-height:1.6;color:#1E293B;">
              ${safeNote}
            </div>
          </td>
        </tr>
      </table>`
    : '';

  const ctaButtonHtml = cleanSiteUrl
    ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:12px auto 0 auto;">
        <tr>
          <td align="center" bgcolor="#FEF2F2" style="background-color:#FEF2F2;border:2px solid #C8102E;border-radius:10px;">
            <a href="${safeSiteUrl}${meta.ctaHash}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:12px 24px;font-family:Arial,Helvetica,sans-serif;font-size:14px;font-weight:800;color:#B91C1C;text-decoration:none;">
              ${escapeHtml(meta.ctaLabel)}
            </a>
          </td>
        </tr>
      </table>`
    : '';

  const depositPaidRowsHtml =
    depositPaid > 0
      ? `<tr>
          <td style="padding:5px 0;font-size:13px;font-weight:700;color:#047857;">Deposit Paid</td>
          <td style="padding:5px 0;font-size:14px;font-weight:800;color:#047857;text-align:right;">-$${formatCurrency(depositPaid)}</td>
        </tr>
        ${
          remainingDue !== null && params.status !== 'Completed' && params.status !== 'Cancelled'
            ? `<tr>
                <td style="padding:5px 0;font-size:13px;font-weight:800;color:#111827;">Remaining Balance Due After Service</td>
                <td style="padding:5px 0;font-size:15px;font-weight:900;color:#C8102E;text-align:right;">$${formatCurrency(remainingDue)}</td>
              </tr>`
            : ''
        }`
      : '';

  const cardMarkup = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#EEF2F6" style="background-color:#EEF2F6;padding:24px 12px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#111827;">
    <tr>
      <td align="center">
        <table role="presentation" width="620" cellpadding="0" cellspacing="0" border="0" bgcolor="#FFFFFF" style="max-width:620px;width:100%;background-color:#FFFFFF;border-radius:16px;overflow:hidden;border:1px solid #CBD5E1;box-shadow:0 8px 24px rgba(15,23,42,0.06);">
          ${buildPasteSafeHeaderHtml({
            safeLogoSrc,
            safeCode,
            badgeLabel: 'Booking Ref',
          })}

          <tr>
            <td bgcolor="#FFFFFF" style="background-color:#FFFFFF;padding:30px 32px 24px 32px;">
              <div style="margin-bottom:10px;">
                <span style="display:inline-block;padding:4px 12px;border-radius:6px;background-color:${meta.statusBadgeBg};border:1px solid ${meta.statusBadgeBorder};color:${meta.statusBadgeColor};font-size:11px;font-weight:800;letter-spacing:1px;text-transform:uppercase;">
                  Status: ${escapeHtml(params.status)}
                </span>
              </div>
              <div style="font-size:11px;font-weight:800;letter-spacing:1.4px;text-transform:uppercase;color:#C8102E;margin-bottom:6px;">
                ${escapeHtml(meta.eyebrow)}
              </div>
              <h1 style="margin:0 0 12px 0;font-size:24px;font-weight:900;color:#111827;line-height:1.25;">
                ${escapeHtml(meta.heading)}
              </h1>
              <p style="margin:0 0 22px 0;font-size:15px;line-height:1.65;color:#334155;">
                ${escapeHtml(meta.intro)}
              </p>

              <!-- Booking Summary Card -->
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#F8FAFC" style="margin:0 0 20px 0;background-color:#F8FAFC;border:1px solid #E2E8F0;border-radius:12px;">
                <tr>
                  <td style="padding:18px 20px;">
                    <div style="font-size:11px;font-weight:800;letter-spacing:1.2px;text-transform:uppercase;color:#475569;margin-bottom:10px;">
                      Appointment Summary
                    </div>
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                      <tr>
                        <td style="padding:5px 0;font-size:13px;color:#475569;width:36%;">Vehicle</td>
                        <td style="padding:5px 0;font-size:13px;font-weight:700;color:#111827;text-align:right;">
                          ${safeVehicle}${safeEngine ? ` (${safeEngine})` : ''}
                        </td>
                      </tr>
                      <tr>
                        <td style="padding:5px 0;font-size:13px;color:#475569;">Arrival Window</td>
                        <td style="padding:5px 0;font-size:13px;font-weight:700;color:#C8102E;text-align:right;">
                          ${safeDate} at ${safeTime}
                        </td>
                      </tr>
                      ${
                        safeAddress
                          ? `<tr>
                              <td style="padding:5px 0;font-size:13px;color:#475569;vertical-align:top;">Service Location</td>
                              <td style="padding:5px 0;font-size:13px;font-weight:600;color:#1E293B;text-align:right;">${safeAddress}</td>
                            </tr>`
                          : ''
                      }
                      <tr>
                        <td style="padding:5px 0;font-size:13px;color:#475569;">Package</td>
                        <td style="padding:5px 0;font-size:13px;font-weight:700;color:#111827;text-align:right;">
                          ${safePackage}${safeOilType ? ` (${safeOilType})` : ''}
                        </td>
                      </tr>
                      ${
                        computedTotal !== null && computedTotal > 0
                          ? `<tr>
                              <td style="padding:8px 0 2px 0;border-top:1px solid #E2E8F0;font-size:14px;font-weight:800;color:#111827;">Service Total</td>
                              <td style="padding:8px 0 2px 0;border-top:1px solid #E2E8F0;font-size:16px;font-weight:900;color:#C8102E;text-align:right;">$${formatCurrency(computedTotal)}</td>
                            </tr>`
                          : ''
                      }
                      ${depositPaidRowsHtml}
                    </table>
                  </td>
                </tr>
              </table>

              ${mechanicNoteHtml}

              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#F8FAFC" style="margin:0 0 28px 0;background-color:#F8FAFC;border-radius:12px;border:1px solid #E2E8F0;">
                <tr>
                  <td style="padding:20px;text-align:center;">
                    <div style="font-size:14px;font-weight:800;color:#111827;margin-bottom:6px;">
                      ${escapeHtml(meta.nextStepTitle)}
                    </div>
                    <p style="margin:0;font-size:13px;line-height:1.55;color:#334155;">
                      ${escapeHtml(meta.nextStepBody)}
                    </p>
                    ${ctaButtonHtml}
                  </td>
                </tr>
              </table>

              ${buildPasteSafeSignatureAndFooterHtml({
                safeLogoSrc,
                safeOwnerName,
                safePhone,
                cleanSiteUrl,
                safeSiteUrl,
                safeSiteDisplay,
              })}
        </table>
      </td>
    </tr>
  </table>`;

  const html = wrapFullHtmlDocument(subject, cardMarkup);

  const plainText =
    `${meta.heading}\n\n` +
    `${meta.intro}\n\n` +
    `--------------------------------------------------\n` +
    `APPOINTMENT UPDATE (${params.code}) — ${params.status.toUpperCase()}\n` +
    `--------------------------------------------------\n` +
    `Vehicle: ${params.vehicleTitle}${params.engine?.trim() ? ` (${params.engine.trim()})` : ''}\n` +
    `Arrival Window: ${params.date} at ${params.timeFrame}\n` +
    (params.address?.trim() ? `Service Location: ${params.address.trim()}\n` : '') +
    `Package: ${params.packageType || 'Mobile Oil Change Service'}${params.oilType ? ` (${params.oilType})` : ''}\n` +
    (computedTotal !== null && computedTotal > 0
      ? `Service Total: $${formatCurrency(computedTotal)}\n`
      : '') +
    (depositPaid > 0 ? `Deposit Paid: -$${formatCurrency(depositPaid)}\n` : '') +
    (depositPaid > 0 && remainingDue !== null && params.status !== 'Completed'
      ? `Remaining Balance After Service: $${formatCurrency(remainingDue)}\n`
      : '') +
    (params.mechanicNote?.trim() ? `\nMechanic Notes:\n${params.mechanicNote.trim()}\n` : '') +
    `\n${meta.nextStepTitle}\n${meta.nextStepBody}\n` +
    (cleanSiteUrl ? `Website: ${cleanSiteUrl}${meta.ctaHash}\n` : '') +
    `\nBest regards,\n\n` +
    `${ownerName}, Owner\n` +
    `Skip The Shop L.L.C. | Mobile Oil Changes\n` +
    `Licensed & Insured · Herriman, UT\n` +
    `Call Only: ${BUSINESS_PHONE_DISPLAY}`;

  return {
    to: params.email || '',
    subject,
    html,
    clipboardHtml: cardMarkup,
    plainText,
  };
}
