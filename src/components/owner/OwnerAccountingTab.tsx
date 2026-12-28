import { useMemo, useState } from 'react';
import {
  ChevronRight,
  Download,
  FileText,
  Plus,
  RotateCcw,
  Search,
} from 'lucide-react';
import type {
  Appointment,
  AppointmentStatus,
  LoyaltyMember,
  OwnerStatusFilter,
  SiteBranding,
} from '../../types/booking';
import {
  buildAccountingCsv,
  buildAccountingRecords,
  computeAccountingSummary,
  filterAndSortAccountingRecords,
  type AccountingDateFilter,
  type AccountingRecord,
  type AccountingSortKey,
} from '../../utils/accountingLogic';
import { formatCurrency, formatNumberWithCommas } from '../../utils/bookingLogic';
import { AccountingReceiptModal } from './AccountingReceiptModal';

interface OwnerAccountingTabProps {
  appointments: Appointment[];
  loyaltyMembers: LoyaltyMember[];
  siteBranding: SiteBranding;
  onJumpToAppointment: (appointmentId: string) => void;
  onOpenNewBooking: () => void;
  onShowToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

const STATUS_FILTERS: Array<{ key: OwnerStatusFilter; label: string }> = [
  { key: 'All', label: 'All Records' },
  { key: 'Completed', label: 'Completed' },
  { key: 'Confirmed', label: 'Confirmed' },
  { key: 'Quoted', label: 'Quoted' },
  { key: 'En Route', label: 'En Route' },
  { key: 'Estimate Requested', label: 'Estimate Only' },
  { key: 'DeclinedOrCancelled', label: 'Declined / Cancelled' },
];

function getStatusTextTone(status: AppointmentStatus): string {
  switch (status) {
    case 'Completed':
      return 'text-emerald-700';
    case 'Confirmed':
      return 'text-emerald-700';
    case 'En Route':
      return 'text-indigo-700';
    case 'Quoted':
      return 'text-blue-700';
    case 'Estimate Requested':
      return 'text-amber-700';
    case 'Quote Declined':
      return 'text-orange-700';
    case 'Cancelled':
      return 'text-crimson';
    default:
      return 'text-slate-700';
  }
}

export function OwnerAccountingTab({
  appointments,
  loyaltyMembers,
  siteBranding,
  onJumpToAppointment,
  onOpenNewBooking,
  onShowToast,
}: OwnerAccountingTabProps) {
  const [statusFilter, setStatusFilter] = useState<OwnerStatusFilter>('All');
  const [dateRange, setDateRange] = useState<AccountingDateFilter>('all');
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  const [sortBy, setSortBy] = useState<AccountingSortKey>('newest');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRecordId, setSelectedRecordId] = useState<string | null>(null);

  const allRecords = useMemo(
    () => buildAccountingRecords(appointments, loyaltyMembers),
    [appointments, loyaltyMembers]
  );

  const filteredRecords = useMemo(
    () =>
      filterAndSortAccountingRecords(allRecords, {
        status: statusFilter,
        dateRange,
        customStartDate,
        customEndDate,
        searchQuery,
        sortBy,
      }),
    [allRecords, statusFilter, dateRange, customStartDate, customEndDate, searchQuery, sortBy]
  );

  const summary = useMemo(
    () => computeAccountingSummary(filteredRecords),
    [filteredRecords]
  );

  const selectedRecord: AccountingRecord | null = useMemo(() => {
    if (!selectedRecordId) return null;
    return allRecords.find((r) => r.id === selectedRecordId) || null;
  }, [allRecords, selectedRecordId]);

  const hasActiveFilters =
    statusFilter !== 'All' ||
    dateRange !== 'all' ||
    searchQuery.trim().length > 0 ||
    customStartDate !== '' ||
    customEndDate !== '';

  const handleResetFilters = () => {
    setStatusFilter('All');
    setDateRange('all');
    setCustomStartDate('');
    setCustomEndDate('');
    setSortBy('newest');
    setSearchQuery('');
  };

