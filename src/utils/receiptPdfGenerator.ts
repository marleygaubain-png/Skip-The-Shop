import { jsPDF } from 'jspdf';
import type { SiteBranding } from '../types/booking';
import type { AccountingRecord } from './accountingLogic';
import { formatCurrency, formatNumberWithCommas } from './bookingLogic';
import {
  BUSINESS_NAME,
  BUSINESS_PHONE_DISPLAY,
  BUSINESS_WEBSITE_DISPLAY,
  DEFAULT_MECHANIC_NAME,
  SERVICE_BASE_LABEL,
} from './constants';
import { formatCustomerTravelLine } from './travelFeeLogic';

export interface GeneratedReceiptPdf {
  blob: Blob;
  filename: string;
  doc: jsPDF;
}

const CHARCOAL: [number, number, number] = [17, 19, 23];
const CRIMSON: [number, number, number] = [214, 40, 40];
const SLATE_900: [number, number, number] = [15, 23, 42];
const SLATE_600: [number, number, number] = [71, 85, 105];
const SLATE_300: [number, number, number] = [203, 213, 225];
const SLATE_100: [number, number, number] = [241, 245, 249];
const EMERALD_700: [number, number, number] = [4, 120, 87];
const WHITE: [number, number, number] = [255, 255, 255];

/**
 * Generates a crisp, branded US Letter PDF invoice & receipt containing every detail
 * of the booking, vehicle, travel zone, itemized parts/oil/wipers, loyalty, and notes.
 */
