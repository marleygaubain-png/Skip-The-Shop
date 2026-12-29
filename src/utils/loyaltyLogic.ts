import type {
  Appointment,
  LoyaltyHistoryEntry,
  LoyaltyMember,
} from '../types/booking';
import { normalizePhone } from './bookingLogic';

export const LOYALTY_STAMPS_PER_REWARD = 4;
export const LOYALTY_REWARD_CREDIT_DOLLARS = 35;
export const STAMP_EFFECTIVE_VALUE_DOLLARS =
  LOYALTY_REWARD_CREDIT_DOLLARS / LOYALTY_STAMPS_PER_REWARD;
export const REFERRAL_FIRST_VISIT_DISCOUNT_DOLLARS = 5;
export const MAX_LOYALTY_HISTORY_ENTRIES = 60;

export type LoyaltyTierId = 'member' | 'silver' | 'gold';

export interface LoyaltyMemberTierInfo {
  id: LoyaltyTierId;
  label: string;
  minServices: number;
  nextTierLabel: string | null;
  servicesToNextTier: number;
  perkSummary: string;
}

/**
 * Computes a Driveway Rewards Club recognition tier purely from lifetime completed services
 * without altering Firestore schema or stamp/reward math.
 */
export function getLoyaltyMemberTier(lifetimeServices: number): LoyaltyMemberTierInfo {
  const count = Math.max(0, Math.floor(Number(lifetimeServices) || 0));
  if (count >= 10) {
    return {
      id: 'gold',
      label: 'Gold Pit Crew',
      minServices: 10,
      nextTierLabel: null,
      servicesToNextTier: 0,
      perkSummary:
        'Top VIP driveway status · Priority slot consideration, saved household garage & lifetime non-expiring stamps',
    };
  }
  if (count >= 4) {
    return {
      id: 'silver',
      label: 'Silver Driveway Club',
      minServices: 4,
      nextTierLabel: 'Gold Pit Crew',
      servicesToNextTier: 10 - count,
      perkSummary:
        'Trusted repeat driver · Saved multi-car specs, digital warranty receipts & unlimited referral stamps',
    };
  }
  return {
    id: 'member',
    label: 'Driveway Member',
    minServices: 0,
    nextTierLabel: 'Silver Driveway Club',
    servicesToNextTier: 4 - count,
    perkSummary:
      'Earn 1 stamp per vehicle serviced (never expires) + $35 labor credit after every 4 stamps',
  };
}

/**
 * Strips non-alphanumeric characters and uppercases a referral code input.
 */
export function normalizeReferralCodeInput(raw: string): string {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 16);
}

/**
 * Generates the base Driveway Rewards referral code:
 * First Initial + Last Initial + Last 4 digits of phone number (uppercase, no spaces).
 * Example: John Doe + "385-555-4829" -> "JD4829"
 */
export function generateBaseReferralCode(
  firstName: string,
  lastName: string,
  phone: string
): string {
  const firstLetter =
    String(firstName || '')
      .trim()
      .replace(/[^a-zA-Z]/g, '')
      .charAt(0)
      .toUpperCase() || 'S';

  const lastLetter =
    String(lastName || '')
      .trim()
      .replace(/[^a-zA-Z]/g, '')
      .charAt(0)
      .toUpperCase() || 'T';

  const digits = normalizePhone(phone);
  const last4 =
    digits.length >= 4 ? digits.slice(-4) : digits.padStart(4, '0');

  return `${firstLetter}${lastLetter}${last4}`;
}

/**
 * Returns the first unique referral code not present in `existingCodes`.
 * If the base code already exists, appends a single digit starting at 2
 * (e.g. JD4829 -> JD48292 -> JD48293 ...).
 */
export function resolveUniqueReferralCode(
  baseCode: string,
  existingCodes: Iterable<string>
): string {
  const normalizedBase = normalizeReferralCodeInput(baseCode);
  const taken = new Set<string>();
  for (const code of existingCodes) {
    taken.add(normalizeReferralCodeInput(code));
  }

  if (!taken.has(normalizedBase)) {
    return normalizedBase;
  }

  for (let suffix = 2; suffix <= 9; suffix++) {
    const candidate = `${normalizedBase}${suffix}`;
    if (!taken.has(candidate)) {
      return candidate;
    }
  }

  for (let suffix = 10; suffix <= 99; suffix++) {
    const candidate = `${normalizedBase}${suffix}`;
    if (!taken.has(candidate)) {
      return candidate;
    }
  }

  return `${normalizedBase}${Date.now().toString().slice(-3)}`;
}

