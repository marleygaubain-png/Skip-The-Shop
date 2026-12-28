import type {
  Appointment,
  DepositPaymentMethod,
  DepositStatus,
  FinalPaymentStatus,
  SitePaymentSettings,
} from '../types/booking';
import { formatCurrency, normalizeStatus } from './bookingLogic';
import { resolveAppointmentTravelFields } from './travelFeeLogic';

export const DEFAULT_FLAT_DEPOSIT_AMOUNT = 25;

export const DEFAULT_REFUND_POLICY_TEXT =
  'Applied 100% toward your total service bill. Refundable if cancelled or rescheduled at least 24 hours before your appointment window.';

export const DEFAULT_PAYMENT_SETTINGS: SitePaymentSettings = {
  depositEnabled: true,
  defaultDepositAmount: DEFAULT_FLAT_DEPOSIT_AMOUNT,
  refundPolicyText: DEFAULT_REFUND_POLICY_TEXT,
  venmoEnabled: false,
  venmoHandle: '',
  zelleEnabled: false,
  zelleHandle: '',
  cashAppEnabled: false,
  cashAppHandle: '',
  updatedAt: null,
};

export const VALID_DEPOSIT_STATUSES = new Set<DepositStatus>([
  'not_required',
  'unpaid',
  'pending_verification',
  'paid',
  'waived',
  'refunded',
]);

export const VALID_DEPOSIT_METHODS = new Set<DepositPaymentMethod>([
  '',
  'stripe',
  'venmo',
  'zelle',
  'cashapp',
  'manual_owner',
]);

function roundMoney(value: unknown, max = 4500): number {
  const num = typeof value === 'number' ? value : parseFloat(String(value ?? ''));
  if (!Number.isFinite(num) || num < 0) return 0;
  return Number(Math.min(num, max).toFixed(2));
}

export function normalizeDepositStatus(raw: unknown): DepositStatus {
  if (typeof raw === 'string' && VALID_DEPOSIT_STATUSES.has(raw as DepositStatus)) {
    return raw as DepositStatus;
  }
  return 'not_required';
}

export function normalizeDepositMethod(raw: unknown): DepositPaymentMethod {
  if (typeof raw === 'string' && VALID_DEPOSIT_METHODS.has(raw as DepositPaymentMethod)) {
    return raw as DepositPaymentMethod;
  }
  return '';
}

export function normalizeFinalPaymentStatus(raw: unknown): FinalPaymentStatus {
  return raw === 'paid' ? 'paid' : 'unpaid';
}

/**
 * Computes the effective deposit due for a quote, capping the deposit at the total quote
 * (e.g. if a $35 Driveway Rewards credit brings a customer-supplied Basic Service to $0.00).
 */
export function computeEffectiveDepositAmount(params: {
  totalQuote: number;
  configuredDepositAmount: number;
  depositRequired?: boolean;
}): number {
  if (params.depositRequired === false) return 0;
  const safeTotal = roundMoney(params.totalQuote, 4500);
  const safeDeposit = roundMoney(params.configuredDepositAmount, 500);
  if (safeTotal <= 0 || safeDeposit <= 0) return 0;
  return Number(Math.min(safeDeposit, safeTotal).toFixed(2));
}

export function computeRemainingBalance(params: {
  totalQuote: number;
  depositPaidAmount: number;
  finalPaymentStatus?: FinalPaymentStatus;
}): number {
  if (params.finalPaymentStatus === 'paid') return 0;
  const safeTotal = roundMoney(params.totalQuote, 4500);
  const safePaid = roundMoney(params.depositPaidAmount, 4500);
  return Number(Math.max(0, safeTotal - safePaid).toFixed(2));
}

export interface ResolvedDepositState {
  depositRequired: boolean;
  depositAmount: number;
  depositStatus: DepositStatus;
  depositPaidAmount: number;
  depositPaymentMethod: DepositPaymentMethod;
  depositMethodLabel: string;
  finalPaymentStatus: FinalPaymentStatus;
  finalPaymentMethod: string;
  effectiveTotal: number;
  remainingBalance: number;
  isPaid: boolean;
  isWaived: boolean;
  isPendingVerification: boolean;
  needsPaymentToConfirm: boolean;
  badgeLabel: string;
  badgeTone: 'emerald' | 'amber' | 'crimson' | 'slate';
}

