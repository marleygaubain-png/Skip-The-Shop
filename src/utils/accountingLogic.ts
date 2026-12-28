import type {
  Appointment,
  AppointmentStatus,
  LoyaltyMember,
  OwnerStatusFilter,
  SiteBranding,
} from '../types/booking';
import {
  buildFormattedInvoiceRows,
  formatCurrency,
  formatNumberWithCommas,
  normalizeStatus,
  resolveAddonSupply,
  type FormattedInvoiceRow,
} from './bookingLogic';
import {
  BUSINESS_NAME,
  BUSINESS_PHONE_DISPLAY,
  BUSINESS_WEBSITE_DISPLAY,
  DEFAULT_MECHANIC_NAME,
  SERVICE_BASE_LABEL,
  ZERO_LABOR_ADDONS,
} from './constants';
import { findMemberForAppointment } from './loyaltyLogic';
import { computeQuoteTotal } from './ownerLogic';
import { escapeHtml } from './quoteEmailTemplate';
import {
  formatCustomerTravelLine,
  resolveAppointmentTravelFields,
  type TravelFeeBreakdown,
} from './travelFeeLogic';
import { resolveAppointmentDepositState } from './depositLogic';

export type AccountingDateFilter = 'all' | 'this-month' | 'last-30' | 'this-year' | 'custom';
export type AccountingSortKey = 'newest' | 'oldest' | 'service-date-desc' | 'amount-desc';

export interface AccountingRecord {
  id: string;
  code: string;
  invoiceNumber: string;
  status: AppointmentStatus;
  billingStateLabel: string;
  appointment: Appointment;
  loyaltyMember: LoyaltyMember | null;
  vehicleTitle: string;
  travel: TravelFeeBreakdown;
  invoiceRows: FormattedInvoiceRow[];
  laborTotal: number;
  partsTotal: number;
  travelTotal: number;
  grandTotal: number;
  depositPaid: number;
  depositMethodLabel: string;
  depositBadgeLabel: string;
  remainingBalance: number;
  finalPaymentStatus: 'unpaid' | 'paid';
  hasFinalizedQuote: boolean;
  serviceDateLabel: string;
  createdDateLabel: string;
  quoteUpdatedLabel: string;
  updatedDateLabel: string;
  addonsSummary: string[];
}

export interface AccountingSummary {
  totalRecords: number;
  completedCount: number;
  activePipelineCount: number;
  estimateOnlyCount: number;
  declinedOrCancelledCount: number;
  completedRevenue: number;
  completedLabor: number;
  completedParts: number;
  completedTravel: number;
  activePipelineRevenue: number;
  depositsCollected: number;
  outstandingBalance: number;
  averageCompletedTicket: number;
}

export interface AccountingFilterOptions {
  status: OwnerStatusFilter;
  dateRange: AccountingDateFilter;
  customStartDate?: string;
  customEndDate?: string;
  searchQuery: string;
  sortBy: AccountingSortKey;
  referenceDate?: Date;
}

export function formatAccountingDateTime(ts: number | null | undefined): string {
  if (!ts || !Number.isFinite(ts)) return '—';
  try {
    return new Date(ts).toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return '—';
  }
}