  const handleExportCsv = () => {
    if (filteredRecords.length === 0) {
      onShowToast('No accounting records match your current filter to export.', 'info');
      return;
    }
    try {
      const csv = buildAccountingCsv(filteredRecords);
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const today = new Date().toISOString().slice(0, 10);
      const link = document.createElement('a');
      link.href = url;
      link.download = `SkipTheShop-Accounting-${today}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      onShowToast(
        `Exported ${filteredRecords.length} accounting record${filteredRecords.length === 1 ? '' : 's'} to CSV.`,
        'success'
      );
    } catch (err) {
      console.error('CSV export failed:', err);
      onShowToast('Could not export CSV right now.', 'error');
    }
  };

  return (
    <section className="tab-panel-active space-y-5" aria-label="Accounting Ledger and Receipt History">
      {/* Page Title & Primary Export Action */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="font-slab font-extrabold text-xl sm:text-2xl text-charcoal tracking-tight">
            Accounting &amp; Booking Ledger
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            Complete history of every booking, itemized invoice, travel fee, and loyalty credit.
            Click any record to open its PDF and printable receipt.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 bg-white hover:bg-slate-50 border border-slate-300 text-charcoal font-bold text-xs px-3.5 py-2 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5 text-slate-600" aria-hidden="true" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={onOpenNewBooking}
            className="inline-flex items-center gap-1.5 bg-crimson hover:bg-crimson-dark text-white font-extrabold text-xs px-3.5 py-2 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Log Booking</span>
          </button>
        </div>
      </div>

      {/* 4-Column Financial Summary Strip (Single Elevation, Tabular Numerals) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200 overflow-hidden">
        <div className="p-4">
          <div className="text-xs font-semibold text-slate-500">Completed Revenue</div>
          <div className="mt-1 font-mono font-extrabold text-2xl text-charcoal tabular-nums">
            ${formatCurrency(summary.completedRevenue)}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 font-mono tabular-nums">
            <span className="whitespace-nowrap">Labor ${formatCurrency(summary.completedLabor)}</span>
            <span aria-hidden="true" className="text-slate-300">·</span>
            <span className="whitespace-nowrap">Parts ${formatCurrency(summary.completedParts)}</span>
            <span aria-hidden="true" className="text-slate-300">·</span>
            <span className="whitespace-nowrap">Travel ${formatCurrency(summary.completedTravel)}</span>
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs font-semibold text-slate-500">Active Pipeline</div>
          <div className="mt-1 font-mono font-extrabold text-2xl text-charcoal tabular-nums">
            ${formatCurrency(summary.activePipelineRevenue)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {summary.activePipelineCount} quoted, confirmed, or en-route{' '}
            {summary.activePipelineCount === 1 ? 'job' : 'jobs'}
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs font-semibold text-slate-500">Deposits Collected</div>
          <div className="mt-1 font-mono font-extrabold text-2xl text-emerald-700 tabular-nums">
            ${formatCurrency(summary.depositsCollected)}
          </div>
          <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            Outstanding balance: ${formatCurrency(summary.outstandingBalance)}
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs font-semibold text-slate-500">Avg. Completed Ticket</div>
          <div className="mt-1 font-mono font-extrabold text-2xl text-charcoal tabular-nums">
            ${formatCurrency(summary.averageCompletedTicket)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {summary.completedCount > 0
              ? `${summary.completedCount} completed · ${summary.totalRecords} total shown`
              : `${summary.totalRecords} total records shown`}
          </div>
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-col lg:flex-row gap-3">
          {/* Search Input */}
          <div className="relative flex-1 min-w-0">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search invoice #, code, customer, phone, vehicle, VIN, address, or notes..."
              aria-label="Search accounting records"
              className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-charcoal"
            />
          </div>

          {/* Date Range & Sort Selects */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <select
              aria-label="Filter by date range"
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value as AccountingDateFilter)}
              className="px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:bg-white focus:border-charcoal"
            >
              <option value="all">All Time</option>
              <option value="this-month">This Month</option>
              <option value="last-30">Last 30 Days</option>
              <option value="this-year">This Year</option>
              <option value="custom">Custom Range</option>
            </select>

            <select
              aria-label="Sort accounting records"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as AccountingSortKey)}
              className="px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:bg-white focus:border-charcoal"
            >
              <option value="newest">Sort: Newest Booked</option>
              <option value="service-date-desc">Sort: Service Date</option>
              <option value="amount-desc">Sort: Highest Total</option>
              <option value="oldest">Sort: Oldest First</option>
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-bold text-slate-600 hover:text-crimson rounded-lg transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>

        {/* Custom Date Range Pickers */}
        {dateRange === 'custom' && (
          <div className="flex flex-wrap items-center gap-3 pt-1 text-xs">
            <label className="inline-flex items-center gap-2 font-semibold text-slate-700">
              <span>From:</span>
              <input
                type="date"
                value={customStartDate}
                onChange={(e) => setCustomStartDate(e.target.value)}
                className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-mono"
              />
            </label>
            <label className="inline-flex items-center gap-2 font-semibold text-slate-700">
              <span>To:</span>
              <input
                type="date"
                value={customEndDate}
                onChange={(e) => setCustomEndDate(e.target.value)}
                className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-mono"
              />
            </label>
          </div>
        )}

        {/* Interactive Status Filter Controls */}
        <div
          role="group"
          aria-label="Filter accounting records by status"
          className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto no-scrollbar"
        >
          {STATUS_FILTERS.map((item) => {
            const active = statusFilter === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setStatusFilter(item.key)}
                className={`px-3 py-1.5 text-xs font-bold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-white text-charcoal shadow-xs'
                    : 'text-slate-600 hover:text-charcoal'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* One-by-One Detailed Booking & Invoice List */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 sm:px-5 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2 text-xs font-bold text-slate-600">
          <span>
            Showing <strong className="text-charcoal font-mono tabular-nums">{filteredRecords.length}</strong>{' '}
            of <strong className="text-charcoal font-mono tabular-nums">{allRecords.length}</strong>{' '}
            {allRecords.length === 1 ? 'record' : 'records'}
          </span>
          <span className="hidden sm:inline text-slate-500 font-medium">
            Click any row to open full PDF &amp; printable receipt
          </span>
        </div>

        {allRecords.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <h3 className="font-slab font-bold text-base text-charcoal">
              No Booking or Invoice History Yet
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto">
              Every customer booking, itemized quote, completed job, travel fee, and loyalty credit
              automatically appears here with one-click PDF and printable receipts.
            </p>
            <div className="pt-1">
              <button
                type="button"
                onClick={onOpenNewBooking}
                className="inline-flex items-center gap-1.5 bg-crimson hover:bg-crimson-dark text-white font-extrabold text-xs px-4 py-2.5 rounded-lg transition-colors"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Log First Booking</span>
              </button>
            </div>
          </div>
        ) : filteredRecords.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <h3 className="font-slab font-bold text-base text-charcoal">
              No Records Match Your Filters
            </h3>
            <p className="text-xs sm:text-sm text-slate-600">
              Try clearing your search keyword, status filter, or date range.
            </p>
            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex items-center gap-1.5 bg-charcoal hover:bg-slate-800 text-white font-bold text-xs px-4 py-2 rounded-lg transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Reset All Filters</span>
            </button>
          </div>
        ) : (
          <ul className="divide-y divide-slate-200" aria-label="Accounting booking records list">
            {filteredRecords.map((rec) => {
              const a = rec.appointment;
              const statusTone = getStatusTextTone(rec.status);
              return (
                <li key={rec.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedRecordId(rec.id)}
                    aria-label={`Open PDF and printable receipt for ${rec.invoiceNumber} ${a.customerName}`}
                    className="w-full text-left px-4 sm:px-5 py-4 hover:bg-slate-50 focus-visible:outline-none focus-visible:bg-slate-50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-crimson transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  >
                    {/* Left / Main Detailed Summary */}
                    <div className="min-w-0 flex-1 space-y-1.5">
                      {/* Row 1: Invoice #, Code, Status & Service Date (clean unboxed metadata) */}
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                        <span className="font-mono font-extrabold text-charcoal tabular-nums">
                          {rec.invoiceNumber}
                        </span>
                        <span className="text-slate-300" aria-hidden="true">·</span>
                        <span className="font-mono font-semibold text-slate-600 tabular-nums">
                          {rec.code}
                        </span>
                        <span className="text-slate-300" aria-hidden="true">·</span>
                        <span className={`font-bold ${statusTone}`}>
                          {rec.billingStateLabel}
                        </span>
                        <span className="text-slate-300" aria-hidden="true">·</span>
                        <span className="text-slate-600 font-mono tabular-nums">
                          Service: {rec.serviceDateLabel} @ {a.timeFrame}
                        </span>
                      </div>

                      {/* Row 2: Customer Name & Vehicle Title */}
                      <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                        <span className="font-bold text-sm sm:text-base text-charcoal">
                          {a.customerName || 'Customer'}
                        </span>
                        <span className="text-xs sm:text-sm font-semibold text-slate-700">
                          {rec.vehicleTitle}
                          {a.engine ? ` (${a.engine})` : ''}
                        </span>
                      </div>

                      {/* Row 3: Contact, Address, Distance, VIN/Mileage */}
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600">
                        <span className="font-mono tabular-nums">{a.phone}</span>
                        {a.email && (
                          <>
                            <span className="text-slate-300" aria-hidden="true">·</span>
                            <span>{a.email}</span>
                          </>
                        )}
                        <span className="text-slate-300" aria-hidden="true">·</span>
                        <span className="truncate max-w-md">{a.address}</span>
                        {rec.travel.zoneId && (
                          <>
                            <span className="text-slate-300" aria-hidden="true">·</span>
                            <span className="font-semibold text-slate-700">
                              {rec.travel.zoneName}
                            </span>
                          </>
                        )}
                        {a.vin && (
                          <>
                            <span className="text-slate-300" aria-hidden="true">·</span>
                            <span className="font-mono">VIN {a.vin}</span>
                          </>
                        )}
                        {a.mileage > 0 && (
                          <>
                            <span className="text-slate-300" aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              {formatNumberWithCommas(a.mileage)} mi odo
                            </span>
                          </>
                        )}
                      </div>

                      {/* Row 4: Package, Oil, Add-Ons, Loyalty/Referral Flags & Booked Timestamp */}
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                        <span className="font-semibold text-slate-700">{a.packageType}</span>
                        <span className="text-slate-300" aria-hidden="true">·</span>
                        <span>{a.oilType}</span>
                        {rec.addonsSummary.length > 0 && (
                          <>
                            <span className="text-slate-300" aria-hidden="true">·</span>
                            <span>{rec.addonsSummary.join(', ')}</span>
                          </>
                        )}
                        {a.loyaltyRewardRedeemed && (
                          <>
                            <span className="text-slate-300" aria-hidden="true">·</span>
                            <span className="font-semibold text-emerald-700">Reward Redeemed</span>
                          </>
                        )}
                        {a.loyaltyStampAwarded && (
                          <>
                            <span className="text-slate-300" aria-hidden="true">·</span>
                            <span className="font-semibold text-emerald-700">Stamp Awarded</span>
                          </>
                        )}
                        {a.referralCodeUsed && (
                          <>
                            <span className="text-slate-300" aria-hidden="true">·</span>
                            <span className="font-mono">Ref: {a.referralCodeUsed}</span>
                          </>
                        )}
                        <span className="text-slate-300" aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">Booked {rec.createdDateLabel}</span>
                      </div>
                    </div>

                    {/* Right Financial Column & PDF Affordance */}
                    <div className="flex items-center justify-between lg:justify-end gap-5 pt-2 lg:pt-0 border-t lg:border-t-0 border-slate-100 shrink-0">
                      <div className="lg:text-right">
                        <div className="font-mono font-extrabold text-base sm:text-lg text-charcoal tabular-nums">
                          ${formatCurrency(rec.grandTotal)}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                          Labor ${formatCurrency(rec.laborTotal)} · Parts $
                          {formatCurrency(rec.partsTotal)} · Travel $
                          {formatCurrency(rec.travelTotal)}
                          {rec.travel.travelFeeWaived ? ' (Waived)' : ''}
                        </div>
                        {(rec.depositPaid > 0 || rec.hasFinalizedQuote) && (
                          <div className="text-[11px] font-mono font-semibold tabular-nums mt-0.5">
                            {rec.depositPaid > 0 && (
                              <span className="text-emerald-700">
                                Deposit Paid ${formatCurrency(rec.depositPaid)}
                                {rec.depositMethodLabel ? ` (${rec.depositMethodLabel})` : ''} ·{' '}
                              </span>
                            )}
                            <span
                              className={
                                rec.remainingBalance === 0 ? 'text-emerald-700' : 'text-slate-600'
                              }
                            >
                              Balance ${formatCurrency(rec.remainingBalance)}
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="inline-flex items-center gap-1.5 text-xs font-bold text-crimson whitespace-nowrap shrink-0">
                        <FileText className="w-4 h-4" aria-hidden="true" />
                        <span>PDF / Receipt</span>
                        <ChevronRight className="w-4 h-4" aria-hidden="true" />
                      </div>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Click-to-Open PDF & Printable Receipt Modal */}
      <AccountingReceiptModal
        record={selectedRecord}
        siteBranding={siteBranding}
        onClose={() => setSelectedRecordId(null)}
        onJumpToDispatch={onJumpToAppointment}
        onShowToast={onShowToast}
      />
    </section>
  );
}