export function formatDepositMethodLabel(method: DepositPaymentMethod | string): string {
  switch (method) {
    case 'stripe':
      return 'Stripe Checkout';
    case 'venmo':
      return 'Venmo';
    case 'zelle':
      return 'Zelle';
    case 'cashapp':
      return 'Cash App';
    case 'manual_owner':
      return 'Recorded by Shop';
    case 'card':
      return 'Card / Tap-to-Pay';
    case 'cash':
      return 'Cash';
    default:
      return '';
  }
}

export function resolveAppointmentDepositState(
  appt: Partial<Appointment>,
  options?: {
    overrideTotalQuote?: number;
    defaultDepositAmount?: number;
    defaultDepositEnabled?: boolean;
  }
): ResolvedDepositState {
  const normStatus = normalizeStatus(appt.status);
  const travel = resolveAppointmentTravelFields(appt);
  const fallbackTotal = roundMoney((appt.laborPrice ?? 0) + (appt.partsQuote ?? 0) + travel.finalTravelFee);
  const effectiveTotal =
    options?.overrideTotalQuote !== undefined
      ? roundMoney(options.overrideTotalQuote)
      : appt.totalQuote !== null && appt.totalQuote !== undefined
        ? roundMoney(appt.totalQuote)
        : fallbackTotal;

  const rawDepositStatus = normalizeDepositStatus(appt.depositStatus);
  const depositPaidAmount = roundMoney(appt.depositPaidAmount ?? 0, 4500);
  const depositPaymentMethod = normalizeDepositMethod(appt.depositPaymentMethod);
  const finalPaymentStatus =
    normStatus === 'Completed' && appt.finalPaymentStatus === undefined
      ? 'paid'
      : normalizeFinalPaymentStatus(appt.finalPaymentStatus);
  const finalPaymentMethod = String(appt.finalPaymentMethod || '').trim().slice(0, 40);

  const hasExplicitDepositFields =
    appt.depositAmount !== undefined || appt.depositRequired !== undefined;

  const configuredAmount = hasExplicitDepositFields
    ? roundMoney(appt.depositAmount ?? 0, 500)
    : options?.defaultDepositEnabled === false
      ? 0
      : roundMoney(options?.defaultDepositAmount ?? DEFAULT_FLAT_DEPOSIT_AMOUNT, 500);

  const depositRequiredFlag = hasExplicitDepositFields
    ? Boolean(appt.depositRequired && configuredAmount > 0 && rawDepositStatus !== 'waived')
    : normStatus === 'Quoted' && configuredAmount > 0;

  const depositAmount = computeEffectiveDepositAmount({
    totalQuote: effectiveTotal,
    configuredDepositAmount: configuredAmount,
    depositRequired: depositRequiredFlag,
  });

  const depositRequired = depositAmount > 0 && rawDepositStatus !== 'waived';

  let depositStatus: DepositStatus = rawDepositStatus;
  if (depositPaidAmount > 0 && rawDepositStatus !== 'refunded') {
    depositStatus = 'paid';
  } else if (rawDepositStatus === 'waived') {
    depositStatus = 'waived';
  } else if (!depositRequired) {
    depositStatus = 'not_required';
  } else if (rawDepositStatus === 'not_required') {
    depositStatus = 'unpaid';
  }

  const isPaid = depositStatus === 'paid';
  const isWaived = depositStatus === 'waived';
  const isPendingVerification = depositStatus === 'pending_verification';
  const needsPaymentToConfirm =
    normStatus === 'Quoted' && depositRequired && !isPaid && !isWaived;

  const remainingBalance = computeRemainingBalance({
    totalQuote: effectiveTotal,
    depositPaidAmount: isPaid ? depositPaidAmount : 0,
    finalPaymentStatus,
  });

  let badgeLabel = 'No Deposit Required';
  let badgeTone: ResolvedDepositState['badgeTone'] = 'slate';

  if (finalPaymentStatus === 'paid' && normStatus === 'Completed') {
    badgeLabel = `Paid in Full ($${formatCurrency(effectiveTotal)})`;
    badgeTone = 'emerald';
  } else if (depositStatus === 'refunded') {
    badgeLabel = `Deposit Refunded ($${formatCurrency(depositPaidAmount || depositAmount)})`;
    badgeTone = 'slate';
  } else if (isPaid) {
    const methodText = formatDepositMethodLabel(depositPaymentMethod);
    badgeLabel = `Deposit Paid: $${formatCurrency(depositPaidAmount)}${methodText ? ` (${methodText})` : ''}`;
    badgeTone = 'emerald';
  } else if (isPendingVerification) {
    const methodText = formatDepositMethodLabel(depositPaymentMethod);
    badgeLabel = `Deposit Reported${methodText ? ` via ${methodText}` : ''} ($${formatCurrency(depositAmount)} — Verify)`;
    badgeTone = 'amber';
  } else if (isWaived) {
    badgeLabel = 'Deposit Waived ($0)';
    badgeTone = 'emerald';
  } else if (depositRequired) {
    badgeLabel = `$${formatCurrency(depositAmount)} Deposit Due`;
    badgeTone = normStatus === 'Quoted' ? 'crimson' : 'amber';
  }

  return {
    depositRequired,
    depositAmount,
    depositStatus,
    depositPaidAmount: isPaid || depositStatus === 'refunded' ? depositPaidAmount : 0,
    depositPaymentMethod,
    depositMethodLabel: formatDepositMethodLabel(depositPaymentMethod),
    finalPaymentStatus,
    finalPaymentMethod,
    effectiveTotal,
    remainingBalance,
    isPaid,
    isWaived,
    isPendingVerification,
    needsPaymentToConfirm,
    badgeLabel,
    badgeTone,
  };
}

