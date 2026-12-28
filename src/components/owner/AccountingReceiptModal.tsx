import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Download,
  ExternalLink,
  FileText,
  Printer,
  Receipt,
  X,
} from 'lucide-react';
import type { SiteBranding } from '../../types/booking';
import {
  buildPrintableReceiptHtml,
  type AccountingRecord,
} from '../../utils/accountingLogic';
import { formatCurrency, formatNumberWithCommas } from '../../utils/bookingLogic';
import {
  BUSINESS_NAME,
  BUSINESS_PHONE_DISPLAY,
  BUSINESS_WEBSITE_DISPLAY,
  DEFAULT_MECHANIC_NAME,
  SERVICE_BASE_LABEL,
} from '../../utils/constants';
import { generateReceiptPdf } from '../../utils/receiptPdfGenerator';
import { formatCustomerTravelLine } from '../../utils/travelFeeLogic';
import { BrandLogo } from '../BrandLogo';

interface AccountingReceiptModalProps {
  record: AccountingRecord | null;
  siteBranding: SiteBranding;
  onClose: () => void;
  onJumpToDispatch?: (appointmentId: string) => void;
  onShowToast?: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

type ModalViewMode = 'receipt' | 'pdf';

export function AccountingReceiptModal({
  record,
  siteBranding,
  onClose,
  onJumpToDispatch,
  onShowToast,
}: AccountingReceiptModalProps) {
  const [viewMode, setViewMode] = useState<ModalViewMode>('receipt');
  const [pdfState, setPdfState] = useState<{
    url: string;
    filename: string;
    error: string | null;
  }>({ url: '', filename: '', error: null });
  const printFrameRef = useRef<HTMLIFrameElement | null>(null);

  // Reset to printable receipt view and generate a fresh PDF Blob whenever record changes
  useEffect(() => {
    if (!record) {
      setPdfState({ url: '', filename: '', error: null });
      return;
    }

    setViewMode('receipt');
    let objectUrl = '';
    try {
      const generated = generateReceiptPdf(record, siteBranding);
      objectUrl = URL.createObjectURL(generated.blob);
      setPdfState({
        url: objectUrl,
        filename: generated.filename,
        error: null,
      });
    } catch (err) {
      console.error('Failed to generate receipt PDF:', err);
      setPdfState({
        url: '',
        filename: `SkipTheShop-Receipt-${record.code}.pdf`,
        error: 'Could not build PDF preview in this browser. You can still print the receipt below.',
      });
    }

    return () => {
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [record, siteBranding]);

  // Close on Escape key
  useEffect(() => {
    if (!record) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [record, onClose]);

  const printableHtml = useMemo(() => {
    if (!record) return '';
    return buildPrintableReceiptHtml(record, siteBranding);
  }, [record, siteBranding]);

  const handleDownloadPdf = useCallback(() => {
    if (!record) return;
    try {
      let downloadUrl = pdfState.url;
      let filename = pdfState.filename;
      let ephemeralUrl = '';

      if (!downloadUrl) {
        const generated = generateReceiptPdf(record, siteBranding);
        ephemeralUrl = URL.createObjectURL(generated.blob);
        downloadUrl = ephemeralUrl;
        filename = generated.filename;
      }

      const link = document.createElement('a');
      link.href = downloadUrl;
      link.download = filename || `SkipTheShop-Receipt-${record.code}.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      if (ephemeralUrl) {
        setTimeout(() => URL.revokeObjectURL(ephemeralUrl), 1500);
      }

      onShowToast?.(`Downloaded ${link.download}`, 'success');
    } catch (err) {
      console.error('PDF download failed:', err);
      onShowToast?.('Could not download the PDF right now. Try Print Receipt instead.', 'error');
    }
  }, [record, pdfState, siteBranding, onShowToast]);

  const handlePrintReceipt = useCallback(() => {
    if (!record || !printableHtml) return;
    try {
      const frame = printFrameRef.current;
      if (frame && frame.contentWindow) {
        const doc = frame.contentDocument || frame.contentWindow.document;
        doc.open();
        doc.write(printableHtml);
        doc.close();
        setTimeout(() => {
          try {
            frame.contentWindow?.focus();
            frame.contentWindow?.print();
          } catch (printErr) {
            console.error('Iframe print failed:', printErr);
            window.print();
          }
        }, 120);
        return;
      }
      window.print();
    } catch (err) {
      console.error('Print failed:', err);
      onShowToast?.('Could not open print dialog. Use Download PDF to save and print.', 'error');
    }
  }, [record, printableHtml, onShowToast]);

  if (!record) return null;

  const a = record.appointment;
  const mechanicName = (siteBranding.mechanicName || '').trim() || DEFAULT_MECHANIC_NAME;
  const travelSummaryLine = formatCustomerTravelLine({
    finalTravelFee: record.travel.finalTravelFee,
    travelFeeWaived: record.travel.travelFeeWaived,
    zoneId: record.travel.zoneId,
    isCustomQuote: record.travel.isCustomQuote,
  });

  const modalContent = (
    <div
      className="fixed inset-0 z-[100] bg-black/75 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="accounting-receipt-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {/* Hidden same-origin iframe used for clean, popup-free printing */}
      <iframe
        ref={printFrameRef}
        title="Printable Receipt Frame"
        className="hidden"
        aria-hidden="true"
      />

      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Modal Command Bar */}
        <div className="bg-charcoal text-white px-4 sm:px-6 py-3.5 border-b border-charcoal-border space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2
                id="accounting-receipt-title"
                className="font-slab font-extrabold text-sm sm:text-base text-white truncate"
              >
                {record.invoiceNumber} · {a.customerName || 'Customer'}
              </h2>
              <p className="text-xs text-slate-300 truncate mt-0.5">
                {record.code} · {record.vehicleTitle} · {record.billingStateLabel}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close receipt modal"
              className="p-1.5 -mr-1 rounded-lg text-slate-300 hover:text-white hover:bg-charcoal-surface transition-colors shrink-0"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-charcoal-border/80">
            {/* Segmented Mode Switcher: Printable Receipt | PDF Document */}
            <div
              role="tablist"
              aria-label="Receipt View Mode"
              className="inline-flex items-center p-0.5 bg-charcoal-surface border border-charcoal-border rounded-lg"
            >
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'receipt'}
                onClick={() => setViewMode('receipt')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                  viewMode === 'receipt'
                    ? 'bg-white text-charcoal'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Receipt className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Printable Receipt</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'pdf'}
                onClick={() => setViewMode('pdf')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                  viewMode === 'pdf'
                    ? 'bg-white text-charcoal'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                <span>PDF Document</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handlePrintReceipt}
                className="inline-flex items-center gap-1.5 bg-charcoal-surface hover:bg-slate-800 border border-charcoal-border text-white font-bold text-xs px-3 py-2 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Print Receipt</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadPdf}
                className="inline-flex items-center gap-1.5 bg-crimson hover:bg-crimson-dark text-white font-extrabold text-xs px-3.5 py-2 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Download PDF</span>
              </button>
            </div>
          </div>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto bg-slate-100 p-3 sm:p-6">
          {viewMode === 'pdf' ? (
            <div className="bg-white border border-slate-200 rounded-lg overflow-hidden flex flex-col min-h-[65vh]">
              {pdfState.url && !pdfState.error ? (
                <object
                  data={pdfState.url}
                  type="application/pdf"
                  aria-label={`PDF Receipt for ${record.code}`}
                  className="w-full h-[68vh] min-h-[520px]"
                >
                  <div className="p-8 text-center space-y-3">
                    <p className="text-sm font-semibold text-slate-800">
                      Inline PDF preview is not supported in this browser view.
                    </p>
                    <p className="text-xs text-slate-600">
                      Download the generated PDF file directly or switch to Printable Receipt to print immediately.
                    </p>
                    <div className="flex items-center justify-center gap-2 pt-2">
                      <button
                        type="button"
                        onClick={handleDownloadPdf}
                        className="inline-flex items-center gap-1.5 bg-crimson hover:bg-crimson-dark text-white font-bold text-xs px-4 py-2 rounded-lg"
                      >
                        <Download className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Download {pdfState.filename}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setViewMode('receipt')}
                        className="inline-flex items-center gap-1.5 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs px-4 py-2 rounded-lg"
                      >
                        <Receipt className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>View Printable Receipt</span>
                      </button>
                    </div>
                  </div>
                </object>
              ) : (
                <div className="p-8 text-center space-y-3">
                  <p className="text-sm font-semibold text-slate-800">
                    {pdfState.error || 'Preparing PDF document...'}
                  </p>
                  <button
                    type="button"
                    onClick={() => setViewMode('receipt')}
                    className="inline-flex items-center gap-1.5 bg-slate-900 text-white font-bold text-xs px-4 py-2 rounded-lg"
                  >
                    <span>Switch to Printable Receipt</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            /* Printable Receipt Paper Sheet */
            <article className="bg-white border border-slate-200 rounded-lg shadow-sm overflow-hidden max-w-3xl mx-auto">
              {/* Receipt Brand Header */}
              <div className="bg-charcoal text-white px-5 sm:px-7 py-5 border-b-4 border-crimson flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div className="flex items-start gap-3">
                  <BrandLogo
                    variant="dark-surface"
                    customLogoUrl={siteBranding.logoDataUrl}
                    className="h-11 w-11 shrink-0"
                  />
                  <div>
                    <h3 className="font-slab font-extrabold text-lg tracking-wide text-white">
                      SKIP THE SHOP <span className="text-crimson-light">L.L.C.</span>
                    </h3>
                    <p className="text-xs text-slate-300 mt-0.5">
                      Mobile Oil Changes &amp; Preventive Maintenance · {SERVICE_BASE_LABEL}
                    </p>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Technician: {mechanicName} · Call Only: {BUSINESS_PHONE_DISPLAY} · {BUSINESS_WEBSITE_DISPLAY}
                    </p>
                  </div>
                </div>

                <div className="sm:text-right">
                  <div className="text-xs font-extrabold tracking-wider text-slate-300 uppercase">
                    Service Receipt &amp; Invoice
                  </div>
                  <div className="font-mono font-bold text-sm text-white mt-1 tabular-nums">
                    {record.invoiceNumber} · {record.code}
                  </div>
                  <div className="text-xs font-semibold text-red-200 mt-1">
                    {record.billingStateLabel}
                  </div>
                </div>
              </div>

              <div className="p-5 sm:p-7 space-y-6">
                {/* Customer & Vehicle Two-Column Summary */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pb-5 border-b border-slate-200">
                  <div className="space-y-1.5">
                    <h4 className="text-xs font-extrabold tracking-wider text-slate-500 uppercase pb-1 border-b border-slate-200">
                      Customer &amp; Service Location
                    </h4>
                    <p className="text-sm font-bold text-slate-900">{a.customerName || '—'}</p>
                    <p className="text-xs text-slate-700 font-mono tabular-nums">
                      Phone: {a.phone || '—'}
                    </p>
                    <p className="text-xs text-slate-700">
                      Email: {a.email || 'Not provided'}
                    </p>
                    <p className="text-xs text-slate-700">
                      Address: {a.address || '—'}
                    </p>
                    <p className="text-xs text-slate-600 pt-1">
                      Service Zone:{' '}
                      <span className="font-semibold text-slate-800">
                        {record.travel.zoneName}
                      </span>
                      {' · '}
                      {travelSummaryLine}
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <h4 className="text-xs font-extrabold tracking-wider text-slate-500 uppercase pb-1 border-b border-slate-200">
                      Vehicle &amp; Appointment Record
                    </h4>
                    <p className="text-sm font-bold text-slate-900">{record.vehicleTitle}</p>
                    <p className="text-xs text-slate-700">
                      Engine / Specs:{' '}
                      {[a.engine, a.driveType, a.fuelType].filter(Boolean).join(' · ') || '—'}
                    </p>
                    <p className="text-xs text-slate-700">
                      VIN:{' '}
                      <span className="font-mono font-semibold text-slate-900">
                        {a.vin || 'Not provided'}
                      </span>
                      {' · '}Odometer:{' '}
                      <span className="font-mono font-semibold text-slate-900 tabular-nums">
                        {a.mileage > 0 ? `${formatNumberWithCommas(a.mileage)} mi` : 'Not provided'}
                      </span>
                    </p>
                    <p className="text-xs text-slate-700">
                      Scheduled:{' '}
                      <strong className="text-slate-900">
                        {record.serviceDateLabel} @ {a.timeFrame || 'TBD'}
                      </strong>
                    </p>
                    <p className="text-xs text-slate-500 font-mono tabular-nums">
                      Booked: {record.createdDateLabel}
                      {record.quoteUpdatedLabel !== '—'
                        ? ` · Quoted: ${record.quoteUpdatedLabel}`
                        : ''}
                    </p>
                  </div>
                </div>

                {/* Service Specs Strip */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pb-5 border-b border-slate-200 text-xs">
                  <div>
                    <div className="text-slate-500 font-semibold">Service Package</div>
                    <div className="text-slate-900 font-bold mt-0.5">{a.packageType}</div>
                    <div className="text-slate-600 mt-0.5">{a.oilType || 'Standard Oil'}</div>
                  </div>
                  <div>
                    <div className="text-slate-500 font-semibold">Parts Supply Option</div>
                    <div className="text-slate-900 font-bold mt-0.5">
                      {a.partsOption || 'Mechanic supplies parts'}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500 font-semibold">Add-On Services</div>
                    <div className="text-slate-900 font-bold mt-0.5">
                      {record.addonsSummary.length > 0
                        ? record.addonsSummary.join(' · ')
                        : 'None requested'}
                    </div>
                  </div>
                </div>

                {/* Itemized Invoice Table */}
                <div>
                  <h4 className="text-xs font-extrabold tracking-wider text-slate-500 uppercase mb-2.5">
                    Itemized Service, Parts &amp; Travel Breakdown
                  </h4>
                  <div className="border border-slate-200 rounded-lg overflow-hidden">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                          <th className="py-2.5 px-3.5">Description</th>
                          <th className="py-2.5 px-3.5 text-right">Amount</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 text-xs">
                        {record.invoiceRows.map((row) => (
                          <tr key={row.id}>
                            <td className="py-2.5 px-3.5 align-top">
                              <div className="font-bold text-slate-900">
                                {row.label}
                                {row.badge && (
                                  <span className="ml-2 font-semibold text-emerald-700">
                                    ({row.badge})
                                  </span>
                                )}
                              </div>
                              {row.detail && !row.badge && (
                                <div className="text-slate-500 mt-0.5">{row.detail}</div>
                              )}
                            </td>
                            <td className="py-2.5 px-3.5 text-right align-top whitespace-nowrap font-mono font-bold tabular-nums">
                              {row.isFreeLabor ? (
                                <span className="text-emerald-700">$0.00 FREE</span>
                              ) : row.isCustomerSupplied ? (
                                <span className="text-slate-500">$0.00</span>
                              ) : row.isTravel && row.amount === 0 ? (
                                <span className="text-emerald-700">$0.00</span>
                              ) : (
                                <span className="text-slate-900">${formatCurrency(row.amount)}</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Subtotal & Grand Total Block */}
                  <div className="mt-4 flex justify-end">
                    <div className="w-full sm:w-72 border border-slate-200 rounded-lg overflow-hidden text-xs">
                      <div className="flex justify-between px-3.5 py-2 border-b border-slate-200 bg-white">
                        <span className="text-slate-600">Service Labor</span>
                        <span className="font-mono font-bold text-slate-900 tabular-nums">
                          ${formatCurrency(record.laborTotal)}
                        </span>
                      </div>
                      <div className="flex justify-between px-3.5 py-2 border-b border-slate-200 bg-white">
                        <span className="text-slate-600">Parts Subtotal</span>
                        <span className="font-mono font-bold text-slate-900 tabular-nums">
                          ${formatCurrency(record.partsTotal)}
                        </span>
                      </div>
                      <div className="flex justify-between px-3.5 py-2 border-b border-slate-200 bg-white">
                        <span className="text-slate-600">
                          Mobile Travel{record.travel.travelFeeWaived ? ' (Waived)' : ''}
                        </span>
                        <span className="font-mono font-bold text-slate-900 tabular-nums">
                          ${formatCurrency(record.travelTotal)}
                        </span>
                      </div>
                      <div className="flex justify-between items-center px-3.5 py-3 bg-charcoal text-white">
                        <span className="font-extrabold tracking-wide text-xs uppercase">
                          Grand Total
                        </span>
                        <span className="font-mono font-extrabold text-base tabular-nums">
                          ${formatCurrency(record.grandTotal)}
                        </span>
                      </div>
                      {record.depositPaid > 0 && (
                        <div className="flex justify-between px-3.5 py-2 border-t border-slate-200 bg-emerald-50 text-emerald-950">
                          <span className="font-semibold">
                            Deposit Paid
                            {record.depositMethodLabel ? ` (${record.depositMethodLabel})` : ''}
                          </span>
                          <span className="font-mono font-bold tabular-nums">
                            -${formatCurrency(record.depositPaid)}
                          </span>
                        </div>
                      )}
                      <div className="flex justify-between px-3.5 py-2.5 border-t border-slate-200 bg-slate-50">
                        <span className="font-extrabold text-slate-900">
                          {record.finalPaymentStatus === 'paid'
                            ? 'Balance Due (Paid)'
                            : 'Remaining Balance'}
                        </span>
                        <span className="font-mono font-extrabold text-slate-900 tabular-nums">
                          ${formatCurrency(record.remainingBalance)}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Loyalty, Referral, Preferences & Notes Audit Trail */}
                {(record.loyaltyMember ||
                  a.loyaltyRewardRedeemed ||
                  a.applyLoyaltyReward ||
                  a.loyaltyStampAwarded ||
                  a.referralCodeUsed ||
                  a.partBrandPreferences ||
                  a.notes ||
                  a.mechanicNote ||
                  a.customerDeclineNote) && (
                  <div className="pt-4 border-t border-slate-200 space-y-2 text-xs">
                    <h4 className="text-xs font-extrabold tracking-wider text-slate-500 uppercase">
                      Loyalty, Referral &amp; Service Notes
                    </h4>
                    {record.loyaltyMember && (
                      <p className="text-slate-700">
                        <strong className="text-slate-900">Driveway Rewards Member:</strong>{' '}
                        {record.loyaltyMember.name} · {record.loyaltyMember.stamps}/4 stamps ·{' '}
                        {record.loyaltyMember.availableRewards} available reward
                        {record.loyaltyMember.availableRewards === 1 ? '' : 's'}
                      </p>
                    )}
                    {a.loyaltyRewardRedeemed && (
                      <p className="text-emerald-800 font-semibold">
                        Reward Redeemed: Free Basic Labor ($35.00 credit applied)
                      </p>
                    )}
                    {!a.loyaltyRewardRedeemed && a.applyLoyaltyReward && (
                      <p className="text-amber-800 font-semibold">
                        Customer requested Loyalty Reward redemption on this booking.
                      </p>
                    )}
                    {a.loyaltyStampAwarded && (
                      <p className="text-emerald-800 font-semibold">
                        Loyalty Stamp Awarded (+1 stamp credited on completion)
                      </p>
                    )}
                    {a.referralCodeUsed && (
                      <p className="text-slate-700">
                        <strong className="text-slate-900">Referral Code Used:</strong>{' '}
                        <span className="font-mono font-bold">{a.referralCodeUsed}</span>
                        {a.referrerStampAwarded ? ' · Referrer Bonus Awarded' : ''}
                      </p>
                    )}
                    {a.partBrandPreferences && (
                      <p className="text-slate-700">
                        <strong className="text-slate-900">Part Brand Preferences:</strong>{' '}
                        {a.partBrandPreferences}
                      </p>
                    )}
                    {a.notes && (
                      <p className="text-slate-700">
                        <strong className="text-slate-900">Customer Notes:</strong> {a.notes}
                      </p>
                    )}
                    {a.mechanicNote && (
                      <p className="text-slate-700">
                        <strong className="text-slate-900">Mechanic / Invoice Note:</strong>{' '}
                        {a.mechanicNote}
                      </p>
                    )}
                    {a.customerDeclineNote && (
                      <p className="text-red-800">
                        <strong className="text-red-900">Customer Decline Note:</strong>{' '}
                        {a.customerDeclineNote}
                      </p>
                    )}
                  </div>
                )}

                {/* Receipt Footer */}
                <div className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-slate-500">
                  <span>
                    Thank you for choosing {BUSINESS_NAME}. Retain this receipt for vehicle service
                    &amp; warranty records.
                  </span>
                  <span className="font-mono tabular-nums">
                    Updated: {record.updatedDateLabel}
                  </span>
                </div>
              </div>
            </article>
          )}
        </div>

        {/* Modal Footer Quick Actions */}
        <div className="bg-white px-4 sm:px-6 py-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="text-slate-500 font-mono tabular-nums">
            Record ID: {record.id}
          </div>
          <div className="flex items-center gap-2">
            {onJumpToDispatch && (
              <button
                type="button"
                onClick={() => {
                  const id = record.id;
                  onClose();
                  onJumpToDispatch(id);
                }}
                className="inline-flex items-center gap-1.5 text-slate-700 hover:text-crimson font-bold px-3 py-1.5 rounded-lg border border-slate-200 hover:border-crimson/40 transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Open in Quotes &amp; Dispatch</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold px-3.5 py-1.5 rounded-lg transition-colors"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
}