export function generateReceiptPdf(
  record: AccountingRecord,
  branding?: Partial<SiteBranding>
): GeneratedReceiptPdf {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: 'letter',
  });

  const pageWidth = doc.internal.pageSize.getWidth(); // 612pt
  const pageHeight = doc.internal.pageSize.getHeight(); // 792pt
  const marginX = 40;
  const contentWidth = pageWidth - marginX * 2;
  const bottomMargin = 56;
  const a = record.appointment;
  const mechanicName = (branding?.mechanicName || '').trim() || DEFAULT_MECHANIC_NAME;

  let y = 0;

  const ensureSpace = (neededHeight: number) => {
    if (y + neededHeight > pageHeight - bottomMargin) {
      doc.addPage();
      y = 44;
    }
  };

  // ==================== HEADER BAND ====================
  const headerHeight = 86;
  doc.setFillColor(...CHARCOAL);
  doc.rect(0, 0, pageWidth, headerHeight, 'F');
  doc.setFillColor(...CRIMSON);
  doc.rect(0, headerHeight, pageWidth, 4, 'F');

  doc.setTextColor(...WHITE);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('SKIP THE SHOP L.L.C.', marginX, 34);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(203, 213, 225);
  doc.text(`Mobile Oil Changes & Preventive Maintenance · ${SERVICE_BASE_LABEL}`, marginX, 51);
  doc.text(
    `Technician: ${mechanicName} · Call Only: ${BUSINESS_PHONE_DISPLAY} · ${BUSINESS_WEBSITE_DISPLAY}`,
    marginX,
    65
  );

  doc.setTextColor(...WHITE);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('SERVICE RECEIPT & INVOICE', pageWidth - marginX, 32, { align: 'right' });

  doc.setFont('courier', 'bold');
  doc.setFontSize(10.5);
  doc.text(`${record.invoiceNumber}  |  ${record.code}`, pageWidth - marginX, 49, {
    align: 'right',
  });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(254, 202, 202);
  doc.text(record.billingStateLabel.toUpperCase(), pageWidth - marginX, 65, { align: 'right' });

  y = headerHeight + 22;

  // ==================== TWO-COLUMN METADATA CARDS ====================
  const colGap = 14;
  const colWidth = (contentWidth - colGap) / 2;
  const leftX = marginX;
  const rightX = marginX + colWidth + colGap;

  const zoneText = record.travel.matchedCity
    ? `${record.travel.zoneName} (${record.travel.matchedCity})`
    : record.travel.zoneName;
  const travelSummaryLine = formatCustomerTravelLine({
    finalTravelFee: record.travel.finalTravelFee,
    travelFeeWaived: record.travel.travelFeeWaived,
    zoneId: record.travel.zoneId,
    isCustomQuote: record.travel.isCustomQuote,
  });

  const leftRows: Array<[string, string]> = [
    ['Customer:', a.customerName || '—'],
    ['Phone:', a.phone || '—'],
    ['Email:', a.email || 'Not provided'],
    ['Address:', a.address || '—'],
    ['Service Zone:', zoneText],
    ['Travel Terms:', travelSummaryLine],
  ];

  const vehicleSpec = [a.engine, a.driveType, a.fuelType].filter(Boolean).join(' · ') || '—';
  const rightRows: Array<[string, string]> = [
    ['Vehicle:', record.vehicleTitle],
    ['Engine/Spec:', vehicleSpec],
    ['VIN:', a.vin || 'Not provided'],
    ['Odometer:', a.mileage > 0 ? `${formatNumberWithCommas(a.mileage)} mi` : 'Not provided'],
    ['Scheduled:', `${record.serviceDateLabel} @ ${a.timeFrame || 'TBD'}`],
    ['Booked On:', record.createdDateLabel],
  ];
  if (record.quoteUpdatedLabel !== '—') {
    rightRows.push(['Quote Sent:', record.quoteUpdatedLabel]);
  }

  const measureInfoBoxHeight = (rows: Array<[string, string]>) => {
    doc.setFontSize(8.5);
    let h = 28;
    for (const [, val] of rows) {
      const wrapped = doc.splitTextToSize(val, colWidth - 76);
      h += Math.max(1, wrapped.length) * 11 + 3;
    }
    return h + 8;
  };

  const boxHeight = Math.max(measureInfoBoxHeight(leftRows), measureInfoBoxHeight(rightRows));

  const drawInfoBox = (x: number, title: string, rows: Array<[string, string]>) => {
    doc.setDrawColor(...SLATE_300);
    doc.setLineWidth(0.75);
    doc.setFillColor(...WHITE);
    doc.rect(x, y, colWidth, boxHeight, 'FD');

    doc.setFillColor(...SLATE_100);
    doc.rect(x, y, colWidth, 20, 'F');
    doc.setDrawColor(...SLATE_300);
    doc.line(x, y + 20, x + colWidth, y + 20);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...SLATE_600);
    doc.text(title.toUpperCase(), x + 10, y + 13);

    let rowY = y + 33;
    for (const [label, value] of rows) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(...SLATE_900);
      doc.text(label, x + 10, rowY);

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...SLATE_600);
      const wrapped = doc.splitTextToSize(value, colWidth - 76);
      doc.text(wrapped, x + 68, rowY);
      rowY += Math.max(1, wrapped.length) * 11 + 3;
    }
  };

  drawInfoBox(leftX, 'Customer & Service Location', leftRows);
  drawInfoBox(rightX, 'Vehicle & Appointment Record', rightRows);

  y += boxHeight + 14;

  // ==================== SERVICE CONFIGURATION STRIP ====================
  const configLines = [
    `Package: ${a.packageType}   |   Oil Type: ${a.oilType || 'Standard'}`,
    `Parts Option: ${a.partsOption || 'Mechanic supplies parts'}`,
    `Add-On Services: ${
      record.addonsSummary.length > 0 ? record.addonsSummary.join(' · ') : 'None requested'
    }`,
  ];
  doc.setFontSize(8.5);
  const wrappedConfigLines = configLines.flatMap((line) =>
    doc.splitTextToSize(line, contentWidth - 20)
  );
  const configHeight = 24 + wrappedConfigLines.length * 12 + 8;

  ensureSpace(configHeight + 10);
  doc.setDrawColor(...SLATE_300);
  doc.setFillColor(...WHITE);
  doc.rect(marginX, y, contentWidth, configHeight, 'FD');
  doc.setFillColor(...SLATE_100);
  doc.rect(marginX, y, contentWidth, 20, 'F');
  doc.line(marginX, y + 20, marginX + contentWidth, y + 20);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...SLATE_600);
  doc.text('SERVICE CONFIGURATION', marginX + 10, y + 13);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...SLATE_900);
  let cfgY = y + 33;
  for (const line of wrappedConfigLines) {
    doc.text(line, marginX + 10, cfgY);
    cfgY += 12;
  }

  y += configHeight + 16;

  // ==================== ITEMIZED INVOICE TABLE ====================
  const drawTableHeader = () => {
    doc.setFillColor(...CHARCOAL);
    doc.rect(marginX, y, contentWidth, 22, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...WHITE);
    doc.text('ITEMIZED SERVICE, PARTS & TRAVEL BREAKDOWN', marginX + 10, y + 14);
    doc.text('AMOUNT', marginX + contentWidth - 10, y + 14, { align: 'right' });
    y += 22;
  };

  ensureSpace(50);
  drawTableHeader();

  for (let i = 0; i < record.invoiceRows.length; i++) {
    const row = record.invoiceRows[i];
    const labelText = row.badge ? `${row.label} [${row.badge}]` : row.label;
    const detailText = row.detail && !row.badge ? row.detail : '';
    const amountText = row.isFreeLabor
      ? '$0.00 FREE'
      : row.isCustomerSupplied
        ? '$0.00 (Customer Supplied)'
        : `$${formatCurrency(row.amount)}`;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    const labelWrapped = doc.splitTextToSize(labelText, contentWidth - 135);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    const detailWrapped = detailText ? doc.splitTextToSize(detailText, contentWidth - 135) : [];

    const rowHeight =
      10 +
      labelWrapped.length * 11 +
      (detailWrapped.length > 0 ? detailWrapped.length * 10 + 2 : 0) +
      6;

    if (y + rowHeight > pageHeight - bottomMargin) {
      doc.addPage();
      y = 44;
      drawTableHeader();
    }

    if (i % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(marginX, y, contentWidth, rowHeight, 'F');
    }

    doc.setDrawColor(...SLATE_300);
    doc.setLineWidth(0.5);
    doc.line(marginX, y + rowHeight, marginX + contentWidth, y + rowHeight);
    doc.line(marginX, y, marginX, y + rowHeight);
    doc.line(marginX + contentWidth, y, marginX + contentWidth, y + rowHeight);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...SLATE_900);
    doc.text(labelWrapped, marginX + 10, y + 14);

    if (detailWrapped.length > 0) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(...SLATE_600);
      doc.text(detailWrapped, marginX + 10, y + 14 + labelWrapped.length * 11 + 1);
    }

    doc.setFont('courier', 'bold');
    doc.setFontSize(9);
    if (row.isFreeLabor || (row.isTravel && row.amount === 0)) {
      doc.setTextColor(...EMERALD_700);
    } else if (row.isCustomerSupplied) {
      doc.setTextColor(...SLATE_600);
    } else {
      doc.setTextColor(...SLATE_900);
    }
    doc.text(amountText, marginX + contentWidth - 10, y + 14, { align: 'right' });

    y += rowHeight;
  }

  y += 12;

  // ==================== TOTALS SUMMARY BOX ====================
  const totalsWidth = 245;
  const totalsX = marginX + contentWidth - totalsWidth;
  const hasDepositRow = record.depositPaid > 0;
  const totalsHeight = hasDepositRow ? 122 : 104;
  ensureSpace(totalsHeight + 16);

  doc.setDrawColor(...SLATE_300);
  doc.setLineWidth(0.75);
  doc.setFillColor(...WHITE);
  doc.rect(totalsX, y, totalsWidth, totalsHeight, 'FD');

  const drawTotalLine = (label: string, amount: number, lineY: number, prefix = '$') => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(...SLATE_600);
    doc.text(label, totalsX + 10, lineY);
    doc.setFont('courier', 'bold');
    doc.setTextColor(...SLATE_900);
    doc.text(`${prefix}${formatCurrency(amount)}`, totalsX + totalsWidth - 10, lineY, {
      align: 'right',
    });
    doc.setDrawColor(226, 232, 240);
    doc.line(totalsX, lineY + 6, totalsX + totalsWidth, lineY + 6);
  };

  drawTotalLine('Service Labor', record.laborTotal, y + 14);
  drawTotalLine('Parts Subtotal', record.partsTotal, y + 32);
  drawTotalLine(
    `Mobile Travel${record.travel.travelFeeWaived ? ' (Waived)' : ''}`,
    record.travelTotal,
    y + 50
  );

  doc.setFillColor(...CHARCOAL);
  doc.rect(totalsX, y + 57, totalsWidth, 25, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(...WHITE);
  doc.text('GRAND TOTAL', totalsX + 10, y + 73);
  doc.setFont('courier', 'bold');
  doc.setFontSize(11.5);
  doc.text(`$${formatCurrency(record.grandTotal)}`, totalsX + totalsWidth - 10, y + 73, {
    align: 'right',
  });

  let balanceLineY = y + 96;
  if (hasDepositRow) {
    const depLabel = record.depositMethodLabel
      ? `Deposit Paid (${record.depositMethodLabel})`
      : 'Slot Deposit Paid';
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...EMERALD_700);
    doc.text(depLabel, totalsX + 10, y + 95);
    doc.setFont('courier', 'bold');
    doc.text(`-$${formatCurrency(record.depositPaid)}`, totalsX + totalsWidth - 10, y + 95, {
      align: 'right',
    });
    doc.setDrawColor(226, 232, 240);
    doc.line(totalsX, y + 101, totalsX + totalsWidth, y + 101);
    balanceLineY = y + 114;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...SLATE_900);
  doc.text(
    record.finalPaymentStatus === 'paid' ? 'BALANCE DUE (PAID)' : 'REMAINING BALANCE DUE',
    totalsX + 10,
    balanceLineY
  );
  doc.setFont('courier', 'bold');
  doc.setFontSize(9.5);
  doc.text(`$${formatCurrency(record.remainingBalance)}`, totalsX + totalsWidth - 10, balanceLineY, {
    align: 'right',
  });

  y += totalsHeight + 16;

  // ==================== LOYALTY, REFERRAL & NOTES ====================
  const extraLines: string[] = [];
  if (record.loyaltyMember) {
    extraLines.push(
      `Driveway Rewards Member: ${record.loyaltyMember.name} (${record.loyaltyMember.stamps}/4 stamps, ${record.loyaltyMember.availableRewards} available reward${record.loyaltyMember.availableRewards === 1 ? '' : 's'})`
    );
  }
  if (a.loyaltyRewardRedeemed) {
    extraLines.push('Reward Redeemed: Free Basic Labor ($35.00 credit applied)');
  } else if (a.applyLoyaltyReward) {
    extraLines.push('Loyalty Reward Requested: Customer opted to redeem reward on this booking');
  }
  if (a.loyaltyStampAwarded) {
    extraLines.push('Loyalty Stamp Awarded: +1 stamp credited on completion');
  }
  if (a.referralCodeUsed) {
    extraLines.push(
      `Referral Code Applied: ${a.referralCodeUsed}${a.referrerStampAwarded ? ' (Referrer Bonus Awarded)' : ''}`
    );
  }
  if (a.partBrandPreferences) {
    extraLines.push(`Part Brand Preferences: ${a.partBrandPreferences}`);
  }
  if (a.notes) {
    extraLines.push(`Customer Notes: ${a.notes}`);
  }
  if (a.mechanicNote) {
    extraLines.push(`Mechanic / Invoice Note: ${a.mechanicNote}`);
  }
  if (a.customerDeclineNote) {
    extraLines.push(`Customer Decline Note: ${a.customerDeclineNote}`);
  }

  if (extraLines.length > 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    const wrappedExtra = extraLines.flatMap((line) =>
      doc.splitTextToSize(`• ${line}`, contentWidth - 20)
    );
    const notesHeight = 24 + wrappedExtra.length * 11 + 8;
    ensureSpace(notesHeight + 10);

    doc.setDrawColor(...SLATE_300);
    doc.setFillColor(...WHITE);
    doc.rect(marginX, y, contentWidth, notesHeight, 'FD');
    doc.setFillColor(...SLATE_100);
    doc.rect(marginX, y, contentWidth, 20, 'F');
    doc.line(marginX, y + 20, marginX + contentWidth, y + 20);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...SLATE_600);
    doc.text('LOYALTY, REFERRAL & SERVICE NOTES', marginX + 10, y + 13);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...SLATE_900);
    let noteY = y + 33;
    for (const line of wrappedExtra) {
      doc.text(line, marginX + 10, noteY);
      noteY += 11;
    }
    y += notesHeight + 12;
  }

  // ==================== FOOTER ON ALL PAGES ====================
  const pageCount = doc.getNumberOfPages();
  for (let p = 1; p <= pageCount; p++) {
    doc.setPage(p);
    doc.setDrawColor(...SLATE_300);
    doc.setLineWidth(0.5);
    doc.line(marginX, pageHeight - 36, pageWidth - marginX, pageHeight - 36);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...SLATE_600);
    doc.text(
      `Thank you for choosing ${BUSINESS_NAME}! Retain this receipt for your vehicle service & warranty records.`,
      marginX,
      pageHeight - 23
    );
    doc.text(
      `Page ${p} of ${pageCount}`,
      pageWidth - marginX,
      pageHeight - 23,
      { align: 'right' }
    );
  }

  const blob = doc.output('blob');
  const safeCode = record.code.replace(/[^A-Za-z0-9_-]/g, '');
  const filename = `SkipTheShop-Receipt-${safeCode || record.id.slice(0, 8)}.pdf`;

  return { blob, filename, doc };
}