export function sanitizePaymentSettingsInput(
  draft: Partial<SitePaymentSettings> | null | undefined
): SitePaymentSettings {
  if (!draft || typeof draft !== 'object') {
    return { ...DEFAULT_PAYMENT_SETTINGS };
  }
  const depositEnabled =
    typeof draft.depositEnabled === 'boolean'
      ? draft.depositEnabled
      : DEFAULT_PAYMENT_SETTINGS.depositEnabled;
  const rawAmt =
    typeof draft.defaultDepositAmount === 'number'
      ? draft.defaultDepositAmount
      : parseFloat(String(draft.defaultDepositAmount ?? DEFAULT_FLAT_DEPOSIT_AMOUNT));
  const defaultDepositAmount = Number.isFinite(rawAmt)
    ? Number(Math.max(0, Math.min(500, rawAmt)).toFixed(2))
    : DEFAULT_FLAT_DEPOSIT_AMOUNT;
  const refundPolicyText =
    typeof draft.refundPolicyText === 'string' && draft.refundPolicyText.trim()
      ? draft.refundPolicyText.trim().slice(0, 300)
      : DEFAULT_REFUND_POLICY_TEXT;

  const venmoHandle =
    typeof draft.venmoHandle === 'string' ? draft.venmoHandle.trim().slice(0, 80) : '';
  const zelleHandle =
    typeof draft.zelleHandle === 'string' ? draft.zelleHandle.trim().slice(0, 120) : '';
  const cashAppHandle =
    typeof draft.cashAppHandle === 'string' ? draft.cashAppHandle.trim().slice(0, 80) : '';

  return {
    depositEnabled,
    defaultDepositAmount,
    refundPolicyText,
    venmoEnabled: Boolean(draft.venmoEnabled && venmoHandle),
    venmoHandle,
    zelleEnabled: Boolean(draft.zelleEnabled && zelleHandle),
    zelleHandle,
    cashAppEnabled: Boolean(draft.cashAppEnabled && cashAppHandle),
    cashAppHandle,
    updatedAt: typeof draft.updatedAt === 'number' ? draft.updatedAt : null,
  };
}
