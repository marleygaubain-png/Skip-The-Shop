import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  ClipboardCopy,
  Download,
  ExternalLink,
  Mail,
  Send,
  X,
} from 'lucide-react';
import type { Appointment, QuoteLineItems, SiteBranding } from '../../types/booking';
import {
  buildBrandedQuoteEmail,
  resolveEmailLogoUrl,
} from '../../utils/quoteEmailTemplate';
import { DEFAULT_MECHANIC_NAME } from '../../utils/constants';
import {
  sendCustomerEmailViaApi,
  type EmailServiceStatus,
} from '../../utils/emailDeliveryClient';
import { resolveAppointmentTravelFields } from '../../utils/travelFeeLogic';

export interface QuoteEmailModalPayload {
  appointment: Appointment;
  laborPrice: number;
  partsQuote: number;
  quoteLineItems?: QuoteLineItems | null;
  mechanicNote: string;
  distanceMiles?: number | null;
  billableTravelMiles?: number;
  travelRatePerMile?: number;
  finalTravelFee?: number;
  travelFeeWaived?: boolean;
  isOutsideStandardRadius?: boolean;
}

interface QuoteEmailModalProps {
  payload: QuoteEmailModalPayload | null;
  siteBranding: SiteBranding;
  ownerAuthToken?: string;
  getFirebaseIdToken?: (forceRefresh?: boolean) => Promise<string | undefined>;
  emailServiceStatus?: EmailServiceStatus;
  onClose: () => void;
  onShowToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

async function copyRichHtmlEmail(html: string, plainText: string): Promise<boolean> {
  if (
    typeof navigator !== 'undefined' &&
    navigator.clipboard &&
    typeof navigator.clipboard.write === 'function' &&
    typeof ClipboardItem !== 'undefined'
  ) {
    try {
      const htmlBlob = new Blob([html], { type: 'text/html' });
      const textBlob = new Blob([plainText], { type: 'text/plain' });
      await navigator.clipboard.write([
        new ClipboardItem({
          'text/html': htmlBlob,
          'text/plain': textBlob,
        }),
      ]);
      return true;
    } catch {
      // Fall through to execCommand fallback below
    }
  }

  try {
    const temp = document.createElement('div');
    temp.innerHTML = html;
    temp.style.position = 'fixed';
    temp.style.left = '-9999px';
    temp.style.top = '0';
    temp.style.opacity = '0';
    document.body.appendChild(temp);

    const range = document.createRange();
    range.selectNodeContents(temp);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    const copied = document.execCommand('copy');
    selection?.removeAllRanges();
    document.body.removeChild(temp);
    return copied;
  } catch {
    return false;
  }
}

export function QuoteEmailModal({
  payload,
  siteBranding,
  ownerAuthToken,
  getFirebaseIdToken,
  emailServiceStatus,
  onClose,
  onShowToast,
}: QuoteEmailModalProps) {
  const [copiedRich, setCopiedRich] = useState(false);
  const [copiedSubject, setCopiedSubject] = useState(false);
  const [sendingDirect, setSendingDirect] = useState(false);
  const [sentDirect, setSentDirect] = useState(false);

  useEffect(() => {
    setSentDirect(false);
    setSendingDirect(false);
  }, [payload?.appointment.id]);

  useEffect(() => {
    if (!payload) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [payload, onClose]);

  const builtEmail = useMemo(() => {
    if (!payload) return null;
    const { appointment, laborPrice, partsQuote, quoteLineItems, mechanicNote } = payload;
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const vehicleTitle =
      `${appointment.year} ${appointment.make} ${appointment.model}`.trim() || 'Your Vehicle';
    const resolvedTravel = resolveAppointmentTravelFields(appointment);

    return buildBrandedQuoteEmail({
      email: appointment.email,
      customerName: appointment.customerName,
      code: appointment.code,
      vehicleTitle,
      engine: appointment.engine,
      address: appointment.address,
      date: appointment.date,
      timeFrame: appointment.timeFrame,
      packageType: appointment.packageType,
      oilType: appointment.oilType,
      partsOption: appointment.partsOption,
      airFilterSupply: appointment.airFilterSupply,
      wiperSupply: appointment.wiperSupply,
      partBrandPreferences: appointment.partBrandPreferences,
      addons: appointment.addons,
      laborPrice,
      partsQuote,
      distanceMiles:
        payload.distanceMiles !== undefined
          ? payload.distanceMiles
          : resolvedTravel.distanceMiles,
      billableTravelMiles: payload.billableTravelMiles ?? resolvedTravel.billableTravelMiles,
      travelRatePerMile: payload.travelRatePerMile ?? resolvedTravel.travelRatePerMile,
      finalTravelFee: payload.finalTravelFee ?? resolvedTravel.finalTravelFee,
      travelFeeWaived: payload.travelFeeWaived ?? resolvedTravel.travelFeeWaived,
      isOutsideStandardRadius:
        payload.isOutsideStandardRadius ?? resolvedTravel.isOutsideStandardRadius,
      quoteLineItems: quoteLineItems ?? appointment.quoteLineItems ?? null,
      mechanicNote,
      ownerName: siteBranding.mechanicName?.trim() || DEFAULT_MECHANIC_NAME,
      logoUrl: resolveEmailLogoUrl(siteBranding.logoDataUrl, origin),
      siteUrl: origin,
    });
  }, [payload, siteBranding.logoDataUrl, siteBranding.mechanicName]);

  if (!payload || !builtEmail) return null;

  const handleCopyRichEmail = async () => {
    const ok = await copyRichHtmlEmail(builtEmail.clipboardHtml, builtEmail.plainText);
    if (ok) {
      setCopiedRich(true);
      onShowToast(
        'Branded email copied with high-contrast styling, logos & signature! Paste (Ctrl+V / Cmd+V) into Gmail, Outlook, or Apple Mail.'
      );
      setTimeout(() => setCopiedRich(false), 2600);
    } else {
      try {
        await navigator.clipboard.writeText(builtEmail.plainText);
        onShowToast('Copied plain-text quote to clipboard.', 'info');
      } catch {
        onShowToast('Could not access clipboard. Use Download .EML instead.', 'error');
      }
    }
  };

  const handleSendDirectEmail = async () => {
    if (!builtEmail.to) {
      onShowToast('This booking does not have a customer email address saved.', 'error');
      return;
    }
    const firebaseIdToken = getFirebaseIdToken ? await getFirebaseIdToken() : undefined;
    if (!ownerAuthToken && !firebaseIdToken) {
      onShowToast(
        'Owner session not active. Sign in with your Owner Google Account to send.',
        'error'
      );
      return;
    }
    setSendingDirect(true);
    try {
      let result = await sendCustomerEmailViaApi({
        ownerAuthToken: ownerAuthToken || '',
        firebaseIdToken,
        to: builtEmail.to,
        subject: builtEmail.subject,
        html: builtEmail.html,
        plainText: builtEmail.plainText,
      });
      if (!result.sent && result.status === 401 && getFirebaseIdToken) {
        const refreshedToken = await getFirebaseIdToken(true);
        if (refreshedToken) {
          result = await sendCustomerEmailViaApi({
            ownerAuthToken: ownerAuthToken || '',
            firebaseIdToken: refreshedToken,
            to: builtEmail.to,
            subject: builtEmail.subject,
            html: builtEmail.html,
            plainText: builtEmail.plainText,
          });
        }
      }
      if (result.sent) {
        setSentDirect(true);
        onShowToast(`Branded quote emailed directly to ${builtEmail.to}!`);
      } else {
        onShowToast(
          result.error || 'Could not send email automatically right now. Use Copy Branded Email instead.',
          result.configured ? 'error' : 'info'
        );
      }
    } finally {
      setSendingDirect(false);
    }
  };

  const handleCopyAndOpenMail = async () => {
    await copyRichHtmlEmail(builtEmail.clipboardHtml, builtEmail.plainText);
    onShowToast(
      'Branded email copied! Opening your email app—just press Paste (Ctrl+V / Cmd+V) in the body.',
      'info'
    );
    const mailtoUrl = `mailto:${encodeURIComponent(builtEmail.to)}?subject=${encodeURIComponent(
      builtEmail.subject
    )}`;
    window.location.href = mailtoUrl;
  };

  const handleDownloadEml = () => {
    const blob = new Blob([builtEmail.eml], { type: 'message/rfc822;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `SkipTheShop-Quote-${payload.appointment.code}.eml`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    onShowToast(
      `Downloaded ${payload.appointment.code}.eml — open it in Apple Mail or Outlook to send with full logos & formatting.`
    );
  };

  const handleCopySubject = async () => {
    try {
      await navigator.clipboard.writeText(builtEmail.subject);
      setCopiedSubject(true);
      onShowToast('Email subject copied.', 'info');
      setTimeout(() => setCopiedSubject(false), 1800);
    } catch {
      onShowToast('Could not copy subject.', 'error');
    }
  };

  const modalContent = (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-5 bg-navy-dark/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quote-email-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden">
        {/* Top Navy Modal Header */}
        <div className="bg-navy text-white px-5 py-4 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Mail className="w-5 h-5 text-crimson-light shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <h3
                id="quote-email-modal-title"
                className="font-slab font-extrabold text-base sm:text-lg truncate"
              >
                Branded Quote Email Preview ({payload.appointment.code})
              </h3>
              <p className="text-xs text-chrome truncate">
                Includes top shield logo, itemized quote table, and Ryan Greaux, Owner signature
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close branded email preview"
            className="p-2 rounded-lg text-chrome-light hover:text-white hover:bg-white/10 transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Recipient & Subject Metadata Strip */}
        <div className="bg-slate-50 border-b border-slate-200 px-5 py-3 space-y-2 text-xs shrink-0">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="font-bold text-slate-500 uppercase tracking-wider w-16">To:</span>
            <span className="font-semibold text-navy">
              {builtEmail.to || (
                <span className="text-slate-400 italic">
                  No email saved on booking (copy email and paste into your mail client)
                </span>
              )}
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-x-4 min-w-0 flex-1">
              <span className="font-bold text-slate-500 uppercase tracking-wider w-16 shrink-0">
                Subject:
              </span>
              <span className="font-semibold text-navy truncate">{builtEmail.subject}</span>
            </div>
            <button
              type="button"
              onClick={() => void handleCopySubject()}
              className="inline-flex items-center gap-1 bg-white hover:bg-slate-100 border border-slate-300 text-navy font-bold text-[11px] px-2.5 py-1 rounded-lg transition-colors shrink-0"
            >
              {copiedSubject ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <ClipboardCopy className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Copy Subject</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Live Branded Email Preview Frame */}
        <div className="flex-1 bg-[#EEF2F6] overflow-hidden min-h-[380px] sm:min-h-[480px]">
          <iframe
            title="Branded Skip The Shop Quote Email Preview"
            srcDoc={builtEmail.html}
            sandbox=""
            className="w-full h-full min-h-[380px] sm:min-h-[480px] border-0 bg-[#EEF2F6]"
          />
        </div>

        {/* Bottom Send / Copy Action Bar */}
        <div className="bg-white border-t border-slate-200 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
          <div className="flex flex-wrap items-center gap-2.5">
            {builtEmail.to && ownerAuthToken && (
              <button
                type="button"
                disabled={sendingDirect}
                onClick={() => void handleSendDirectEmail()}
                className="inline-flex items-center justify-center gap-2 bg-crimson hover:bg-crimson-dark disabled:opacity-60 text-white font-extrabold text-xs sm:text-sm px-4 py-2.5 rounded-xl shadow transition-colors"
                title={
                  emailServiceStatus?.configured
                    ? `Send directly via ${emailServiceStatus.provider?.toUpperCase()}`
                    : 'Requires RESEND_API_KEY or SMTP env vars on the server'
                }
              >
                {sentDirect ? (
                  <>
                    <Check className="w-4 h-4" aria-hidden="true" />
                    <span>Email Sent!</span>
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" aria-hidden="true" />
                    <span>{sendingDirect ? 'Sending...' : 'Send Email Now'}</span>
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => void handleCopyRichEmail()}
              className="inline-flex items-center justify-center gap-2 bg-navy hover:bg-navy-light text-white font-extrabold text-xs sm:text-sm px-4 py-2.5 rounded-xl shadow transition-colors"
            >
              {copiedRich ? (
                <>
                  <Check className="w-4 h-4" aria-hidden="true" />
                  <span>Copied Branded Email!</span>
                </>
              ) : (
                <>
                  <ClipboardCopy className="w-4 h-4" aria-hidden="true" />
                  <span>Copy Branded Email (Paste-Safe)</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => void handleCopyAndOpenMail()}
              className="inline-flex items-center justify-center gap-1.5 bg-white hover:bg-slate-100 text-navy border border-slate-300 font-bold text-xs sm:text-sm px-3.5 py-2.5 rounded-xl transition-colors"
            >
              <ExternalLink className="w-4 h-4 text-crimson" aria-hidden="true" />
              <span>Copy &amp; Open Mail App</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadEml}
              className="inline-flex items-center justify-center gap-1.5 bg-slate-100 hover:bg-slate-200 text-navy border border-slate-300 font-bold text-xs sm:text-sm px-3.5 py-2.5 rounded-xl transition-colors"
              title="Opens as a formatted HTML draft directly in Apple Mail or Outlook"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              <span>Download .EML</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="text-xs font-bold text-slate-500 hover:text-navy self-end sm:self-center px-2 py-1"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined'
    ? createPortal(modalContent, document.body)
    : modalContent;
}
