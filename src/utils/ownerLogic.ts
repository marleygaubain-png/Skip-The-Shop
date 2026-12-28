import type {
  Appointment,
  BookedSlot,
  OwnerStatusFilter,
  SiteBranding,
} from '../types/booking';
import {
  BRANDING_LIMITS,
  OWNER_BLOCK_APPOINTMENT_ID,
} from './constants';
import {
  formatCurrency,
  normalizePhone,
  normalizeStatus,
} from './bookingLogic';
import { formatCustomerTravelLine } from './travelFeeLogic';
import type { TravelZoneId } from '../config/siteConfig';

export interface OwnerKpiSummary {
  needsQuoteCount: number;
  awaitingApprovalCount: number;
  confirmedUpcomingCount: number;
  completedCount: number;
  completedRevenue: number;
}

export function computeOwnerKpis(appointments: Appointment[]): OwnerKpiSummary {
  let needsQuoteCount = 0;
  let awaitingApprovalCount = 0;
  let confirmedUpcomingCount = 0;
  let completedCount = 0;
  let completedRevenue = 0;

  for (const appt of appointments) {
    const status = normalizeStatus(appt.status);
    if (status === 'Estimate Requested') {
      needsQuoteCount += 1;
    } else if (status === 'Quoted') {
      awaitingApprovalCount += 1;
    } else if (status === 'Confirmed' || status === 'En Route') {
      confirmedUpcomingCount += 1;
    } else if (status === 'Completed') {
      completedCount += 1;
      const rev =
        appt.totalQuote !== null && appt.totalQuote !== undefined
          ? Number(appt.totalQuote)
          : Number(appt.laborPrice || 0);
      if (!Number.isNaN(rev)) {
        completedRevenue += rev;
      }
    }
  }

  return {
    needsQuoteCount,
    awaitingApprovalCount,
    confirmedUpcomingCount,
    completedCount,
    completedRevenue: Number(completedRevenue.toFixed(2)),
  };
}

export function filterOwnerAppointments(
  appointments: Appointment[],
  statusFilter: OwnerStatusFilter,
  searchQuery: string
): Appointment[] {
  const trimmed = searchQuery.trim().toLowerCase();
  const digits = normalizePhone(trimmed);

  return appointments.filter((appt) => {
    const norm = normalizeStatus(appt.status);
    if (statusFilter === 'DeclinedOrCancelled') {
      if (norm !== 'Quote Declined' && norm !== 'Cancelled') return false;
    } else if (statusFilter !== 'All' && norm !== statusFilter) {
      return false;
    }

    if (!trimmed) return true;

    const haystack = [
      appt.customerName,
      appt.phone,
      appt.email,
      appt.code,
      appt.address,
      appt.vin,
      appt.year,
      appt.make,
      appt.model,
      appt.packageType,
    ]
      .join(' ')
      .toLowerCase();

    if (haystack.includes(trimmed)) return true;
    if (digits.length >= 4 && normalizePhone(appt.phone).includes(digits)) return true;
    return false;
  });
}

export function computeQuoteTotal(
  laborPrice: number,
  partsQuote: number,
  finalTravelFee = 0
): number {
  const safeLabor = Number.isFinite(laborPrice) ? Math.max(0, laborPrice) : 0;
  const safeParts = Number.isFinite(partsQuote) ? Math.max(0, partsQuote) : 0;
  const safeTravel = Number.isFinite(finalTravelFee) ? Math.max(0, finalTravelFee) : 0;
  return Number((safeLabor + safeParts + safeTravel).toFixed(2));
}

export function buildQuoteSmsBody(params: {
  customerName: string;
  code: string;
  vehicleTitle: string;
  date: string;
  timeFrame: string;
  laborPrice: number;
  partsQuote: number;
  finalTravelFee?: number;
  travelFeeWaived?: boolean;
  zoneId?: TravelZoneId | null;
  isCustomQuote?: boolean;
  depositRequired?: boolean;
  depositAmount?: number;
  mechanicNote?: string;
}): string {
  const travelFee = params.finalTravelFee ?? 0;
  const total = computeQuoteTotal(params.laborPrice, params.partsQuote, travelFee);
  const firstName = params.customerName.trim().split(/\s+/)[0] || 'there';
  const travelLine = formatCustomerTravelLine({
    finalTravelFee: travelFee,
    travelFeeWaived: params.travelFeeWaived,
    zoneId: params.zoneId,
    isCustomQuote: params.isCustomQuote,
  });
  const depositLine =
    params.depositRequired && typeof params.depositAmount === 'number' && params.depositAmount > 0
      ? ` ($${formatCurrency(Math.min(params.depositAmount, total))} deposit locks slot, credited toward total)`
      : '';
  const noteLine = params.mechanicNote?.trim()
    ? ` Note: ${params.mechanicNote.trim()}`
    : '';
  return `Hi ${firstName}! Skip The Shop L.L.C. quote ready for your ${params.vehicleTitle} (${params.code}) on ${params.date} at ${params.timeFrame}: Labor $${formatCurrency(params.laborPrice)} + Oil/Parts $${formatCurrency(params.partsQuote)} | ${travelLine} | Total $${formatCurrency(total)}${depositLine}.${noteLine} Open My Appointments on our site to Confirm or reply here!`;
}