export function formatServiceDateReadable(dateStr: string): string {
  const clean = String(dateStr || '').trim();
  const match = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return clean || 'TBD';
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const d = new Date(Date.UTC(year, month, day));
  return d.toLocaleDateString('en-US', {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function getBillingStateLabel(
  status: AppointmentStatus,
  hasQuote: boolean,
  depositPaid = 0,
  finalPaymentStatus: 'unpaid' | 'paid' = 'unpaid'
): string {
  switch (status) {
    case 'Completed':
      return finalPaymentStatus === 'unpaid' ? 'Completed / Balance Due' : 'Completed / Paid';
    case 'En Route':
      return depositPaid > 0 ? 'En Route / Deposit Paid' : 'In Progress / En Route';
    case 'Confirmed':
      return depositPaid > 0 ? 'Confirmed / Deposit Paid' : 'Confirmed / Scheduled';
    case 'Quoted':
      return 'Quoted / Pending Approval';
    case 'Estimate Requested':
      return hasQuote ? 'Estimate Quoted' : 'Estimate Pending';
    case 'Quote Declined':
      return 'Quote Declined';
    case 'Cancelled':
      return 'Cancelled';
    default:
      return status;
  }
}

export function buildAccountingRecord(
  appt: Appointment,
  loyaltyMembers: LoyaltyMember[] = []
): AccountingRecord {
  const status = normalizeStatus(appt.status);
  const travel = resolveAppointmentTravelFields(appt);
  const laborTotal =
    typeof appt.laborPrice === 'number' && Number.isFinite(appt.laborPrice)
      ? Math.max(0, Number(appt.laborPrice.toFixed(2)))
      : 0;
  const partsTotal =
    typeof appt.partsQuote === 'number' && Number.isFinite(appt.partsQuote)
      ? Math.max(0, Number(appt.partsQuote.toFixed(2)))
      : 0;
  const travelTotal = Math.max(0, Number(travel.finalTravelFee.toFixed(2)));
  const hasFinalizedQuote = appt.partsQuote !== null || appt.totalQuote !== null;
  const computedTotal = computeQuoteTotal(laborTotal, partsTotal, travelTotal);
  const grandTotal =
    typeof appt.totalQuote === 'number' && Number.isFinite(appt.totalQuote)
      ? Math.max(0, Number(appt.totalQuote.toFixed(2)))
      : computedTotal;

  const depositState = resolveAppointmentDepositState(appt, {
    overrideTotalQuote: grandTotal,
  });

  const invoiceRows = buildFormattedInvoiceRows({
    packageType: appt.packageType,
    laborPrice: laborTotal,
    oilType: appt.oilType,
    partsOption: appt.partsOption,
    addons: appt.addons || [],
    airFilterSupply: appt.airFilterSupply,
    wiperSupply: appt.wiperSupply,
    partsQuote: appt.partsQuote,
    quoteLineItems: appt.quoteLineItems ?? null,
    finalTravelFee: travelTotal,
    travelFeeWaived: travel.travelFeeWaived,
    zoneId: travel.zoneId,
    isCustomQuote: travel.isCustomQuote,
  });

  const vehicleTitle = [appt.year, appt.make, appt.model].filter(Boolean).join(' ') || 'Vehicle TBD';
  const addonsSummary = (appt.addons || []).map((addon) => {
    if (addon === ZERO_LABOR_ADDONS[0].value) {
      const supply = resolveAddonSupply(appt.airFilterSupply, appt.partsOption);
      return `Engine Air Filter (${supply === 'customer' ? 'Customer Supplied' : 'Mechanic Supplied'})`;
    }
    if (addon === ZERO_LABOR_ADDONS[1].value) {
      const supply = resolveAddonSupply(appt.wiperSupply, appt.partsOption);
      return `Wiper Blades (${supply === 'customer' ? 'Customer Supplied' : 'Mechanic Supplied'})`;
    }
    return addon;
  });

  const loyaltyMember = findMemberForAppointment(appt, loyaltyMembers);
  const cleanCode = (appt.code || `STS-${appt.id.slice(0, 4).toUpperCase()}`).toUpperCase();

  return {
    id: appt.id,
    code: cleanCode,
    invoiceNumber: `INV-${cleanCode.replace(/^STS-?/i, '')}`,
    status,
    billingStateLabel: getBillingStateLabel(
      status,
      hasFinalizedQuote,
      depositState.depositPaidAmount,
      depositState.finalPaymentStatus
    ),
    appointment: appt,
    loyaltyMember,
    vehicleTitle,
    travel,
    invoiceRows,
    laborTotal,
    partsTotal,
    travelTotal,
    grandTotal,
    depositPaid: depositState.isPaid ? depositState.depositPaidAmount : 0,
    depositMethodLabel: depositState.depositMethodLabel,
    depositBadgeLabel: depositState.badgeLabel,
    remainingBalance: depositState.remainingBalance,
    finalPaymentStatus: depositState.finalPaymentStatus,
    hasFinalizedQuote,
    serviceDateLabel: formatServiceDateReadable(appt.date),
    createdDateLabel: formatAccountingDateTime(appt.createdAt),
    quoteUpdatedLabel: formatAccountingDateTime(appt.quoteUpdatedAt),
    updatedDateLabel: formatAccountingDateTime(appt.updatedAt),
    addonsSummary,
  };
}

export function buildAccountingRecords(
  appointments: Appointment[],
  loyaltyMembers: LoyaltyMember[] = []
): AccountingRecord[] {
  return appointments.map((appt) => buildAccountingRecord(appt, loyaltyMembers));
}

export function computeAccountingSummary(records: AccountingRecord[]): AccountingSummary {
  let completedCount = 0;
  let activePipelineCount = 0;
  let estimateOnlyCount = 0;
  let declinedOrCancelledCount = 0;
  let completedRevenue = 0;
  let completedLabor = 0;
  let completedParts = 0;
  let completedTravel = 0;
  let activePipelineRevenue = 0;
  let depositsCollected = 0;
  let outstandingBalance = 0;

  for (const rec of records) {
    if (rec.depositPaid > 0) {
      depositsCollected += rec.depositPaid;
    }
    if (rec.status === 'Completed') {
      completedCount += 1;
      completedRevenue += rec.grandTotal;
      completedLabor += rec.laborTotal;
      completedParts += rec.partsTotal;
      completedTravel += rec.travelTotal;
      outstandingBalance += rec.remainingBalance;
    } else if (rec.status === 'Quoted' || rec.status === 'Confirmed' || rec.status === 'En Route') {
      activePipelineCount += 1;
      activePipelineRevenue += rec.grandTotal;
      if (rec.status === 'Confirmed' || rec.status === 'En Route') {
        outstandingBalance += rec.remainingBalance;
      }
    } else if (rec.status === 'Estimate Requested') {
      estimateOnlyCount += 1;
    } else if (rec.status === 'Quote Declined' || rec.status === 'Cancelled') {
      declinedOrCancelledCount += 1;
    }
  }

  return {
    totalRecords: records.length,
    completedCount,
    activePipelineCount,
    estimateOnlyCount,
    declinedOrCancelledCount,
    completedRevenue: Number(completedRevenue.toFixed(2)),
    completedLabor: Number(completedLabor.toFixed(2)),
    completedParts: Number(completedParts.toFixed(2)),
    completedTravel: Number(completedTravel.toFixed(2)),
    activePipelineRevenue: Number(activePipelineRevenue.toFixed(2)),
    depositsCollected: Number(depositsCollected.toFixed(2)),
    outstandingBalance: Number(outstandingBalance.toFixed(2)),
    averageCompletedTicket:
      completedCount > 0 ? Number((completedRevenue / completedCount).toFixed(2)) : 0,
  };
}

function getRecordDateIso(record: AccountingRecord): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(record.appointment.date || '')) {
    return record.appointment.date;
  }
  const d = new Date(record.appointment.createdAt || Date.now());
  return d.toISOString().slice(0, 10);
}

export function filterAndSortAccountingRecords(
  records: AccountingRecord[],
  options: AccountingFilterOptions
): AccountingRecord[] {
  const now = options.referenceDate || new Date();
  const todayIso = now.toISOString().slice(0, 10);
  const thisMonthPrefix = todayIso.slice(0, 7);
  const thisYearPrefix = todayIso.slice(0, 4);
  const thirtyDaysAgoMs = now.getTime() - 30 * 24 * 60 * 60 * 1000;
  const query = options.searchQuery.trim().toLowerCase();

  const filtered = records.filter((rec) => {
    // 1. Status filter
    if (options.status === 'DeclinedOrCancelled') {
      if (rec.status !== 'Quote Declined' && rec.status !== 'Cancelled') return false;
    } else if (options.status !== 'All' && rec.status !== options.status) {
      return false;
    }

    // 2. Date range filter (evaluates service date first, falling back to created date)
    const dateIso = getRecordDateIso(rec);
    if (options.dateRange === 'this-month') {
      if (!dateIso.startsWith(thisMonthPrefix)) return false;
    } else if (options.dateRange === 'this-year') {
      if (!dateIso.startsWith(thisYearPrefix)) return false;
    } else if (options.dateRange === 'last-30') {
      const recordMs = Math.max(
        rec.appointment.createdAt || 0,
        Date.parse(`${dateIso}T12:00:00Z`) || 0
      );
      if (recordMs < thirtyDaysAgoMs) return false;
    } else if (options.dateRange === 'custom') {
      if (options.customStartDate && dateIso < options.customStartDate) return false;
      if (options.customEndDate && dateIso > options.customEndDate) return false;
    }

    // 3. Keyword search across every booking/invoice detail
    if (query) {
      const a = rec.appointment;
      const haystack = [
        rec.code,
        rec.invoiceNumber,
        rec.status,
        rec.billingStateLabel,
        a.customerName,
        a.phone,
        a.email,
        a.address,
        rec.vehicleTitle,
        a.engine,
        a.vin,
        a.packageType,
        a.oilType,
        a.partsOption,
        a.partBrandPreferences || '',
        a.notes || '',
        a.mechanicNote || '',
        a.customerDeclineNote || '',
        a.referralCodeUsed || '',
        a.date,
        a.timeFrame,
      ]
        .join(' ')
        .toLowerCase();

      if (!haystack.includes(query)) return false;
    }

    return true;
  });

  const sorted = [...filtered];
  sorted.sort((a, b) => {
    switch (options.sortBy) {
      case 'oldest':
        return (a.appointment.createdAt || 0) - (b.appointment.createdAt || 0);
      case 'service-date-desc': {
        const cmp = getRecordDateIso(b).localeCompare(getRecordDateIso(a));
        if (cmp !== 0) return cmp;
        return (b.appointment.createdAt || 0) - (a.appointment.createdAt || 0);
      }
      case 'amount-desc':
        if (b.grandTotal !== a.grandTotal) return b.grandTotal - a.grandTotal;
        return (b.appointment.createdAt || 0) - (a.appointment.createdAt || 0);
      case 'newest':
      default:
        return (b.appointment.createdAt || 0) - (a.appointment.createdAt || 0);
    }
  });

  return sorted;
}

function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  const raw = value === null || value === undefined ? '' : String(value);
  // Mitigate spreadsheet formula injection while preserving plain text readability
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function buildAccountingCsv(records: AccountingRecord[]): string {
  const headers = [
    'Invoice #',
    'Confirmation Code',
    'Status',
    'Service Date',
    'Arrival Window',
    'Booked Timestamp',
    'Customer Name',
    'Phone',
    'Email',
    'Service Address',
    'Service Zone',
    'Vehicle',
    'Engine',
    'VIN',
    'Mileage',
    'Package',
    'Oil Type',
    'Parts Option',
    'Add-Ons',
    'Labor ($)',
    'Parts ($)',
    'Travel Fee ($)',
    'Travel Waived',
    'Grand Total ($)',
    'Deposit Paid ($)',
    'Deposit Method',
    'Remaining Balance ($)',
    'Final Payment Status',
    'Loyalty Reward Redeemed',
    'Loyalty Stamp Awarded',
    'Referral Code Used',
    'Customer Notes',
    'Mechanic Notes',
    'Decline Notes',
  ];

  const rows = records.map((rec) => {
    const a = rec.appointment;
    return [
      rec.invoiceNumber,
      rec.code,
      rec.status,
      a.date,
      a.timeFrame,
      rec.createdDateLabel,
      a.customerName,
      a.phone,
      a.email,
      a.address,
      rec.travel.zoneName,
      rec.vehicleTitle,
      a.engine,
      a.vin,
      a.mileage > 0 ? a.mileage : '',
      a.packageType,
      a.oilType,
      a.partsOption,
      rec.addonsSummary.join('; '),
      rec.laborTotal.toFixed(2),
      rec.partsTotal.toFixed(2),
      rec.travelTotal.toFixed(2),
      rec.travel.travelFeeWaived ? 'Yes' : 'No',
      rec.grandTotal.toFixed(2),
      rec.depositPaid.toFixed(2),
      rec.depositMethodLabel || '',
      rec.remainingBalance.toFixed(2),
      rec.finalPaymentStatus,
      a.loyaltyRewardRedeemed ? 'Yes' : 'No',
      a.loyaltyStampAwarded ? 'Yes' : 'No',
      a.referralCodeUsed || '',
      a.notes || '',
      a.mechanicNote || '',
      a.customerDeclineNote || '',
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  return [headers.map(escapeCsvCell).join(','), ...rows].join('\r\n');
}

export function buildPrintableReceiptHtml(
  record: AccountingRecord,
  branding?: Partial<SiteBranding>
): string {
  const a = record.appointment;
  const mechanicName = (branding?.mechanicName || '').trim() || DEFAULT_MECHANIC_NAME;
  const zoneText = record.travel.matchedCity
    ? `${record.travel.zoneName} (${record.travel.matchedCity})`
    : record.travel.zoneName;
  const travelSummaryLine = formatCustomerTravelLine({
    finalTravelFee: record.travel.finalTravelFee,
    travelFeeWaived: record.travel.travelFeeWaived,
    zoneId: record.travel.zoneId,
    isCustomQuote: record.travel.isCustomQuote,
  });

  const rowsHtml = record.invoiceRows
    .map((row) => {
      const amountText = row.isFreeLabor
        ? '$0.00 FREE'
        : row.isCustomerSupplied
          ? '$0.00 (Customer Supplied)'
          : `$${formatCurrency(row.amount)}`;
      const badgeHtml = row.badge
        ? ` <span class="badge">${escapeHtml(row.badge)}</span>`
        : '';
      const detailHtml =
        row.detail && !row.badge
          ? `<div class="row-detail">${escapeHtml(row.detail)}</div>`
          : '';
      return `<tr>
        <td>
          <div class="row-label">${escapeHtml(row.label)}${badgeHtml}</div>
          ${detailHtml}
        </td>
        <td class="amount">${escapeHtml(amountText)}</td>
      </tr>`;
    })
    .join('\n');

  const loyaltyItems: string[] = [];
  if (record.loyaltyMember) {
    loyaltyItems.push(
      `Driveway Rewards Member: ${record.loyaltyMember.name} (${record.loyaltyMember.stamps}/4 stamps, ${record.loyaltyMember.availableRewards} available reward${record.loyaltyMember.availableRewards === 1 ? '' : 's'})`
    );
  }
  if (a.loyaltyRewardRedeemed) {
    loyaltyItems.push('Reward Redeemed: Free Basic Labor ($35.00 credit applied)');
  } else if (a.applyLoyaltyReward) {
    loyaltyItems.push('Customer Requested Loyalty Reward Redemption');
  }
  if (a.loyaltyStampAwarded) {
    loyaltyItems.push('Loyalty Stamp Awarded (+1 stamp)');
  }
  if (a.referralCodeUsed) {
    loyaltyItems.push(
      `Referral Code Used: ${a.referralCodeUsed}${a.referrerStampAwarded ? ' (Referrer Bonus Awarded)' : ''}`
    );
  }

  const notesBlocks: string[] = [];
  if (a.partBrandPreferences) {
    notesBlocks.push(
      `<div class="note-item"><strong>Part Brand Preferences:</strong> ${escapeHtml(a.partBrandPreferences)}</div>`
    );
  }
  if (a.notes) {
    notesBlocks.push(
      `<div class="note-item"><strong>Customer Notes:</strong> ${escapeHtml(a.notes)}</div>`
    );
  }
  if (a.mechanicNote) {
    notesBlocks.push(
      `<div class="note-item"><strong>Mechanic / Invoice Note:</strong> ${escapeHtml(a.mechanicNote)}</div>`
    );
  }
  if (a.customerDeclineNote) {
    notesBlocks.push(
      `<div class="note-item"><strong>Customer Decline Note:</strong> ${escapeHtml(a.customerDeclineNote)}</div>`
    );
  }

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Receipt ${escapeHtml(record.invoiceNumber)} — ${escapeHtml(BUSINESS_NAME)}</title>
  <style>
    @page { size: letter portrait; margin: 0.5in; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 0;
      font-family: "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif;
      color: #0f172a;
      background: #ffffff;
      font-size: 12px;
      line-height: 1.45;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .sheet {
      max-width: 780px;
      margin: 0 auto;
      padding: 8px 4px;
    }
    .header {
      background: #111317;
      color: #ffffff;
      padding: 20px 24px;
      border-bottom: 4px solid #D62828;
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
    }
    .brand-name {
      font-size: 20px;
      font-weight: 800;
      letter-spacing: 0.03em;
      margin: 0 0 4px 0;
    }
    .brand-name span { color: #EF4444; }
    .brand-sub {
      color: #cbd5e1;
      font-size: 11px;
      margin: 0;
    }
    .doc-meta {
      text-align: right;
    }
    .doc-title {
      font-size: 16px;
      font-weight: 800;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      margin: 0 0 4px 0;
    }
    .doc-code {
      font-family: "JetBrains Mono", ui-monospace, monospace;
      font-size: 13px;
      font-weight: 700;
      color: #f8fafc;
    }
    .doc-status {
      display: inline-block;
      margin-top: 6px;
      padding: 3px 9px;
      border: 1px solid #475569;
      background: #1e242e;
      color: #f1f5f9;
      font-size: 10px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }
    .grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 16px;
      margin-top: 16px;
    }
    .box {
      border: 1px solid #cbd5e1;
      padding: 12px 14px;
      background: #ffffff;
    }
    .box-title {
      font-size: 10px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: #475569;
      border-bottom: 1px solid #e2e8f0;
      padding-bottom: 5px;
      margin: 0 0 8px 0;
    }
    .kv {
      margin: 3px 0;
      font-size: 11.5px;
    }
    .kv strong { color: #0f172a; }
    .mono {
      font-family: "JetBrains Mono", ui-monospace, monospace;
      font-variant-numeric: tabular-nums;
    }
    .section {
      margin-top: 16px;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      border: 1px solid #cbd5e1;
    }
    thead th {
      background: #f1f5f9;
      color: #1e293b;
      text-align: left;
      padding: 8px 12px;
      font-size: 10px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      border-bottom: 1px solid #cbd5e1;
    }
    thead th.amount { text-align: right; }
    tbody td {
      padding: 9px 12px;
      border-bottom: 1px solid #e2e8f0;
      vertical-align: top;
    }
    .row-label { font-weight: 700; color: #0f172a; }
    .row-detail { font-size: 10.5px; color: #475569; margin-top: 2px; }
    .badge {
      display: inline-block;
      margin-left: 6px;
      padding: 1px 6px;
      border: 1px solid #a7f3d0;
      background: #ecfdf5;
      color: #047857;
      font-size: 9.5px;
      font-weight: 700;
    }
    td.amount {
      text-align: right;
      white-space: nowrap;
      font-weight: 700;
      font-family: "JetBrains Mono", ui-monospace, monospace;
      font-variant-numeric: tabular-nums;
    }
    .totals-wrap {
      display: flex;
      justify-content: flex-end;
      margin-top: 10px;
    }
    .totals {
      width: 280px;
      border: 1px solid #cbd5e1;
    }
    .totals-row {
      display: flex;
      justify-content: space-between;
      padding: 6px 12px;
      border-bottom: 1px solid #e2e8f0;
      font-size: 11.5px;
    }
    .totals-grand {
      display: flex;
      justify-content: space-between;
      padding: 10px 12px;
      background: #111317;
      color: #ffffff;
      font-size: 14px;
      font-weight: 800;
    }
    .note-item {
      margin: 4px 0;
      font-size: 11px;
      color: #1e293b;
    }
    .footer {
      margin-top: 20px;
      padding-top: 10px;
      border-top: 1px solid #cbd5e1;
      display: flex;
      justify-content: space-between;
      gap: 12px;
      font-size: 10px;
      color: #475569;
    }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="header">
      <div>
        <h1 class="brand-name">SKIP THE SHOP <span>L.L.C.</span></h1>
        <p class="brand-sub">Mobile Oil Changes &amp; Preventive Maintenance · ${escapeHtml(SERVICE_BASE_LABEL)}</p>
        <p class="brand-sub">Technician: ${escapeHtml(mechanicName)} · Call Only: ${escapeHtml(BUSINESS_PHONE_DISPLAY)} · ${escapeHtml(BUSINESS_WEBSITE_DISPLAY)}</p>
      </div>
      <div class="doc-meta">
        <div class="doc-title">Service Receipt &amp; Invoice</div>
        <div class="doc-code">${escapeHtml(record.invoiceNumber)} · ${escapeHtml(record.code)}</div>
        <div class="doc-status">${escapeHtml(record.billingStateLabel)}</div>
      </div>
    </div>

    <div class="grid">
      <div class="box">
        <h2 class="box-title">Customer &amp; Service Location</h2>
        <div class="kv"><strong>Name:</strong> ${escapeHtml(a.customerName || '—')}</div>
        <div class="kv"><strong>Phone:</strong> ${escapeHtml(a.phone || '—')}</div>
        <div class="kv"><strong>Email:</strong> ${escapeHtml(a.email || 'Not provided')}</div>
        <div class="kv"><strong>Address:</strong> ${escapeHtml(a.address || '—')}</div>
        <div class="kv"><strong>Service Zone:</strong> ${escapeHtml(zoneText)}</div>
        <div class="kv"><strong>Travel Terms:</strong> ${escapeHtml(travelSummaryLine)}</div>
      </div>

      <div class="box">
        <h2 class="box-title">Vehicle &amp; Appointment Record</h2>
        <div class="kv"><strong>Vehicle:</strong> ${escapeHtml(record.vehicleTitle)}</div>
        <div class="kv"><strong>Engine / Spec:</strong> ${escapeHtml([a.engine, a.driveType, a.fuelType].filter(Boolean).join(' · ') || '—')}</div>
        <div class="kv"><strong>VIN:</strong> <span class="mono">${escapeHtml(a.vin || 'Not provided')}</span></div>
        <div class="kv"><strong>Odometer:</strong> <span class="mono">${a.mileage > 0 ? `${escapeHtml(formatNumberWithCommas(a.mileage))} mi` : 'Not provided'}</span></div>
        <div class="kv"><strong>Scheduled:</strong> ${escapeHtml(record.serviceDateLabel)} @ ${escapeHtml(a.timeFrame || 'TBD')}</div>
        <div class="kv"><strong>Booked:</strong> ${escapeHtml(record.createdDateLabel)}</div>
        ${record.quoteUpdatedLabel !== '—' ? `<div class="kv"><strong>Quote Sent:</strong> ${escapeHtml(record.quoteUpdatedLabel)}</div>` : ''}
      </div>
    </div>

    <div class="section box">
      <h2 class="box-title">Service Configuration</h2>
      <div class="kv"><strong>Package:</strong> ${escapeHtml(a.packageType)} · <strong>Oil Type:</strong> ${escapeHtml(a.oilType || 'Standard')}</div>
      <div class="kv"><strong>Parts Option:</strong> ${escapeHtml(a.partsOption || 'Mechanic supplies parts')}</div>
      <div class="kv"><strong>Add-On Services:</strong> ${escapeHtml(record.addonsSummary.length > 0 ? record.addonsSummary.join(' · ') : 'None requested')}</div>
    </div>

    <div class="section">
      <table>
        <thead>
          <tr>
            <th>Itemized Service, Parts &amp; Travel Breakdown</th>
            <th class="amount">Amount</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
        </tbody>
      </table>

      <div class="totals-wrap">
        <div class="totals">
          <div class="totals-row">
            <span>Service Labor</span>
            <span class="mono">$${formatCurrency(record.laborTotal)}</span>
          </div>
          <div class="totals-row">
            <span>Parts Subtotal</span>
            <span class="mono">$${formatCurrency(record.partsTotal)}</span>
          </div>
          <div class="totals-row">
            <span>Mobile Travel${record.travel.travelFeeWaived ? ' (Waived)' : ''}</span>
            <span class="mono">$${formatCurrency(record.travelTotal)}</span>
          </div>
          <div class="totals-grand">
            <span>GRAND TOTAL</span>
            <span class="mono">$${formatCurrency(record.grandTotal)}</span>
          </div>
          ${
            record.depositPaid > 0
              ? `<div class="totals-row">
                  <span>Slot Deposit Paid${record.depositMethodLabel ? ` (${escapeHtml(record.depositMethodLabel)})` : ''}</span>
                  <span class="mono">-$${formatCurrency(record.depositPaid)}</span>
                </div>`
              : ''
          }
          <div class="totals-row" style="font-weight:800;border-bottom:none;">
            <span>${record.finalPaymentStatus === 'paid' ? 'BALANCE DUE (PAID IN FULL)' : 'REMAINING BALANCE DUE'}</span>
            <span class="mono">$${formatCurrency(record.remainingBalance)}</span>
          </div>
        </div>
      </div>
    </div>

    ${
      loyaltyItems.length > 0 || notesBlocks.length > 0
        ? `<div class="section box">
            <h2 class="box-title">Loyalty, Referral &amp; Service Notes</h2>
            ${loyaltyItems.map((line) => `<div class="note-item">• ${escapeHtml(line)}</div>`).join('')}
            ${notesBlocks.join('')}
          </div>`
        : ''
    }

    <div class="footer">
      <div>Thank you for choosing ${escapeHtml(BUSINESS_NAME)}! Retain this receipt for your vehicle maintenance &amp; warranty records.</div>
      <div class="mono">Record ID: ${escapeHtml(record.id.slice(0, 12))}</div>
    </div>
  </div>
</body>
</html>`;
}