/**
 * Formats a clean ISO date string (YYYY-MM-DD) for history records.
 */
export function formatLoyaltyDate(timestamp = Date.now()): string {
  const d = new Date(timestamp);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function makeHistoryId(timestamp: number): string {
  return `lh-${timestamp}-${Math.random().toString(36).slice(2, 6)}`;
}

/**
 * Applies a stamp delta (+1 for completed oil change / referral bonus, or manual +1/-1).
 * Automatically converts every 4 stamps into 1 available $35 labor credit reward
 * (stamps reset 4 -> 0 and availableRewards increments by +1).
 */
export function applyStampDelta(
  member: LoyaltyMember,
  deltaStamps: number,
  options: {
    note: string;
    type?: LoyaltyHistoryEntry['type'];
    appointmentCode?: string;
    incrementLifetimeServices?: boolean;
    now?: number;
  }
): {
  nextMember: LoyaltyMember;
  unlockedRewardsCount: number;
} {
  const now = options.now ?? Date.now();
  const dateStr = formatLoyaltyDate(now);
  const currentStamps = Math.max(0, Math.floor(member.stamps || 0));
  const currentRewards = Math.max(0, Math.floor(member.availableRewards || 0));
  const currentLifetime = Math.max(0, Math.floor(member.lifetimeServices || 0));

  let nextStamps = currentStamps + Math.trunc(deltaStamps);
  let nextRewards = currentRewards;
  let unlockedRewardsCount = 0;

  if (nextStamps < 0) {
    nextStamps = 0;
  }

  while (nextStamps >= LOYALTY_STAMPS_PER_REWARD) {
    nextStamps -= LOYALTY_STAMPS_PER_REWARD;
    nextRewards += 1;
    unlockedRewardsCount += 1;
  }

  const nextLifetime = options.incrementLifetimeServices
    ? currentLifetime + Math.max(0, Math.trunc(deltaStamps))
    : currentLifetime;

  const newEntries: LoyaltyHistoryEntry[] = [];
  const primaryEntry: LoyaltyHistoryEntry = {
    id: makeHistoryId(now),
    date: dateStr,
    timestamp: now,
    type:
      options.type ||
      (deltaStamps >= 0 ? 'stamp' : 'manual-adjustment'),
    deltaStamps: Math.trunc(deltaStamps),
    deltaRewards: unlockedRewardsCount,
    note: options.note.trim().slice(0, 180),
    ...(options.appointmentCode ? { appointmentCode: options.appointmentCode } : {}),
  };
  newEntries.push(primaryEntry);

  if (unlockedRewardsCount > 0) {
    newEntries.unshift({
      id: makeHistoryId(now + 1),
      date: dateStr,
      timestamp: now + 1,
      type: 'reward-unlocked',
      deltaStamps: 0,
      deltaRewards: unlockedRewardsCount,
      note: `Unlocked ${unlockedRewardsCount}x $${LOYALTY_REWARD_CREDIT_DOLLARS} Labor Credit Reward (4 stamps reached)!`,
      ...(options.appointmentCode ? { appointmentCode: options.appointmentCode } : {}),
    });
  }

  const nextHistory = [...newEntries, ...(member.history || [])].slice(
    0,
    MAX_LOYALTY_HISTORY_ENTRIES
  );

  return {
    unlockedRewardsCount,
    nextMember: {
      ...member,
      stamps: nextStamps,
      availableRewards: nextRewards,
      lifetimeServices: nextLifetime,
      history: nextHistory,
      updatedAt: now,
    },
  };
}

/**
 * Redeems 1 available $35 labor credit reward (decrements availableRewards by 1).
 */
export function redeemLoyaltyReward(
  member: LoyaltyMember,
  options: {
    note: string;
    appointmentCode?: string;
    now?: number;
  }
): {
  redeemed: boolean;
  nextMember: LoyaltyMember;
} {
  const currentRewards = Math.max(0, Math.floor(member.availableRewards || 0));
  if (currentRewards <= 0) {
    return { redeemed: false, nextMember: member };
  }

  const now = options.now ?? Date.now();
  const entry: LoyaltyHistoryEntry = {
    id: makeHistoryId(now),
    date: formatLoyaltyDate(now),
    timestamp: now,
    type: 'reward-redeemed',
    deltaStamps: 0,
    deltaRewards: -1,
    note: options.note.trim().slice(0, 180),
    ...(options.appointmentCode ? { appointmentCode: options.appointmentCode } : {}),
  };

  return {
    redeemed: true,
    nextMember: {
      ...member,
      availableRewards: currentRewards - 1,
      history: [entry, ...(member.history || [])].slice(
        0,
        MAX_LOYALTY_HISTORY_ENTRIES
      ),
      updatedAt: now,
    },
  };
}

/**
 * Applies owner edits to a loyalty member's profile details and balances,
 * clamping numeric fields to Firestore rule boundaries and appending a
 * concise history entry when values change.
 */
export function applyOwnerMemberEdit(
  member: LoyaltyMember,
  edits: {
    firstName: string;
    lastName: string;
    phone: string;
    stamps: number;
    availableRewards: number;
    lifetimeServices: number;
    note?: string;
    now?: number;
  }
): LoyaltyMember {
  const now = edits.now ?? Date.now();
  const firstName = (edits.firstName.trim() || member.firstName).slice(0, 60);
  const lastName = (edits.lastName.trim() || member.lastName).slice(0, 60);
  const name = `${firstName} ${lastName}`.trim().slice(0, 120);
  const rawPhone = edits.phone.trim().slice(0, 30);
  const phone = rawPhone.length >= 7 ? rawPhone : member.phone;

  const nextStamps = Math.max(
    0,
    Math.min(LOYALTY_STAMPS_PER_REWARD, Math.floor(Number(edits.stamps) || 0))
  );
  const nextRewards = Math.max(
    0,
    Math.min(100, Math.floor(Number(edits.availableRewards) || 0))
  );
  const nextLifetime = Math.max(
    0,
    Math.min(1000, Math.floor(Number(edits.lifetimeServices) || 0))
  );

  const deltaStamps = nextStamps - (member.stamps || 0);
  const deltaRewards = nextRewards - (member.availableRewards || 0);
  const lifetimeChanged = nextLifetime !== (member.lifetimeServices || 0);
  const contactChanged =
    firstName !== member.firstName ||
    lastName !== member.lastName ||
    phone !== member.phone;

  const nextHistory = [...(member.history || [])];
  if (deltaStamps !== 0 || deltaRewards !== 0 || lifetimeChanged || contactChanged) {
    const customNote = (edits.note || '').trim();
    const parts: string[] = [];
    if (contactChanged) parts.push('updated contact info');
    if (deltaStamps !== 0) parts.push(`stamps ${member.stamps}→${nextStamps}`);
    if (deltaRewards !== 0) parts.push(`rewards ${member.availableRewards}→${nextRewards}`);
    if (lifetimeChanged) parts.push(`lifetime services ${member.lifetimeServices}→${nextLifetime}`);
    const note = (customNote || `Owner edited member (${parts.join(', ')})`).slice(0, 180);

    nextHistory.unshift({
      id: makeHistoryId(now),
      date: formatLoyaltyDate(now),
      timestamp: now,
      type: 'manual-adjustment',
      deltaStamps,
      deltaRewards,
      note,
    });
  }

  return {
    ...member,
    firstName,
    lastName,
    name,
    phone,
    stamps: nextStamps,
    availableRewards: nextRewards,
    lifetimeServices: nextLifetime,
    history: nextHistory.slice(0, MAX_LOYALTY_HISTORY_ENTRIES),
    updatedAt: now,
  };
}

/**
 * Calculates applicable labor discounts for booking display.
 */
export function computeLoyaltyDiscounts(params: {
  laborPrice: number;
  applyLoyaltyReward?: boolean;
  hasValidReferralCode?: boolean;
}): {
  rewardDiscount: number;
  referralDiscount: number;
  totalDiscount: number;
  estimatedLaborAfterDiscounts: number;
} {
  const baseLabor = Math.max(0, params.laborPrice || 0);
  const rewardDiscount = params.applyLoyaltyReward
    ? Math.min(LOYALTY_REWARD_CREDIT_DOLLARS, baseLabor)
    : 0;
  const remainingAfterReward = Math.max(0, baseLabor - rewardDiscount);
  const referralDiscount = params.hasValidReferralCode
    ? Math.min(REFERRAL_FIRST_VISIT_DISCOUNT_DOLLARS, remainingAfterReward)
    : 0;
  const totalDiscount = rewardDiscount + referralDiscount;

  return {
    rewardDiscount,
    referralDiscount,
    totalDiscount,
    estimatedLaborAfterDiscounts: Math.max(0, baseLabor - totalDiscount),
  };
}

/**
 * Finds the matching loyalty member for an appointment by UID first,
 * then by normalized email or phone number.
 */
export function findMemberForAppointment(
  appt: Pick<Appointment, 'customerUid' | 'email' | 'phone'>,
  members: LoyaltyMember[]
): LoyaltyMember | null {
  if (appt.customerUid) {
    const byUid = members.find((m) => m.uid === appt.customerUid);
    if (byUid) return byUid;
  }

  const apptEmail = String(appt.email || '').trim().toLowerCase();
  if (apptEmail) {
    const byEmail = members.find(
      (m) => String(m.email || '').trim().toLowerCase() === apptEmail
    );
    if (byEmail) return byEmail;
  }

  const apptPhone = normalizePhone(appt.phone);
  if (apptPhone.length >= 7) {
    const byPhone = members.find(
      (m) => normalizePhone(m.phone) === apptPhone
    );
    if (byPhone) return byPhone;
  }

  return null;
}

/**
 * Finds the referring member for an appointment using referrerUid or referralCodeUsed.
 */
export function findReferrerForAppointment(
  appt: Pick<Appointment, 'referrerUid' | 'referralCodeUsed'>,
  members: LoyaltyMember[]
): LoyaltyMember | null {
  if (appt.referrerUid) {
    const byUid = members.find((m) => m.uid === appt.referrerUid);
    if (byUid) return byUid;
  }

  const normCode = normalizeReferralCodeInput(appt.referralCodeUsed || '');
  if (normCode) {
    const byCode = members.find(
      (m) => normalizeReferralCodeInput(m.referralCode) === normCode
    );
    if (byCode) return byCode;
  }

  return null;
}

/**
 * Filters loyalty members in the Owner Portal by name, email, phone, or referral code.
 */
export function filterLoyaltyMembers(
  members: LoyaltyMember[],
  searchQuery: string
): LoyaltyMember[] {
  const q = searchQuery.trim().toLowerCase();
  if (!q) return members;
  const qDigits = normalizePhone(q);

  return members.filter((m) => {
    const nameMatch = `${m.firstName} ${m.lastName} ${m.name}`
      .toLowerCase()
      .includes(q);
    const emailMatch = (m.email || '').toLowerCase().includes(q);
    const codeMatch = (m.referralCode || '').toLowerCase().includes(q);
    const phoneMatch =
      qDigits.length >= 3 && normalizePhone(m.phone).includes(qDigits);
    return nameMatch || emailMatch || codeMatch || phoneMatch;
  });
}

/**
 * Validates that a customer is signed in and not attempting to apply their own referral code.
 */
export function validateReferralUsageEligibility(params: {
  currentUid?: string | null;
  currentMemberCode?: string | null;
  code: string;
  referrerUid?: string | null;
}): { allowed: boolean; error?: string } {
  if (!params.currentUid) {
    return {
      allowed: false,
      error:
        'Please sign in or create a free Driveway Rewards account to apply a referral code.',
    };
  }

  const normalizedInput = normalizeReferralCodeInput(params.code);
  const normalizedOwn = normalizeReferralCodeInput(params.currentMemberCode || '');

  if (normalizedOwn && normalizedInput && normalizedOwn === normalizedInput) {
    return {
      allowed: false,
      error:
        'You cannot apply your own referral code. Share it with friends & family instead!',
    };
  }

  if (params.referrerUid && params.referrerUid === params.currentUid) {
    return {
      allowed: false,
      error:
        'You cannot apply your own referral code. Share it with friends & family instead!',
    };
  }

  return { allowed: true };
}

/**
 * Determines which loyalty actions should run automatically and immediately
 * the moment an appointment is marked Completed by the owner.
 *
 * - Referrer +1 Bonus Stamp: Always auto-awarded immediately to the referring
 *   reward card holder if referralCodeUsed is present, not yet awarded, and
 *   strictly not a self-referral.
 * - Customer +1 Completion Stamp: Auto-awarded immediately for standard paid
 *   oil changes (!applyLoyaltyReward) when a loyalty member matches and has
 *   not yet been awarded for this appointment.
 * - $35 Labor Credit Redemption: Auto-redeemed immediately if applyLoyaltyReward
 *   is true and not yet redeemed.
 */
export function planCompletionLoyaltyFulfillment(
  appointment: Pick<
    Appointment,
    | 'customerUid'
    | 'email'
    | 'phone'
    | 'applyLoyaltyReward'
    | 'loyaltyRewardRedeemed'
    | 'loyaltyStampAwarded'
    | 'referralCodeUsed'
    | 'referrerUid'
    | 'referrerStampAwarded'
  >,
  members: LoyaltyMember[]
): {
  customerMember: LoyaltyMember | null;
  referrerMember: LoyaltyMember | null;
  shouldRedeemReward: boolean;
  shouldAwardCustomerStamp: boolean;
  shouldAwardReferrerStamp: boolean;
} {
  const customerMember = findMemberForAppointment(appointment, members);
  const rawReferrer = appointment.referralCodeUsed
    ? findReferrerForAppointment(appointment, members)
    : null;

  // Strict anti-self-referral guard: never award referrer bonus to the same person
  const isSelfReferral = Boolean(
    rawReferrer &&
      ((appointment.customerUid && rawReferrer.uid === appointment.customerUid) ||
        (customerMember && rawReferrer.uid === customerMember.uid))
  );
  const referrerMember = isSelfReferral ? null : rawReferrer;

  const shouldRedeemReward = Boolean(
    appointment.applyLoyaltyReward &&
      !appointment.loyaltyRewardRedeemed &&
      customerMember &&
      customerMember.availableRewards > 0
  );

  const shouldAwardCustomerStamp = Boolean(
    !appointment.applyLoyaltyReward &&
      !appointment.loyaltyStampAwarded &&
      customerMember
  );

  const shouldAwardReferrerStamp = Boolean(
    appointment.referralCodeUsed &&
      !appointment.referrerStampAwarded &&
      referrerMember
  );

  return {
    customerMember,
    referrerMember,
    shouldRedeemReward,
    shouldAwardCustomerStamp,
    shouldAwardReferrerStamp,
  };
}

/**
 * Builds the pre-written SMS referral message for 1-click copy.
 */
export function buildReferralSmsCopy(
  referralCode: string,
  siteUrl: string
): string {
  const cleanCode = normalizeReferralCodeInput(referralCode);
  const cleanUrl = (siteUrl || '').trim() || 'https://www.skiptheshop.site';
  return `Hey! I use Skip The Shop L.L.C. for mobile oil changes right in my driveway—no waiting at a shop. Create a free account at ${cleanUrl} and use my referral code ${cleanCode} when you book to get $5 off your first oil change!`;
}

/**
 * Builds the pre-written Email referral message (Subject + Body) for 1-click copy.
 */
export function buildReferralEmailCopy(
  referralCode: string,
  siteUrl: string
): string {
  const cleanCode = normalizeReferralCodeInput(referralCode);
  const cleanUrl = (siteUrl || '').trim() || 'https://www.skiptheshop.site';
  return [
    'Subject: Get $5 off a mobile oil change right in your driveway!',
    '',
    'Hey,',
    '',
    'I have been using Skip The Shop L.L.C. for mobile oil changes—they come right to your driveway or workplace so you never have to sit in a waiting room.',
    '',
    `Create a free Driveway Rewards account at ${cleanUrl} and enter my referral code ${cleanCode} when you book to get $5 off your first oil change!`,
  ].join('\n');
}