export function buildQuoteSmsHref(params: {
  phone: string;
  customerName: string;
  code: string;
  vehicleTitle: string;
  date: string;
  timeFrame: string;
  laborPrice: number;
  partsQuote: number;
  finalTravelFee?: number;
  travelFeeWaived?: boolean;
  zoneId?: TravelZoneId | null;
  isCustomQuote?: boolean;
  depositRequired?: boolean;
  depositAmount?: number;
  mechanicNote?: string;
}): string {
  const digits = normalizePhone(params.phone);
  const body = buildQuoteSmsBody(params);
  return `sms:${digits}?body=${encodeURIComponent(body)}`;
}

export function buildQuoteEmailHref(params: {
  email: string;
  customerName: string;
  code: string;
  vehicleTitle: string;
  date: string;
  timeFrame: string;
  laborPrice: number;
  partsQuote: number;
  finalTravelFee?: number;
  travelFeeWaived?: boolean;
  zoneId?: TravelZoneId | null;
  isCustomQuote?: boolean;
  mechanicNote?: string;
  ownerName?: string;
}): string {
  const travelFee = params.finalTravelFee ?? 0;
  const total = computeQuoteTotal(params.laborPrice, params.partsQuote, travelFee);
  const ownerName = params.ownerName?.trim() || 'Ryan Greaux';
  const subject = `Your Mobile Oil Change Quote (${params.code}) — $${formatCurrency(total)} Total | Skip The Shop L.L.C.`;
  const travelLine = formatCustomerTravelLine({
    finalTravelFee: travelFee,
    travelFeeWaived: params.travelFeeWaived,
    zoneId: params.zoneId,
    isCustomQuote: params.isCustomQuote,
  });
  const noteBlock = params.mechanicNote?.trim()
    ? `\nMechanic Note: ${params.mechanicNote.trim()}\n`
    : '';
  const body =
    `Hi ${params.customerName || 'Valued Customer'},\n\n` +
    `Your Skip The Shop L.L.C. mobile oil change quote is ready:\n\n` +
    `Confirmation Code: ${params.code}\n` +
    `Vehicle: ${params.vehicleTitle}\n` +
    `Requested Slot: ${params.date} at ${params.timeFrame}\n` +
    `Flat-Rate Mobile Labor: $${formatCurrency(params.laborPrice)}\n` +
    `Oil / Filter / Parts: $${formatCurrency(params.partsQuote)}\n` +
    `${travelLine}\n` +
    `Estimated Total: $${formatCurrency(total)}\n` +
    `${noteBlock}\n` +
    `Visit My Appointments on our website to Confirm or Decline with one tap, reply to this email, or call (Call Only): (385) 333-8263.\n\n` +
    `Best regards,\n\n` +
    `${ownerName}, Owner\n` +
    `Skip The Shop L.L.C. | Mobile Oil Changes\n` +
    `Licensed & Insured · Herriman, UT\n` +
    `Call Only: (385) 333-8263`;
  return `mailto:${encodeURIComponent(params.email || '')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function shiftDateString(dateStr: string, deltaDays: number): string {
  const parts = dateStr.split('-').map((p) => parseInt(p, 10));
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) {
    const fallback = new Date();
    fallback.setDate(fallback.getDate() + deltaDays);
    return fallback.toISOString().split('T')[0];
  }
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + deltaDays));
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export type ScheduleSlotState =
  | { kind: 'confirmed'; appointment: Appointment }
  | { kind: 'blocked'; slot: BookedSlot }
  | { kind: 'pending'; appointments: Appointment[] }
  | { kind: 'open' };

export function classifyScheduleSlot(
  dateStr: string,
  timeFrame: string,
  appointments: Appointment[],
  bookedSlots: BookedSlot[]
): ScheduleSlotState {
  const lockedAppt = appointments.find((a) => {
    const norm = normalizeStatus(a.status);
    return (
      a.date === dateStr &&
      a.timeFrame === timeFrame &&
      (norm === 'Confirmed' || norm === 'En Route' || norm === 'Completed')
    );
  });
  if (lockedAppt) {
    return { kind: 'confirmed', appointment: lockedAppt };
  }

  const manualBlock = bookedSlots.find(
    (s) =>
      s.date === dateStr &&
      s.timeFrame === timeFrame &&
      (s.status === 'Blocked' || s.appointmentId === OWNER_BLOCK_APPOINTMENT_ID)
  );
  if (manualBlock) {
    return { kind: 'blocked', slot: manualBlock };
  }

  const pendingAppts = appointments.filter((a) => {
    const norm = normalizeStatus(a.status);
    return (
      a.date === dateStr &&
      a.timeFrame === timeFrame &&
      (norm === 'Estimate Requested' || norm === 'Quoted')
    );
  });
  if (pendingAppts.length > 0) {
    return { kind: 'pending', appointments: pendingAppts };
  }

  return { kind: 'open' };
}

export function sanitizeBrandingInput(draft: Partial<SiteBranding>): SiteBranding {
  const logo = typeof draft.logoDataUrl === 'string' ? draft.logoDataUrl.trim() : '';
  const banner = typeof draft.bannerDataUrl === 'string' ? draft.bannerDataUrl.trim() : '';
  const mechanicPhoto =
    typeof draft.mechanicPhotoDataUrl === 'string' ? draft.mechanicPhotoDataUrl.trim() : '';
  const headline =
    typeof draft.heroHeadline === 'string'
      ? draft.heroHeadline.trim().slice(0, BRANDING_LIMITS.headlineMax)
      : '';
  const subheadline =
    typeof draft.heroSubheadline === 'string'
      ? draft.heroSubheadline.trim().slice(0, BRANDING_LIMITS.subheadlineMax)
      : '';
  const mechanicName =
    typeof draft.mechanicName === 'string'
      ? draft.mechanicName.trim().slice(0, BRANDING_LIMITS.mechanicNameMax)
      : '';
  const mechanicBio =
    typeof draft.mechanicBio === 'string'
      ? draft.mechanicBio.trim().slice(0, BRANDING_LIMITS.mechanicBioMax)
      : '';

  return {
    logoDataUrl: logo.length <= BRANDING_LIMITS.logoMaxLength ? logo : '',
    bannerDataUrl: banner.length <= BRANDING_LIMITS.bannerMaxLength ? banner : '',
    heroHeadline: headline,
    heroSubheadline: subheadline,
    mechanicPhotoDataUrl:
      mechanicPhoto.length <= BRANDING_LIMITS.mechanicPhotoMaxLength ? mechanicPhoto : '',
    mechanicName,
    mechanicBio,
    updatedAt: typeof draft.updatedAt === 'number' ? draft.updatedAt : null,
  };
}

export function splitBioParagraphs(bioText: string): string[] {
  return bioText
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}|\n/)
    .map((paragraph) => paragraph.trim())
    .filter((paragraph) => paragraph.length > 0);
}

export async function compressImageFileToDataUrl(
  file: File,
  options: {
    maxWidth: number;
    maxHeight: number;
    maxDataUrlLength: number;
    preserveTransparency?: boolean;
  }
): Promise<{ dataUrl: string; width: number; height: number; approxKb: number }> {
  const dataUrlRaw = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Unsupported or corrupted image file.'));
    el.src = dataUrlRaw;
  });

  let scale = Math.min(1, options.maxWidth / img.width, options.maxHeight / img.height);
  let width = Math.max(1, Math.round(img.width * scale));
  let height = Math.max(1, Math.round(img.height * scale));

  const renderCanvas = (w: number, h: number, mime: string, quality?: number): string => {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable.');
    if (mime === 'image/jpeg') {
      ctx.fillStyle = '#1B2A4A';
      ctx.fillRect(0, 0, w, h);
    }
    ctx.drawImage(img, 0, 0, w, h);
    return canvas.toDataURL(mime, quality);
  };

  let output = '';
  if (options.preserveTransparency && file.type === 'image/png') {
    output = renderCanvas(width, height, 'image/png');
    if (output.length > options.maxDataUrlLength) {
      // Fall back to WebP (preserves alpha at much smaller size), then JPEG
      for (const q of [0.85, 0.72, 0.6, 0.45]) {
        const candidate = renderCanvas(width, height, 'image/webp', q);
        if (candidate.length <= options.maxDataUrlLength) {
          output = candidate;
          break;
        }
      }
    }
  }

  if (!output || output.length > options.maxDataUrlLength) {
    let currentW = width;
    let currentH = height;
    let found = false;
    for (let attempt = 0; attempt < 4 && !found; attempt++) {
      for (const q of [0.82, 0.72, 0.62, 0.5, 0.38]) {
        const candidate = renderCanvas(currentW, currentH, 'image/jpeg', q);
        if (candidate.length <= options.maxDataUrlLength) {
          output = candidate;
          width = currentW;
          height = currentH;
          found = true;
          break;
        }
      }
      currentW = Math.max(120, Math.round(currentW * 0.78));
      currentH = Math.max(120, Math.round(currentH * 0.78));
    }
    if (!found) {
      throw new Error('Image is too complex to compress under the live sync limit. Please choose a smaller image.');
    }
  }

  return {
    dataUrl: output,
    width,
    height,
    approxKb: Math.max(1, Math.round((output.length * 3) / 4 / 1024)),
  };
}
